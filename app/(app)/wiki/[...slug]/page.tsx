import { readFile, listTree } from '@/lib/github';
import { rewriteWikiLinks, slugToPath } from '@/lib/wiki';
import MarkdownView from '@/components/MarkdownView';
import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { notFound } from 'next/navigation';

export default async function WikiPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const path = slugToPath(slug.join('/'));
  const file = await readFile(path);
  if (!file) notFound();

  const entries = await listTree();
  const allMd = entries.filter((e) => e.type === 'blob' && e.path.endsWith('.md')).map((e) => e.path);
  const rendered = rewriteWikiLinks(file.content, allMd);

  return (
    <div className="max-w-4xl mx-auto p-8">
      <div className="flex items-center justify-between mb-6 pb-3 border-b border-canvas">
        <div className="text-sm text-framework/60 font-mono">{path}</div>
        <Link
          href={`/edit/${slug.join('/')}`}
          className="flex items-center gap-1.5 text-sm text-momentum hover:text-results"
        >
          <Pencil size={14} /> Edit
        </Link>
      </div>
      <article className="prose-brain">
        <MarkdownView content={rendered} />
      </article>
    </div>
  );
}
