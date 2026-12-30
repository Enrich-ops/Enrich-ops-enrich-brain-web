import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getBrief } from '@/lib/briefs';
import BriefEditor from '@/components/BriefEditor';

export const dynamic = 'force-dynamic';

export default async function EditBriefPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.email) redirect('/signin');
  const { id } = await params;
  const brief = await getBrief(id);
  if (!brief) notFound();
  if (brief.status !== 'draft') {
    // Non-drafts are view-only
    redirect(`/briefs/${id}`);
  }
  return <BriefEditor brief={brief} />;
}
