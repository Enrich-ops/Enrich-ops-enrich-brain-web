'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { Brief, BriefData, DeliverableRow, LinkRow } from '@/lib/briefs';
import { COVER_FIELDS, DELIV_COLUMNS, SECTIONS, TONES, type Field } from '@/lib/brief-schema';

const isMark = (v: unknown): v is 'TBD' | 'N/A' => v === 'TBD' || v === 'N/A';
const filled = (v: unknown) => {
  if (v === null || v === undefined) return false;
  const s = String(v).trim();
  return s !== '' && !isMark(s);
};
const isUrl = (u: unknown) => /^https?:\/\/\S+$/.test(String(u ?? '').trim());

function deepClone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x));
}

export default function BriefEditor({ brief: initial }: { brief: Brief }) {
  const router = useRouter();
  const [brief, setBrief] = useState<Brief>(initial);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [showDelete, setShowDelete] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestData = useRef<BriefData>(initial.data);
  const inFlight = useRef<Promise<void> | null>(null);

  const save = useCallback(async () => {
    const data = latestData.current;
    if (inFlight.current) {
      // let the current save finish, then re-save
      await inFlight.current;
    }
    setSaveState('saving');
    const p = (async () => {
      try {
        const res = await fetch(`/api/briefs/${brief.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data }),
        });
        if (!res.ok) {
          setSaveState('error');
          return;
        }
        setSaveState('saved');
      } catch {
        setSaveState('error');
      } finally {
        inFlight.current = null;
      }
    })();
    inFlight.current = p;
    await p;
  }, [brief.id]);

  const scheduleSave = useCallback(() => {
    setSaveState('saving');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(save, 700);
  }, [save]);

  // Mutators
  const mutate = useCallback(
    (fn: (d: BriefData) => void) => {
      setBrief((b) => {
        const copy = deepClone(b);
        fn(copy.data);
        latestData.current = copy.data;
        return copy;
      });
      scheduleSave();
    },
    [scheduleSave],
  );

  const setCover = (k: string, v: string) => mutate((d) => { d.cover[k] = v; });
  const setField = (k: string, v: string) => mutate((d) => { d.fields[k] = v; });
  const toggleMark = (k: string, mark: 'TBD' | 'N/A') => {
    const current = brief.data.fields[k];
    const next = current === mark ? '' : mark;
    mutate((d) => { d.fields[k] = next; });
  };
  const setDeliv = (i: number, col: string, v: string) =>
    mutate((d) => {
      if (!d.deliverables[i]) d.deliverables[i] = {};
      d.deliverables[i][col] = v;
    });
  const addDeliv = () => mutate((d) => { d.deliverables.push({}); });
  const removeDeliv = (i: number) => mutate((d) => { d.deliverables.splice(i, 1); if (d.deliverables.length === 0) d.deliverables.push({}); });

  const linksFor = (k: string): LinkRow[] => brief.data.links[k] ?? [{}];
  const setLinkRow = (k: string, i: number, field: 'label' | 'url', v: string) =>
    mutate((d) => {
      if (!d.links[k]) d.links[k] = [{}];
      if (!d.links[k][i]) d.links[k][i] = {};
      d.links[k][i][field] = v;
      // mirror the first non-empty URL into fields[k] (so legacy consumers still see something)
      const first = d.links[k].find((r) => filled(r.url)) ?? d.links[k].find((r) => filled(r.label));
      d.fields[k] = first ? (first.url || first.label || '') : '';
    });
  const addLinkRow = (k: string) =>
    mutate((d) => {
      if (!d.links[k]) d.links[k] = [{}];
      d.links[k].push({});
    });
  const removeLinkRow = (k: string, i: number) =>
    mutate((d) => {
      if (!d.links[k]) return;
      d.links[k].splice(i, 1);
      if (d.links[k].length === 0) d.links[k].push({});
      const first = d.links[k].find((r) => filled(r.url)) ?? d.links[k].find((r) => filled(r.label));
      d.fields[k] = first ? (first.url || first.label || '') : '';
    });

  // Extra link rows attached to a question (stored under links['x_' + k])
  const extraKey = (k: string) => 'x_' + k;
  const extrasFor = (k: string): LinkRow[] => brief.data.links[extraKey(k)] ?? [];
  const addExtra = (k: string) =>
    mutate((d) => {
      const xk = extraKey(k);
      if (!d.links[xk]) d.links[xk] = [];
      d.links[xk].push({});
    });
  const setExtra = (k: string, i: number, field: 'label' | 'url', v: string) =>
    mutate((d) => {
      const xk = extraKey(k);
      if (!d.links[xk]) d.links[xk] = [];
      if (!d.links[xk][i]) d.links[xk][i] = {};
      d.links[xk][i][field] = v;
    });
  const removeExtra = (k: string, i: number) =>
    mutate((d) => {
      const xk = extraKey(k);
      if (!d.links[xk]) return;
      d.links[xk].splice(i, 1);
    });

  // Tone (comma-separated string under fields.tone; chip toggles append/remove)
  const toneValues = useMemo(() => {
    const raw = brief.data.fields.tone ?? '';
    if (isMark(raw)) return [];
    return raw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }, [brief.data.fields.tone]);

  const toggleTone = (t: string) =>
    mutate((d) => {
      const raw = d.fields.tone ?? '';
      const current = isMark(raw) ? [] : raw.split(',').map((x) => x.trim()).filter(Boolean);
      const idx = current.indexOf(t);
      if (idx >= 0) current.splice(idx, 1);
      else current.push(t);
      d.fields.tone = current.join(', ');
    });

  const submit = async () => {
    // make sure latest is saved first
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    await save();
    const res = await fetch(`/api/briefs/${brief.id}/submit`, { method: 'POST' });
    if (res.ok) {
      router.push(`/briefs/${brief.id}`);
      router.refresh();
    } else {
      setSaveState('error');
    }
  };

  const del = async () => {
    const res = await fetch(`/api/briefs/${brief.id}`, { method: 'DELETE' });
    if (res.ok) {
      router.push('/briefs');
      router.refresh();
    }
  };

  // Save on unmount if something's pending
  useEffect(() => {
    return () => {
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        void save();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveLabel =
    saveState === 'saving' ? 'Saving…' : saveState === 'error' ? "Couldn't save — retrying…" : 'All changes saved';

  return (
    <div className="pb-16">
      {/* Top bar */}
      <div className="sticky top-0 z-10 bg-clarity border-b border-canvas">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center gap-3 flex-wrap">
          <Link href="/briefs" className="text-sm text-results hover:underline">
            ← Briefs
          </Link>
          <div className="flex-1 font-semibold text-framework truncate">
            {brief.data.cover.project || 'Untitled brief'}
            {brief.data.cover.client ? <span className="text-framework/60 font-normal"> — {brief.data.cover.client}</span> : null}
          </div>
          <span className={`text-xs ${saveState === 'error' ? 'text-red-700' : 'text-framework/60'}`}>{saveLabel}</span>
          <button
            onClick={submit}
            className="px-3 py-1.5 bg-momentum text-strategy font-semibold text-sm rounded hover:brightness-110"
          >
            Send to Creative
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)] gap-8">
        {/* Side nav */}
        <nav className="hidden lg:flex flex-col gap-1 sticky top-20 self-start text-sm">
          <a href="#s-cover" className="px-2 py-1 rounded hover:bg-atmosphere text-framework/80">
            Cover
          </a>
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#s-${s.id}`} className="px-2 py-1 rounded hover:bg-atmosphere text-framework/80">
              <span className="text-framework/40 mr-1">{s.n}</span>
              {s.nav}
            </a>
          ))}
        </nav>

        {/* Form */}
        <div className="flex flex-col gap-6 min-w-0">
          {/* Cover */}
          <section id="s-cover" className="bg-clarity border border-canvas rounded-lg p-6">
            <h2 className="text-lg font-semibold text-strategy mb-4">Cover</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {COVER_FIELDS.map(([k, label, req]) => (
                <div key={k} className="flex flex-col gap-1">
                  <label className="text-sm font-semibold">
                    {label} {req && <span className="text-results text-xs ml-1">REQUIRED</span>}
                  </label>
                  <input
                    type={k === 'date' ? 'date' : 'text'}
                    value={brief.data.cover[k] ?? ''}
                    onChange={(e) => setCover(k, e.target.value)}
                    className="px-2 py-1.5 border border-canvas rounded text-sm"
                  />
                </div>
              ))}
            </div>
          </section>

          {SECTIONS.map((s) => (
            <section key={s.id} id={`s-${s.id}`} className="bg-clarity border border-canvas rounded-lg p-6">
              <div className="mb-5">
                <div className="text-xs uppercase tracking-widest text-results font-semibold">
                  {s.n} / {s.eyebrow}
                </div>
                <h2 className="text-2xl font-light text-strategy mt-1">
                  {s.title[0]} <b className="font-bold">{s.title[1]}</b>
                </h2>
                <p className="text-sm text-framework/70 mt-1">{s.intro}</p>
              </div>
              <div className="flex flex-col gap-5">
                {s.fields.map((f, i) => (
                  <FieldRenderer
                    key={f.k + i}
                    field={f}
                    brief={brief}
                    toneValues={toneValues}
                    onSetField={setField}
                    onToggleMark={toggleMark}
                    onSetDeliv={setDeliv}
                    onAddDeliv={addDeliv}
                    onRemoveDeliv={removeDeliv}
                    linksFor={linksFor}
                    onSetLinkRow={setLinkRow}
                    onAddLinkRow={addLinkRow}
                    onRemoveLinkRow={removeLinkRow}
                    extrasFor={extrasFor}
                    onAddExtra={addExtra}
                    onSetExtra={setExtra}
                    onRemoveExtra={removeExtra}
                    onToggleTone={toggleTone}
                  />
                ))}
                {s.after && (
                  <div className="border-l-4 border-momentum bg-atmosphere px-3 py-2 text-sm text-framework rounded-r">
                    {s.after}
                  </div>
                )}
              </div>
            </section>
          ))}

          {/* Submit bar */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <span className="text-xs text-framework/60">Drafts save automatically as you type.</span>
            <div className="flex gap-2">
              <button
                onClick={() => setShowDelete(true)}
                className="px-3 py-1.5 border border-red-300 text-red-700 text-sm rounded hover:bg-red-50"
              >
                Delete brief
              </button>
              <button
                onClick={submit}
                className="px-3 py-1.5 bg-momentum text-strategy font-semibold text-sm rounded hover:brightness-110"
              >
                Send to Creative
              </button>
            </div>
          </div>

          {showDelete && (
            <div className="border-2 border-red-300 bg-red-50 rounded p-4">
              <h3 className="font-semibold text-red-800 mb-1">Delete this brief?</h3>
              <p className="text-sm text-red-700 mb-3">It will be removed for everyone. This can&rsquo;t be undone.</p>
              <div className="flex gap-2">
                <button onClick={del} className="px-3 py-1.5 bg-red-600 text-white text-sm rounded hover:bg-red-700">
                  Delete brief
                </button>
                <button
                  onClick={() => setShowDelete(false)}
                  className="px-3 py-1.5 border border-canvas text-sm rounded"
                >
                  Keep it
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- FieldRenderer ----------

function FieldRenderer(props: {
  field: Field;
  brief: Brief;
  toneValues: string[];
  onSetField: (k: string, v: string) => void;
  onToggleMark: (k: string, mark: 'TBD' | 'N/A') => void;
  onSetDeliv: (i: number, col: string, v: string) => void;
  onAddDeliv: () => void;
  onRemoveDeliv: (i: number) => void;
  linksFor: (k: string) => LinkRow[];
  onSetLinkRow: (k: string, i: number, field: 'label' | 'url', v: string) => void;
  onAddLinkRow: (k: string) => void;
  onRemoveLinkRow: (k: string, i: number) => void;
  extrasFor: (k: string) => LinkRow[];
  onAddExtra: (k: string) => void;
  onSetExtra: (k: string, i: number, field: 'label' | 'url', v: string) => void;
  onRemoveExtra: (k: string, i: number) => void;
  onToggleTone: (t: string) => void;
}) {
  const f = props.field;
  const data = props.brief.data;
  const v = data.fields[f.k];

  if (f.t === 'heading') {
    return (
      <div className="mt-2">
        <div className="text-base font-semibold text-strategy">{f.q}</div>
        {f.help && <div className="text-sm text-framework/70 mt-1">{f.help}</div>}
      </div>
    );
  }

  if (f.t === 'deliverables') {
    return (
      <div className="flex flex-col gap-3">
        <div>
          <div className="text-sm font-semibold">What needs to be produced?</div>
          <div className="text-xs text-framework/70 mt-0.5">
            Complete one entry per distinct deliverable. Group versions or cutdowns together when they are part of the same asset.
          </div>
        </div>
        {(data.deliverables.length ? data.deliverables : [{}]).map((d: DeliverableRow, i: number) => (
          <div key={i} className="border border-canvas rounded p-3 bg-foundation">
            <div className="flex items-center justify-between mb-2">
              <strong className="text-xs uppercase tracking-wider text-framework/70">Deliverable {i + 1}</strong>
              {data.deliverables.length > 1 && (
                <button
                  onClick={() => props.onRemoveDeliv(i)}
                  className="text-xs text-red-700 hover:underline"
                >
                  Remove
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DELIV_COLUMNS.map(([col, label]) => (
                <div key={col} className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-framework/80">
                    {label}
                    {i === 0 && col === 'type' && <span className="text-results text-[10px] ml-1">REQUIRED</span>}
                  </label>
                  <input
                    type="text"
                    value={d[col] ?? ''}
                    onChange={(e) => props.onSetDeliv(i, col, e.target.value)}
                    placeholder={col === 'specs' ? 'Paste a link' : ''}
                    className="px-2 py-1 border border-canvas rounded text-sm bg-clarity"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
        <button
          onClick={props.onAddDeliv}
          className="self-start px-3 py-1.5 border border-canvas text-sm rounded hover:border-framework/40"
        >
          + Add another deliverable
        </button>
      </div>
    );
  }

  const label = (
    <label className="text-sm font-semibold" htmlFor={`f-${f.k}`}>
      {f.q}
      {f.req && <span className="text-results text-xs ml-1">REQUIRED</span>}
    </label>
  );
  const help = f.creative ? (
    <div className="text-sm text-results italic" style={{ fontFamily: 'Grape Nuts, cursive' }}>
      For the creative team to complete during development.
    </div>
  ) : f.help ? (
    <div className="text-xs text-framework/70">{f.help}</div>
  ) : null;

  const marked = isMark(v);
  const chips = (
    <div className="flex gap-1 shrink-0">
      <button
        type="button"
        onClick={() => props.onToggleMark(f.k, 'TBD')}
        className={`px-2 py-0.5 rounded-full border text-xs font-semibold ${
          v === 'TBD' ? 'bg-amber-100 border-amber-400 text-amber-800' : 'border-canvas text-framework/60'
        }`}
      >
        TBD
      </button>
      <button
        type="button"
        onClick={() => props.onToggleMark(f.k, 'N/A')}
        className={`px-2 py-0.5 rounded-full border text-xs font-semibold ${
          v === 'N/A' ? 'bg-canvas border-framework/30 text-framework' : 'border-canvas text-framework/60'
        }`}
      >
        N/A
      </button>
    </div>
  );

  if (f.t === 'link') {
    const rows = marked ? [] : props.linksFor(f.k);
    return (
      <div className="flex flex-col gap-1.5">
        {label}
        {help}
        <div className="flex gap-2 items-start flex-wrap">
          <div className="flex-1 min-w-[280px] flex flex-col gap-1.5">
            {marked ? (
              <div className="text-sm text-framework/70 italic px-2 py-1">Marked {v}</div>
            ) : (
              <>
                {rows.map((r, i) => (
                  <div key={i} className="flex gap-1.5 items-center flex-wrap">
                    <input
                      type="text"
                      value={r.label ?? ''}
                      onChange={(e) => props.onSetLinkRow(f.k, i, 'label', e.target.value)}
                      placeholder="Label"
                      className="flex-1 min-w-[150px] px-2 py-1 border border-canvas rounded text-sm"
                    />
                    <input
                      type="text"
                      value={r.url ?? ''}
                      onChange={(e) => props.onSetLinkRow(f.k, i, 'url', e.target.value)}
                      placeholder="Paste a link"
                      className="flex-[2] min-w-[220px] px-2 py-1 border border-canvas rounded text-sm"
                    />
                    {isUrl(r.url) && (
                      <a href={r.url!.trim()} target="_blank" rel="noreferrer" className="text-xs text-results hover:underline px-1">
                        Open
                      </a>
                    )}
                    {rows.length > 1 && (
                      <button
                        onClick={() => props.onRemoveLinkRow(f.k, i)}
                        className="text-xs text-red-700 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                <button
                  onClick={() => props.onAddLinkRow(f.k)}
                  className="self-start text-xs text-results hover:underline mt-1"
                >
                  + Add another link
                </button>
              </>
            )}
          </div>
          {chips}
        </div>
      </div>
    );
  }

  if (f.t === 'tone') {
    return (
      <div className="flex flex-col gap-1.5">
        {label}
        {help}
        <div className="flex gap-1.5 flex-wrap">
          {TONES.map((t) => {
            const on = props.toneValues.includes(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => props.onToggleTone(t)}
                className={`px-2 py-0.5 rounded-full border text-xs ${
                  on ? 'bg-atmosphere border-momentum text-framework' : 'border-canvas text-framework/60 border-dashed'
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // text / area / date / select
  const control =
    f.t === 'area' ? (
      <textarea
        id={`f-${f.k}`}
        value={marked ? '' : (v ?? '')}
        onChange={(e) => props.onSetField(f.k, e.target.value)}
        placeholder={marked ? `Marked ${v}` : (f.ph ?? '')}
        rows={3}
        className={`flex-1 min-w-[280px] px-2 py-1.5 border border-canvas rounded text-sm ${marked ? 'bg-canvas/30' : ''}`}
      />
    ) : f.t === 'select' ? (
      <select
        id={`f-${f.k}`}
        value={v ?? ''}
        onChange={(e) => props.onSetField(f.k, e.target.value)}
        className="flex-1 min-w-[280px] px-2 py-1.5 border border-canvas rounded text-sm"
      >
        {(f.opts ?? []).map((o) => (
          <option key={o} value={o}>
            {o || 'Select…'}
          </option>
        ))}
      </select>
    ) : (
      <input
        id={`f-${f.k}`}
        type={f.t === 'date' ? 'date' : 'text'}
        value={marked ? '' : (v ?? '')}
        onChange={(e) => props.onSetField(f.k, e.target.value)}
        placeholder={marked ? `Marked ${v}` : (f.ph ?? '')}
        className={`flex-1 min-w-[220px] px-2 py-1.5 border border-canvas rounded text-sm ${marked ? 'bg-canvas/30' : ''}`}
      />
    );

  return (
    <div className="flex flex-col gap-1.5">
      {label}
      {help}
      <div className="flex gap-2 items-start flex-wrap">
        {control}
        {f.t !== 'select' && chips}
      </div>

      {/* Optional extra link rows ("links: true" on the field) */}
      {f.links && (
        <div className="flex flex-col gap-1.5 mt-1 pl-1 border-l-2 border-canvas ml-1">
          {(props.extrasFor(f.k) ?? []).map((r, i) => (
            <div key={i} className="flex gap-1.5 items-center flex-wrap">
              <input
                type="text"
                value={r.label ?? ''}
                onChange={(e) => props.onSetExtra(f.k, i, 'label', e.target.value)}
                placeholder="Label"
                className="flex-1 min-w-[140px] px-2 py-1 border border-canvas rounded text-xs"
              />
              <input
                type="text"
                value={r.url ?? ''}
                onChange={(e) => props.onSetExtra(f.k, i, 'url', e.target.value)}
                placeholder="Paste a link"
                className="flex-[2] min-w-[200px] px-2 py-1 border border-canvas rounded text-xs"
              />
              {isUrl(r.url) && (
                <a href={r.url!.trim()} target="_blank" rel="noreferrer" className="text-xs text-results hover:underline px-1">
                  Open
                </a>
              )}
              <button
                onClick={() => props.onRemoveExtra(f.k, i)}
                className="text-xs text-red-700 hover:underline"
              >
                Remove
              </button>
            </div>
          ))}
          <button
            onClick={() => props.onAddExtra(f.k)}
            className="self-start text-xs text-results hover:underline"
          >
            {props.extrasFor(f.k).length ? '+ Add another link' : '+ Add a link'}
          </button>
        </div>
      )}
    </div>
  );
}
