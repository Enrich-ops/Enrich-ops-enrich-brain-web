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

export type ClientBudgets = {
  month: string;
  total: number;
  by_platform: Array<{ platform: string; budget: number }>;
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
  budgets?: ClientBudgets;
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

/** Current UTC day as a fraction of the current month (0..1). */
export function monthProgressFraction(d: Date = new Date()): number {
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const dayOfMonth = d.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return dayOfMonth / daysInMonth;
}

export type PacingStatus = 'no-budget' | 'no-spend' | 'under' | 'on-track' | 'over';
export type Pacing = {
  budget: number;
  spent: number;
  pctSpent: number;        // spent / budget, as a fraction (0..∞)
  pctMonthElapsed: number; // 0..1
  delta: number;           // pctSpent - pctMonthElapsed (negative = under, positive = over)
  status: PacingStatus;
  label: string;           // human-friendly: "12% over", "on pace", "22% under"
};

/**
 * Compare gross spend to the saved monthly budget. Pacing is measured as the
 * gap between "percent of budget spent" and "percent of month elapsed", so a
 * steady run produces ~0. Budgets are compared against gross spend because
 * budgets are client-facing figures.
 */
export function pacingFor(client: ClientSpend, now: Date = new Date()): Pacing {
  const budget = client.budgets?.total ?? 0;
  const spent = client.total_gross_spend;
  const pctMonthElapsed = monthProgressFraction(now);

  if (budget <= 0) {
    return { budget, spent, pctSpent: 0, pctMonthElapsed, delta: 0, status: 'no-budget', label: 'no budget' };
  }
  if (spent <= 0) {
    return { budget, spent, pctSpent: 0, pctMonthElapsed, delta: -pctMonthElapsed, status: 'no-spend', label: 'no spend' };
  }
  const pctSpent = spent / budget;
  const delta = pctSpent - pctMonthElapsed;
  const deltaPct = Math.round(delta * 100);
  let status: PacingStatus;
  if (Math.abs(delta) <= 0.05) status = 'on-track';
  else if (delta > 0) status = 'over';
  else status = 'under';
  const label =
    status === 'on-track' ? 'on pace' :
    status === 'over' ? `${deltaPct}% over` :
    `${Math.abs(deltaPct)}% under`;
  return { budget, spent, pctSpent, pctMonthElapsed, delta, status, label };
}

/** Compact snapshot for the chat system prompt. */
export async function digitalAdsSummaryForBrain(): Promise<string> {
  try {
    const data = await getDigitalAds({});
    const totalGross = data.clients.reduce((t, c) => t + (c.total_gross_spend || 0), 0);
    const totalNet = data.clients.reduce((t, c) => t + (c.total_net_spend || 0), 0);
    const totalBudget = data.clients.reduce((t, c) => t + (c.budgets?.total ?? 0), 0);
    const totalErrors = data.clients.reduce((t, c) => t + c.errors.length, 0);
    const monthPctLabel = Math.round(monthProgressFraction() * 100);

    const lines = [...data.clients]
      .sort((a, b) => b.total_gross_spend - a.total_gross_spend)
      .map((c) => {
        const p = pacingFor(c);
        const platforms = c.platforms
          .filter((pp) => pp.gross_spend > 0)
          .map((pp) => `${pp.platform} $${Math.round(pp.gross_spend).toLocaleString()}`)
          .join(', ');
        const spendPart = c.total_gross_spend > 0
          ? `$${Math.round(c.total_gross_spend).toLocaleString()} gross`
          : 'no spend';
        const budgetPart = p.budget > 0
          ? ` · budget $${Math.round(p.budget).toLocaleString()} · ${p.label}`
          : ' · no budget set';
        const errFlag = c.errors.length ? ` · ${c.errors.length} platform error${c.errors.length === 1 ? '' : 's'}` : '';
        return `- ${c.client_code} (${c.client_name}): ${spendPart}${budgetPart}${platforms ? ` · ${platforms}` : ''}${errFlag}`;
      })
      .join('\n');

    const errorLines = data.clients
      .flatMap((c) => c.errors.map((e) => `- ${c.client_code} ${e.platform} account ${e.account_id}: ${e.error}`))
      .join('\n');

    return `LIVE DIGITAL ADS SNAPSHOT (${data.start_date} → ${data.end_date}, as of ${data.as_of}, cached 10 min)
Active ad clients: ${data.clients.length}. Month is ${monthPctLabel}% elapsed.
Total gross spend: $${Math.round(totalGross).toLocaleString()} (net $${Math.round(totalNet).toLocaleString()}). Total monthly budget: $${Math.round(totalBudget).toLocaleString()}. Platform errors: ${totalErrors}.

Pacing is "percent of budget spent" minus "percent of month elapsed" — on-pace is within ±5%.

PER-CLIENT (sorted by gross spend MTD):
${lines || '(no clients)'}${errorLines ? `\n\nPLATFORM ERRORS (ad accounts the dashboard couldn't read; spend excludes them):\n${errorLines}` : ''}`;
  } catch (e: any) {
    return `LIVE DIGITAL ADS SNAPSHOT: unavailable (${e?.message ?? 'unknown error'})`;
  }
}
