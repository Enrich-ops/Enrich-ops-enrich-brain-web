import { getDigitalAds, pacingFor, monthProgressFraction, type Pacing } from '@/lib/digital-ads';
import { AlertCircle } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const PLATFORM_ORDER = ['google', 'lsa', 'meta', 'bing', 'tiktok', 'linkedin', 'chatgpt'];

function money(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

function pacingStyle(p: Pacing): string {
  switch (p.status) {
    case 'over':      return 'bg-red-100 text-red-800';
    case 'under':     return 'bg-amber-100 text-amber-800';
    case 'on-track':  return 'bg-emerald-100 text-emerald-800';
    case 'no-spend':  return 'bg-canvas text-framework/70';
    case 'no-budget': return 'bg-canvas text-framework/40';
  }
}

export default async function DigitalAdsPage() {
  const monthPct = Math.round(monthProgressFraction() * 100);

  let data: Awaited<ReturnType<typeof getDigitalAds>>;
  try {
    data = await getDigitalAds({});
  } catch (e: any) {
    return (
      <div className="p-8 max-w-5xl">
        <h1 className="text-2xl font-semibold text-strategy mb-4">Digital Ads</h1>
        <div className="bg-red-50 border border-red-200 rounded p-4 text-sm text-red-800">
          <div className="font-medium mb-1">The digital dashboard is unreachable.</div>
          <div className="font-mono text-xs break-all">{e?.message ?? String(e)}</div>
          <div className="mt-2 text-red-700">
            Check that <code>ADS_SUPABASE_URL</code> and <code>BRAIN_WEB_API_KEY</code> are set in Vercel, and that the key hasn't been revoked in the dashboard's Settings → API Keys.
          </div>
        </div>
      </div>
    );
  }

  const rows = [...data.clients]
    .map((c) => ({ client: c, pacing: pacingFor(c) }))
    .sort((a, b) => b.client.total_gross_spend - a.client.total_gross_spend);
  const totalGross = rows.reduce((t, r) => t + r.client.total_gross_spend, 0);
  const totalNet = rows.reduce((t, r) => t + r.client.total_net_spend, 0);
  const totalBudget = rows.reduce((t, r) => t + (r.client.budgets?.total ?? 0), 0);
  const activePlatforms = PLATFORM_ORDER.filter((p) =>
    rows.some((r) => r.client.platforms.some((pp) => pp.platform === p && pp.gross_spend > 0)),
  );
  const accountErrors = rows.flatMap((r) => r.client.errors.map((e) => ({ client: r.client.client_code, ...e })));

  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-baseline justify-between mb-2">
        <h1 className="text-2xl font-semibold text-strategy">Digital Ads</h1>
        <div className="text-sm text-framework">
          {data.start_date} → {data.end_date} · <span className="font-medium">{monthPct}% of month elapsed</span>
        </div>
      </div>
      <p className="text-sm text-framework mb-4">
        {rows.length} active clients · gross <span className="font-semibold text-strategy">{money(totalGross)}</span> of budget {money(totalBudget)} · net {money(totalNet)}
        <span className="text-framework/70"> · live from the digital dashboard (cached 10&nbsp;min)</span>
      </p>

      {accountErrors.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded p-3 mb-4 text-sm text-red-800">
          <div className="flex items-center gap-2 font-medium mb-1">
            <AlertCircle size={16} />
            {accountErrors.length} ad account{accountErrors.length === 1 ? '' : 's'} can't be read — spend below excludes them
          </div>
          <ul className="list-disc pl-6 space-y-0.5 text-xs text-red-700">
            {accountErrors.map((e, i) => (
              <li key={i}>
                <span className="font-mono">{e.client}</span> · {e.platform} · account <span className="font-mono">{e.account_id}</span> — {e.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="bg-clarity rounded-lg border border-canvas overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-foundation text-left text-xs uppercase tracking-wider text-framework/70">
            <tr>
              <th className="px-3 py-2 w-24">Code</th>
              <th className="px-3 py-2">Client</th>
              <th className="px-3 py-2 text-right">Gross</th>
              <th className="px-3 py-2 text-right">Budget</th>
              <th className="px-3 py-2 text-center">Pacing</th>
              <th className="px-3 py-2 text-right">Net</th>
              {activePlatforms.map((p) => (
                <th key={p} className="px-3 py-2 text-right capitalize">{p}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-canvas">
            {rows.map(({ client: r, pacing: p }) => {
              const byPlat = new Map(r.platforms.map((pp) => [pp.platform, pp.gross_spend]));
              return (
                <tr key={r.client_code} className="hover:bg-atmosphere/40">
                  <td className="px-3 py-2 font-mono text-xs text-framework">{r.client_code}</td>
                  <td className="px-3 py-2">
                    <div className="text-framework">{r.client_name}</div>
                    {r.team_lead && <div className="text-xs text-framework/60">{r.team_lead}</div>}
                  </td>
                  <td className="px-3 py-2 text-right font-medium text-strategy">{r.total_gross_spend > 0 ? money(r.total_gross_spend) : '—'}</td>
                  <td className="px-3 py-2 text-right text-framework/80">{p.budget > 0 ? money(p.budget) : <span className="text-framework/30">—</span>}</td>
                  <td className="px-3 py-2 text-center">
                    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${pacingStyle(p)}`}>{p.label}</span>
                  </td>
                  <td className="px-3 py-2 text-right text-framework/80">{r.total_net_spend > 0 ? money(r.total_net_spend) : '—'}</td>
                  {activePlatforms.map((pl) => {
                    const v = byPlat.get(pl) ?? 0;
                    return (
                      <td key={pl} className="px-3 py-2 text-right text-framework/80">
                        {v > 0 ? money(v) : <span className="text-framework/30">—</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            <tr className="bg-foundation font-semibold">
              <td className="px-3 py-2" colSpan={2}>Total</td>
              <td className="px-3 py-2 text-right text-strategy">{money(totalGross)}</td>
              <td className="px-3 py-2 text-right">{money(totalBudget)}</td>
              <td className="px-3 py-2 text-center text-xs text-framework/70">
                {totalBudget > 0 ? `${Math.round((totalGross / totalBudget) * 100)}% of budget · ${monthPct}% of month` : '—'}
              </td>
              <td className="px-3 py-2 text-right">{money(totalNet)}</td>
              {activePlatforms.map((p) => {
                const total = rows.reduce(
                  (t, r) => t + (r.client.platforms.find((pp) => pp.platform === p)?.gross_spend ?? 0),
                  0,
                );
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
