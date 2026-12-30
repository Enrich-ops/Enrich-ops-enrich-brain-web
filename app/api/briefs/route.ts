import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { blankBrief, createBrief, listBriefs, newId, type BriefData } from '@/lib/briefs';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await auth();
  if (!session?.user?.email) return new Response('Unauthorized', { status: 401 });
  const briefs = await listBriefs();
  return NextResponse.json({ briefs });
}

export async function POST(req: Request) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return new Response('Unauthorized', { status: 401 });

  let body: { data?: Partial<BriefData> } = {};
  try {
    body = await req.json();
  } catch {
    // body optional
  }
  const data: BriefData = {
    ...blankBrief(),
    ...(body.data ?? {}),
    cover: {
      ...blankBrief().cover,
      ...(body.data?.cover ?? {}),
      preparedBy: body.data?.cover?.preparedBy || session.user?.name || email,
    },
  };
  const id = newId();
  const brief = await createBrief(id, data, email);
  return NextResponse.json({ brief });
}
