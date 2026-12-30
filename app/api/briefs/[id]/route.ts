import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { deleteBrief, getBrief, updateBrief, type BriefData } from '@/lib/briefs';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.email) return new Response('Unauthorized', { status: 401 });
  const { id } = await ctx.params;
  const brief = await getBrief(id);
  if (!brief) return new Response('Not found', { status: 404 });
  return NextResponse.json({ brief });
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return new Response('Unauthorized', { status: 401 });
  const { id } = await ctx.params;
  const existing = await getBrief(id);
  if (!existing) return new Response('Not found', { status: 404 });
  if (existing.status !== 'draft') {
    return new Response('Brief is no longer a draft — reopen it to edit', { status: 409 });
  }
  const body = (await req.json()) as { data?: BriefData };
  if (!body.data) return new Response('Missing data', { status: 400 });
  const brief = await updateBrief(id, body.data, email);
  return NextResponse.json({ brief });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.email) return new Response('Unauthorized', { status: 401 });
  const { id } = await ctx.params;
  const ok = await deleteBrief(id);
  if (!ok) return new Response('Not found', { status: 404 });
  return NextResponse.json({ ok: true });
}
