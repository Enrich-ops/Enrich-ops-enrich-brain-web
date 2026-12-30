import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getBrief, missingRequired, tbdCount, type Brief } from '@/lib/briefs';
import { COVER_FIELDS, DELIV_COLUMNS, SECTIONS, STATUS_LABEL, type BriefStatus, type Field } from '@/lib/brief-schema';
import BriefActions from '@/components/BriefActions';

export const dynamic = 'force-dynamic';

const PILL: Record<BriefStatus, string> = {
  draft: 'bg-canvas text-framework',
  submitted: 'bg-momentum text-strategy',
  progress: 'bg-strategy text-clarity',
  complete: 'bg-emerald-100 text-emerald-800',
};

function fmtDate(v: string | null | undefined) {
  if (!v) return null;
  if (v === 'TBD' || v === 'N/A') return v;
  const d = new Date(v + 'T12:00:00');
  if (isNaN(d.getTime())) return v;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function Value({ value }: { value: unknown }) {
  if (value === 'TBD') return <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-xs">TBD</span>;
  if (value === 'N/A') return <span className="inline-block px-2 py-0.5 rounded bg-canvas text-framework/60 font-semibold text-xs">N/A</span>;
  if (value === null || value === undefined || String(value).trim() === '') {
    return <span className="italic text-red-700">Not filled</span>;
  }
  return <span className="whitespace-pre-wrap">{String(value)}</span>;
}

function LinkList({ brief, k }: { brief: Brief; k: string }) {
  const v = brief.data.fields[k];
  if (v === 'TBD' || v === 'N/A') return <Value value={v} />;
  const rows = (brief.data.links[k] ?? []).filter((r) => (r.url && r.url.trim()) || (r.label && r.label.trim()));
  if (!rows.length && !(v && String(v).trim())) return <Value value="" />;
  return (
    <ul className="list-none ml-0 space-y-0.5">
      {rows.map((r, i) => (
        <li key={i} className="text-sm">
          {r.label && <b className="mr-1">{r.label}</b>}
          {r.url && /^https?:\/\//.test(r.url.trim()) ? (
            <a href={r.url.trim()} target="_blank" rel="noreferrer" className="text-results hover:underline">
              {r.url.trim()}
            </a>
          ) : (
            r.url
          )}
        </li>
      ))}
    </ul>
  );
}

function ExtraLinks({ brief, k }: { brief: Brief; k: string }) {
  const rows = (brief.data.links['x_' + k] ?? []).filter((r) => (r.url && r.url.trim()) || (r.label && r.label.trim()));
  if (!rows.length) return null;
  return (
    <ul className="list-none ml-0 space-y-0.5 mt-1 text-xs">
      {rows.map((r, i) => (
        <li key={i}>
          {r.label && <b className="mr-1">{r.label}</b>}
          {r.url && /^https?:\/\//.test(r.url.trim()) ? (
            <a href={r.url.trim()} target="_blank" rel="noreferrer" className="text-results hover:underline">
              {r.url.trim()}
            </a>
          ) : (
            r.url
          )}
        </li>
      ))}
    </ul>
  );
}

function FieldDisplay({ f, brief }: { f: Field; brief: Brief }) {
  if (f.t === 'heading') {
    return (
      <div className="mt-3">
        <div className="text-base font-semibold text-strategy">{f.q}</div>
        {f.help && <div className="text-xs text-framework/70 mt-1">{f.help}</div>}
      </div>
    );
  }

  if (f.t === 'deliverables') {
    const ds = brief.data.deliverables.filter((d) => Object.values(d).some((v) => v && String(v).trim()));
    return (
      <div>
        <div className="text-xs uppercase tracking-wider text-framework/70 font-semibold mb-2">Deliverables</div>
        {ds.length === 0 ? (
          <Value value="" />
        ) : (
          <ol className="list-decimal ml-5 space-y-2">
            {ds.map((d, i) => (
              <li key={i} className="text-sm">
                {DELIV_COLUMNS.filter(([col]) => d[col] && String(d[col]).trim()).map(([col, label]) => (
                  <div key={col}>
                    <b>{label}:</b> {d[col]}
                  </div>
                ))}
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  }

  const v = brief.data.fields[f.k];
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-framework/70 font-semibold">{f.q}</div>
      <div className="mt-0.5 text-sm">
        {f.t === 'link' ? <LinkList brief={brief} k={f.k} /> : f.t === 'date' ? <Value value={fmtDate(v as string)} /> : <Value value={v} />}
        {f.links && <ExtraLinks brief={brief} k={f.k} />}
      </div>
    </div>
  );
}

export default async function ViewBriefPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.email) redirect('/signin');
  const { id } = await params;
  const brief = await getBrief(id);
  if (!brief) notFound();

  const missing = missingRequired(brief);
  const tbd = tbdCount(brief);
  const dFilesLabel = fmtDate(brief.data.fields.dFiles as string | undefined);

  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <Link href="/briefs" className="text-sm text-results hover:underline">
            ← Briefs
          </Link>
          <h1 className="text-3xl font-semibold text-strategy mt-1">
            {brief.data.cover.project || 'Untitled brief'}
          </h1>
          <div className="text-framework/70 text-sm mt-1">
            {brief.data.cover.client || 'No client'} · Prepared by {brief.data.cover.preparedBy || 'unknown'}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${PILL[brief.status]}`}>
            {STATUS_LABEL[brief.status]}
          </span>
          <BriefActions id={brief.id} status={brief.status} canSubmit={missing.length === 0} />
        </div>
      </div>

      {missing.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded p-3 mb-4 text-sm">
          <div className="font-semibold text-red-800 mb-1">{missing.length} required field{missing.length === 1 ? '' : 's'} not filled</div>
          <ul className="text-red-700 text-xs list-disc ml-5">
            {missing.map((m) => (
              <li key={m.k}>{m.label}</li>
            ))}
          </ul>
        </div>
      )}
      {tbd > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded p-3 mb-4 text-sm text-amber-800">
          {tbd} field{tbd === 1 ? '' : 's'} marked TBD — confirm before work completes.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_260px] gap-6">
        <div className="flex flex-col gap-5 min-w-0">
          {/* Cover */}
          <section className="bg-clarity border border-canvas rounded-lg p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {COVER_FIELDS.map(([k, label]) => (
                <div key={k}>
                  <div className="text-xs uppercase tracking-wider text-framework/70 font-semibold">{label}</div>
                  <div className="text-sm mt-0.5">
                    <Value value={k === 'date' ? fmtDate(brief.data.cover[k]) : brief.data.cover[k]} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {SECTIONS.map((s) => (
            <section key={s.id} className="bg-clarity border border-canvas rounded-lg p-5">
              <div className="mb-4">
                <div className="text-xs uppercase tracking-widest text-results font-semibold">
                  {s.n} / {s.eyebrow}
                </div>
                <h2 className="text-xl font-light text-strategy mt-1">
                  {s.title[0]} <b className="font-bold">{s.title[1]}</b>
                </h2>
              </div>
              <div className="flex flex-col gap-4">
                {s.fields.map((f, i) => (
                  <FieldDisplay key={f.k + i} f={f} brief={brief} />
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Sidebar */}
        <aside className="flex flex-col gap-3 lg:sticky lg:top-6 self-start text-sm">
          <div className="bg-clarity border border-canvas rounded-lg p-4">
            <h3 className="font-semibold text-strategy mb-2">Timeline</h3>
            <dl className="text-xs space-y-1">
              <div className="flex justify-between gap-2">
                <dt className="text-framework/60">Created</dt>
                <dd>{new Date(brief.createdAt).toLocaleDateString()}</dd>
              </div>
              {brief.submittedAt && (
                <div className="flex justify-between gap-2">
                  <dt className="text-framework/60">Submitted</dt>
                  <dd>
                    {new Date(brief.submittedAt).toLocaleDateString()}
                    <span className="text-framework/50"> by {brief.submittedBy}</span>
                  </dd>
                </div>
              )}
              {brief.approvedAt && (
                <div className="flex justify-between gap-2">
                  <dt className="text-framework/60">Approved</dt>
                  <dd>
                    {new Date(brief.approvedAt).toLocaleDateString()}
                    <span className="text-framework/50"> by {brief.approvedBy}</span>
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-2 pt-1 border-t border-canvas">
                <dt className="text-framework/60">Final files due</dt>
                <dd>{dFilesLabel ?? '—'}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
