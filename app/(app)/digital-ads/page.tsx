import { listClients, getGrossSpend, type ClientSpend } from '@/lib/digital-ads';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const PLATFORM_ORDER = ['google', 'lsa', 'meta', 'bing', 'tiktok', 'linkedin', 'chatgpt'];

function money(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

function monthProgressPct(): number {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const dayOfMonth = now.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Math.round((dayOfMonth / daysInMonth) * 100);
}

export default async function DigitalAdsPage() {
  const monthPct = monthProgressPct();

  let clients: Awaited<ReturnType<typeof listClients>>;
  let spend: Awaited<ReturnType<typeof getGrossSpend>>;
  try {
    [clients, spend] = await Promise.all([listClients('active'), getGrossSpend({})]);
  } catch (e: any) {
    return (
      <div className="p-8 max-w-5xl">
        <h1 className="text-2xl font-semibold text-strategy mb-4">Digital Ads</h1>
        <div className="bg-red-50 border border-red-200 rounded p-4 text-sm text-red-800">
          <div className="font-medium mb-1">The digital dashboard is unreachable.</div>
          <div className="font-mono text-xs break-all">{e?.message ?? String(e)}</div>
          <div className="mt-2 text-red-700">
            Check that <code>ADS_SUPABASE_URL</code>, <code>ADS_SUPABASE_PUBLISHABLE_KEY</code>, <code>ADS_SERVICE_USER_EMAIL</code>, and <code>ADS_SERVICE_USER_PASSWORD</code> are set in Vercel, and that the service user has read access in the dashboard's Supabase.
          </div>
        </div>
      </div>
    );
  }

  // Index spend by client code, merge with the full client list (so clients with no spend still show)
  const spendByCode = new Map<string, ClientSpend>(spend.clients.map((c) => [c.client_code, c]));
  const rows = clients.map((c) => {
    const s = spendByCode.get(c.code);
    const platforms = new Map<string, number>();
    for (const p of PLATFORM_ORDER) platforms.set(p, 0);
    for (const p of s?.platforms ?? []) platforms.set(p.platform, p.gross_spend);
    return {
      code: c.code,
      name: c.name,
      teamLead: c.team_lead,
      gross: s?.total_gross_spend ?? 0,
      net: s?.total_net_spend ?? 0,
      feePct: s?.fee_pct ?? 0,
      platforms,
      errors: s?.errors ?? [],
    };
  });
  rows.sort((a, b) => b.gross - a.gross);

  const totalGross = rows.reduce((t, r) => t + r.gross, 0);
  const totalNet = rows.reduce((t, r) => t + r.net, 0);
  const totalErrors = rows.reduce((t, r) => t + r.errors.length, 0);
  const activePlatforms = PLATFORM_ORDER.filter((p) => rows.some((r) => (r.platforms.get(p) ?? 0) > 0));

  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-baseline justify-between mb-2">
        <h1 className="text-2xl font-semibold text-strategy">Digital Ads</h1>
        <div className="text-sm text-framework">
          {spend.start_date} → {spend.end_date} · <span className="font-medium">{monthPct}% of month elapsed</span>
        </div>
      </div>
      <p className="text-sm text-framework mb-4">
        {rows.length} active clients · gross MTD <span className="font-semibold text-strategy">{money(totalGross)}</span> · net {money(totalNet)}
        {totalErrors > 0 && <span className="text-red-700"> · {totalErrors} platform errors</span>}
        <span className="text-framework/70"> · live from the digital dashboard (cached 10&nbsp;min)</span>
      </p>

      <div className="bg-clarity rounded-lg border border-canvas overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-foundation text-left text-xs uppercase tracking-wider text-framework/70">
            <tr>
              <th className="px-3 py-2 w-24">Code</th>
              <th className="px-3 py-2">Client</th>
              <th className="px-3 py-2 text-right">Gross MTD</th>
              <th className="px-3 py-2 text-right">Net MTD</th>
              {activePlatforms.map((p) => (
                <th key={p} className="px-3 py-2 text-right capitalize">{p}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-canvas">
            {rows.map((r) => (
              <tr key={r.code} className="hover:bg-atmosphere/40">
                <td className="px-3 py-2 font-mono text-xs text-framework">{r.code}</td>
                <td className="px-3 py-2">
                  <div className="text-framework">{r.name}</div>
                  {r.errors.length > 0 && (
                    <div className="text-xs text-red-700">{r.errors.length} platform error{r.errors.length === 1 ? '' : 's'}</div>
                  )}
                </td>
                <td className="px-3 py-2 text-right font-medium text-strategy">{r.gross > 0 ? money(r.gross) : '—'}</td>
                <td className="px-3 py-2 text-right text-framework/80">{r.net > 0 ? money(r.net) : '—'}</td>
                {activePlatforms.map((p) => {
                  const v = r.platforms.get(p) ?? 0;
                  return (
                    <td key={p} className="px-3 py-2 text-right text-framework/80">
                      {v > 0 ? money(v) : <span className="text-framework/30">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="bg-foundation font-semibold">
              <td className="px-3 py-2" colSpan={2}>Total</td>
              <td className="px-3 py-2 text-right text-strategy">{money(totalGross)}</td>
              <td className="px-3 py-2 text-right">{money(totalNet)}</td>
              {activePlatforms.map((p) => {
                const total = rows.reduce((t, r) => t + (r.platforms.get(p) ?? 0), 0);
                return (
                  <td key={p} className="px-3 py-2 text-right">{total > 0 ? money(total) : '—'}</td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      <p className="text-xs text-framework/60 mt-4">
        Deep view: open the <a href="https://client-whisperer-8705.lovable.app" className="underline" target="_blank" rel="noreferrer">digital dashboard</a> for per-campaign detail, pacing emails, and autopilot.
      </p>
    </div>
  );
}
