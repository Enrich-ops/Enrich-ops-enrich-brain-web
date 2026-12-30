import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { completeBrief } from '@/lib/briefs';

export const dynamic = 'force-dynamic';

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return new Response('Unauthorized', { status: 401 });
  const { id } = await ctx.params;
  const brief = await completeBrief(id, email);
  if (!brief) return new Response('Not found or not in progress', { status: 409 });
  return NextResponse.json({ brief });
}
