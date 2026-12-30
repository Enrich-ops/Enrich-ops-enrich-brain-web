/**
 * Live data from the Enrich digital-ads dashboard.
 *
 * Calls the dedicated read-only API that the Lovable `client-whisperer`
 * app exposes at /functions/v1/brain-web-digital-ads. Authenticated with
 * a revocable bearer key created in the dashboard's Settings → API Keys.
 *
 * Feeds the /digital-ads page and the chat system prompt.
 */

const BASE_URL = process.env.ADS_SUPABASE_URL;
const API_KEY = process.env.BRAIN_WEB_API_KEY;

export type AdClient = {
  code: string;
  name: string;
  status: 'active' | 'paused' | 'onboarding' | 'cancelled';
  team_lead: string | null;
};

export type PlatformSpend = {
  platform: string;
  net_spend: number;
  gross_spend: number;
  campaigns?: Array<{ campaign_id: string; campaign_name: string; net_spend: number; gross_spend: number }>;
};

export type ClientAccountError = {
  platform: string;
  account_id: string;
  error: string;
};

export type ClientSpend = {
  client_code: string;
  client_name: string;
  status: AdClient['status'];
  team_lead: string | null;
  fee_pct: number;
  fee_mode: string;
  total_net_spend: number;
  total_gross_spend: number;
  platforms: PlatformSpend[];
  errors: ClientAccountError[];
};

export type DigitalAdsResponse = {
  as_of: string;
  start_date: string;
  end_date: string;
  clients: ClientSpend[];
};

type CacheEntry = { at: number; data: DigitalAdsResponse };
const cache = new Map<string, CacheEntry>();
const TTL_MS = 10 * 60 * 1000;

/**
 * Fetch the live digital-ads snapshot from the Lovable dashboard's read-only API.
 * 10-min in-memory cache per query (per-server-instance).
 */
export async function getDigitalAds(opts: {
  start_date?: string;
  end_date?: string;
  include_campaigns?: boolean;
  client_codes?: string[];
} = {}): Promise<DigitalAdsResponse> {
  if (!BASE_URL) throw new Error('ADS_SUPABASE_URL is not set');
  if (!API_KEY) throw new Error('BRAIN_WEB_API_KEY is not set');

  const qs = new URLSearchParams();
  if (opts.start_date) qs.set('start_date', opts.start_date);
  if (opts.end_date) qs.set('end_date', opts.end_date);
  if (opts.include_campaigns) qs.set('include_campaigns', 'true');
  if (opts.client_codes && opts.client_codes.length) qs.set('client_codes', opts.client_codes.join(','));
  const url = `${BASE_URL}/functions/v1/brain-web-digital-ads${qs.toString() ? `?${qs}` : ''}`;

  const cacheKey = url;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${API_KEY}`, Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Digital-ads API ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as DigitalAdsResponse;
  cache.set(cacheKey, { at: Date.now(), data });
  return data;
}

/** Compact Teamwork-style snapshot for the chat system prompt. */
export async function digitalAdsSummaryForBrain(): Promise<string> {
  try {
    const data = await getDigitalAds({});
    const totalGross = data.clients.reduce((t, c) => t + (c.total_gross_spend || 0), 0);
    const totalNet = data.clients.reduce((t, c) => t + (c.total_net_spend || 0), 0);
    const totalErrors = data.clients.reduce((t, c) => t + c.errors.length, 0);

    const lines = [...data.clients]
      .sort((a, b) => b.total_gross_spend - a.total_gross_spend)
      .map((c) => {
        if (!c.total_gross_spend) return `- ${c.client_code} (${c.client_name}): no spend`;
        const platforms = c.platforms
          .filter((p) => p.gross_spend > 0)
          .map((p) => `${p.platform} $${Math.round(p.gross_spend).toLocaleString()}`)
          .join(', ');
        const errFlag = c.errors.length ? ` · ${c.errors.length} platform error${c.errors.length === 1 ? '' : 's'}` : '';
        return `- ${c.client_code} (${c.client_name}): $${Math.round(c.total_gross_spend).toLocaleString()} gross · ${platforms}${errFlag}`;
      })
      .join('\n');

    const errorLines = data.clients
      .flatMap((c) => c.errors.map((e) => `- ${c.client_code} ${e.platform} account ${e.account_id}: ${e.error}`))
      .join('\n');

    return `LIVE DIGITAL ADS SNAPSHOT (${data.start_date} → ${data.end_date}, as of ${data.as_of}, cached 10 min)
Active ad clients: ${data.clients.length}. Total gross: $${Math.round(totalGross).toLocaleString()} (net $${Math.round(totalNet).toLocaleString()}). Platform errors: ${totalErrors}.

PER-CLIENT GROSS SPEND:
${lines || '(no clients)'}${errorLines ? `\n\nPLATFORM ERRORS (ad accounts the dashboard couldn't read):\n${errorLines}` : ''}`;
  } catch (e: any) {
    return `LIVE DIGITAL ADS SNAPSHOT: unavailable (${e?.message ?? 'unknown error'})`;
  }
}
