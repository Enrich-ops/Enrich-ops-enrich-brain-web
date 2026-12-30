'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { BriefStatus } from '@/lib/brief-schema';

export default function BriefActions({ id, status, canSubmit }: { id: string; status: BriefStatus; canSubmit: boolean }) {
  const router = useRouter();
  const [busy, startBusy] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  async function act(path: string) {
    setErr(null);
    startBusy(async () => {
      const res = await fetch(`/api/briefs/${id}/${path}`, { method: 'POST' });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        setErr(text || `Action failed (${res.status})`);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        {status === 'draft' && (
          <button
            onClick={() => act('submit')}
            disabled={busy || !canSubmit}
            title={!canSubmit ? 'Fill required fields first' : ''}
            className="px-3 py-1.5 bg-momentum text-strategy font-semibold text-sm rounded hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Send to Creative
          </button>
        )}
        {status === 'submitted' && (
          <>
            <button
              onClick={() => act('approve')}
              disabled={busy}
              className="px-3 py-1.5 bg-momentum text-strategy font-semibold text-sm rounded hover:brightness-110 disabled:opacity-50"
            >
              Approve — start work
            </button>
            <button
              onClick={() => act('reopen')}
              disabled={busy}
              className="px-3 py-1.5 border border-canvas text-sm rounded hover:border-framework/40"
            >
              Send back to draft
            </button>
          </>
        )}
        {status === 'progress' && (
          <>
            <button
              onClick={() => act('complete')}
              disabled={busy}
              className="px-3 py-1.5 bg-momentum text-strategy font-semibold text-sm rounded hover:brightness-110 disabled:opacity-50"
            >
              Mark complete
            </button>
            <button
              onClick={() => act('reopen')}
              disabled={busy}
              className="px-3 py-1.5 border border-canvas text-sm rounded hover:border-framework/40"
            >
              Reopen as draft
            </button>
          </>
        )}
      </div>
      {err && <div className="text-xs text-red-700">{err}</div>}
    </div>
  );
}
