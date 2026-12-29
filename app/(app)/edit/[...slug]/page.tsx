import { readFile } from '@/lib/github';
import { slugToPath } from '@/lib/wiki';
import EditForm from '@/components/EditForm';
import { notFound } from 'next/navigation';

export default async function EditPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const path = slugToPath(slug.join('/'));
  const file = await readFile(path);
  if (!file) notFound();

  return (
    <div className="max-w-4xl mx-auto p-8">
      <div className="mb-6 pb-3 border-b border-canvas">
        <div className="text-sm text-framework/60 font-mono">Editing: {path}</div>
        <p className="text-sm text-framework/70 mt-2">
          Submitting creates a branch and opens a PR on the brain repo. Your change isn't live until Ryan merges it.
        </p>
      </div>
      <EditForm path={path} initial={file.content} slug={slug.join('/')} />
    </div>
  );
}
