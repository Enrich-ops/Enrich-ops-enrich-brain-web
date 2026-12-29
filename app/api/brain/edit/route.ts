import { auth } from '@/lib/auth';
import { openEditPR } from '@/lib/github';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.email) return new Response('Unauthorized', { status: 401 });

  const { path, newContent, message } = (await req.json()) as {
    path: string;
    newContent: string;
    message?: string;
  };

  if (!path || typeof newContent !== 'string') {
    return new Response('Bad request', { status: 400 });
  }

  // Safety: only let the app propose edits to the brain's wiki/raw/outputs (not CLAUDE.md or .github).
  if (!/^(wiki|raw|outputs)\//.test(path) && path !== 'README.md') {
    return new Response(`Refused: edits outside wiki/, raw/, outputs/ not allowed from here (got: ${path})`, {
      status: 403,
    });
  }

  try {
    const result = await openEditPR({
      path,
      newContent,
      message: message || `Edit ${path} via brain-web`,
      authorEmail: session.user.email,
      authorName: session.user.name || session.user.email,
    });
    return Response.json(result);
  } catch (e: any) {
    return new Response(`Failed to open PR: ${e.message || e}`, { status: 500 });
  }
}
