import Link from 'next/link';
import { listBriefs, missingRequired, tbdCount, type Brief } from '@/lib/briefs';
import { STATUS_LABEL, type BriefStatus } from '@/lib/brief-schema';
import BriefsFilter from '@/components/BriefsFilter';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function ago(iso: string | null): string {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function fmtDate(v: string | null | undefined) {
  if (!v) return null;
  if (v === 'TBD' || v === 'N/A') return v;
  const d = new Date(v + 'T12:00:00');
  if (isNaN(d.getTime())) return v;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const PILL: Record<BriefStatus, string> = {
  draft: 'bg-canvas text-framework',
  submitted: 'bg-momentum text-strategy',
  progress: 'bg-strategy text-clarity',
  complete: 'bg-emerald-100 text-emerald-800',
};

export default async function BriefsPage() {
  let briefs: Brief[] = [];
  let err: string | null = null;
  try {
    briefs = await listBriefs();
  } catch (e: any) {
    err = e?.message ?? String(e);
  }

  if (err) {
    return (
      <div className="p-8 max-w-5xl">
        <h1 className="text-2xl font-semibold text-strategy mb-4">Creative briefs</h1>
        <div className="bg-red-50 border border-red-200 rounded p-4 text-sm text-red-800">
          <div className="font-medium mb-1">Briefs storage is unreachable.</div>
          <div className="font-mono text-xs break-all">{err}</div>
          <div className="mt-2 text-red-700">
            Check that the Vercel Postgres database is attached to this project and <code>POSTGRES_URL</code> is in Vercel env vars.
          </div>
        </div>
      </div>
    );
  }

  const rows = briefs.map((b) => ({
    id: b.id,
    status: b.status,
    client: b.client ?? '',
    project: b.project ?? '',
    preparedBy: b.preparedBy ?? '',
    dFiles: (b.data.fields?.dFiles as string | undefined) ?? null,
    missing: missingRequired(b).length,
    tbd: tbdCount(b),
    updatedAt: b.updatedAt,
  }));

  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-baseline justify-between mb-2">
        <h1 className="text-2xl font-semibold text-strategy">Creative briefs</h1>
        <Link
          href="/briefs/new"
          className="inline-flex items-center px-3 py-1.5 bg-momentum text-strategy font-semibold text-sm rounded hover:brightness-110"
        >
          New brief
        </Link>
      </div>
      <p className="text-sm text-framework mb-4">
        The handoff from Account to Creative. Drafts save as you type. No work starts until Creative approves.
      </p>

      <BriefsFilter
        rows={rows.map((r) => ({
          id: r.id,
          status: r.status,
          client: r.client,
          project: r.project,
          preparedBy: r.preparedBy,
          dFilesLabel: fmtDate(r.dFiles),
          missing: r.missing,
          tbd: r.tbd,
          updatedAgo: ago(r.updatedAt),
          statusLabel: STATUS_LABEL[r.status],
          statusClass: PILL[r.status],
        }))}
      />
    </div>
  );
}
