import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { blankBrief, createBrief, newId } from '@/lib/briefs';

export const dynamic = 'force-dynamic';

export default async function NewBriefPage() {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) redirect('/signin');
  const id = newId();
  const data = blankBrief();
  data.cover.preparedBy = session!.user?.name || email;
  await createBrief(id, data, email);
  redirect(`/briefs/${id}/edit`);
}
