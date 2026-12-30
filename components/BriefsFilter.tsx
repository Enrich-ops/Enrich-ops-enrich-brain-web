'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';

type Row = {
  id: string;
  status: string;
  statusLabel: string;
  statusClass: string;
  client: string;
  project: string;
  preparedBy: string;
  dFilesLabel: string | null;
  missing: number;
  tbd: number;
  updatedAgo: string;
};

const FILTERS: Array<[string, string]> = [
  ['all', 'All'],
  ['draft', 'Drafts'],
  ['submitted', 'Submitted'],
  ['progress', 'In progress'],
  ['complete', 'Complete'],
];

export default function BriefsFilter({ rows }: { rows: Row[] }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!needle) return true;
      return [r.client, r.project, r.preparedBy].join(' ').toLowerCase().includes(needle);
    });
  }, [rows, q, filter]);

  if (rows.length === 0) {
    return (
      <div className="bg-clarity rounded-lg border border-canvas p-12 text-center">
        <div className="text-xl text-strategy mb-2" style={{ fontFamily: 'Grape Nuts, cursive' }}>
          No briefs yet.
        </div>
        <p className="text-sm text-framework max-w-md mx-auto mb-5">
          Briefs you and your team start will show up here. Drafts save as you type, so you can come back and finish later.
        </p>
        <Link
          href="/briefs/new"
          className="inline-flex items-center px-3 py-1.5 bg-momentum text-strategy font-semibold text-sm rounded hover:brightness-110"
        >
          Start the first brief
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="flex gap-3 items-center flex-wrap mb-4">
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search client or project"
          className="flex-1 max-w-xs px-3 py-2 border border-canvas rounded text-sm"
        />
        <div className="flex gap-1 flex-wrap">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-3 py-1 rounded-full text-xs font-medium border ${
                filter === k
                  ? 'bg-strategy text-clarity border-strategy'
                  : 'border-canvas text-framework/70 hover:border-framework/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-clarity rounded-lg border border-canvas overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-foundation text-left text-xs uppercase tracking-wider text-framework/70">
            <tr>
              <th className="px-3 py-2">Project</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Prepared by</th>
              <th className="px-3 py-2">Final files due</th>
              <th className="px-3 py-2">Needs attention</th>
              <th className="px-3 py-2">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-canvas">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-framework/60">
                  No briefs match this filter.
                </td>
              </tr>
            ) : (
              visible.map((r) => (
                <tr key={r.id} className="hover:bg-atmosphere/40 cursor-pointer">
                  <td className="px-3 py-2">
                    <Link
                      href={r.status === 'draft' ? `/briefs/${r.id}/edit` : `/briefs/${r.id}`}
                      className="block"
                    >
                      <div className="font-semibold text-framework">{r.project || 'Untitled brief'}</div>
                      <div className="text-xs text-framework/60">{r.client || 'No client yet'}</div>
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${r.statusClass}`}>
                      {r.statusLabel}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-framework/80 text-xs">{r.preparedBy}</td>
                  <td className="px-3 py-2 text-framework/80 text-xs">
                    {r.dFilesLabel || <span className="text-framework/40">Not set</span>}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {r.missing > 0 && (
                      <span className="inline-block px-2 py-0.5 rounded bg-red-100 text-red-800 font-medium mr-1">
                        {r.missing} missing
                      </span>
                    )}
                    {r.tbd > 0 && (
                      <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                        {r.tbd} TBD
                      </span>
                    )}
                    {r.missing === 0 && r.tbd === 0 && <span className="text-framework/40">None</span>}
                  </td>
                  <td className="px-3 py-2 text-framework/60 text-xs">{r.updatedAgo}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
