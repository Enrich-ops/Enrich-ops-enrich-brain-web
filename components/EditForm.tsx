'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function EditForm({ path, initial, slug }: { path: string; initial: string; slug: string }) {
  const [content, setContent] = useState(initial);
  const [message, setMessage] = useState(`Edit ${path}`);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ prUrl: string; prNumber: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/brain/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path, newContent: content, message }),
      });
      if (!res.ok) throw new Error(await res.text());
      setResult(await res.json());
    } catch (err: any) {
      setError(err.message || String(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div className="bg-clarity border border-canvas rounded p-6">
        <h2 className="text-xl font-semibold text-strategy mb-2">PR opened</h2>
        <p className="text-sm text-framework/70 mb-4">
          Your proposed change is pull request #{result.prNumber} on the brain repo. Ryan will review and merge.
        </p>
        <div className="flex gap-2">
          <a
            href={result.prUrl}
            target="_blank"
            rel="noreferrer"
            className="bg-momentum text-clarity px-4 py-2 rounded hover:bg-results"
          >
            View PR on GitHub
          </a>
          <Link href={`/wiki/${slug}`} className="border border-canvas px-4 py-2 rounded hover:bg-foundation">
            Back to page
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-framework mb-1">Commit message</label>
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full border border-canvas rounded px-3 py-2 bg-clarity"
          required
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-framework mb-1">Content</label>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full border border-canvas rounded px-3 py-2 bg-clarity font-mono text-sm"
          rows={30}
          required
        />
      </div>
      {error && <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded text-sm">{error}</div>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={submitting || content === initial}
          className="bg-momentum text-clarity px-4 py-2 rounded hover:bg-results disabled:opacity-40"
        >
          {submitting ? 'Opening PR…' : 'Propose change'}
        </button>
        <Link href={`/wiki/${slug}`} className="border border-canvas px-4 py-2 rounded hover:bg-foundation">
          Cancel
        </Link>
      </div>
    </form>
  );
}
