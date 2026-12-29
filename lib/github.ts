import { Octokit } from '@octokit/rest';

const OWNER = process.env.BRAIN_REPO_OWNER || 'Enrich-ops';
const REPO = process.env.BRAIN_REPO_NAME || 'enrich_brain';
const BRANCH = process.env.BRAIN_REPO_BRANCH || 'main';

function client() {
  return new Octokit({ auth: process.env.GITHUB_TOKEN });
}

export type TreeEntry = { path: string; type: 'tree' | 'blob'; sha: string };

// Short in-memory cache per server instance. 60s is enough for team use.
let cache: { at: number; entries: TreeEntry[] } | null = null;
const TTL_MS = 60_000;

export async function listTree(): Promise<TreeEntry[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.entries;
  const gh = client();
  const { data: ref } = await gh.git.getRef({ owner: OWNER, repo: REPO, ref: `heads/${BRANCH}` });
  const { data: tree } = await gh.git.getTree({
    owner: OWNER,
    repo: REPO,
    tree_sha: ref.object.sha,
    recursive: 'true',
  });
  const entries: TreeEntry[] = tree.tree
    .filter((t) => t.path && (t.type === 'tree' || t.type === 'blob'))
    .map((t) => ({ path: t.path!, type: t.type as 'tree' | 'blob', sha: t.sha! }));
  cache = { at: Date.now(), entries };
  return entries;
}

export async function readFile(path: string): Promise<{ content: string; sha: string } | null> {
  try {
    const gh = client();
    const { data } = await gh.repos.getContent({ owner: OWNER, repo: REPO, path, ref: BRANCH });
    if (Array.isArray(data) || data.type !== 'file') return null;
    const content = Buffer.from(data.content, data.encoding as BufferEncoding).toString('utf-8');
    return { content, sha: data.sha };
  } catch (e: any) {
    if (e.status === 404) return null;
    throw e;
  }
}

/** Create a branch + commit + PR with the new content for `path`. Returns PR URL. */
export async function openEditPR(args: {
  path: string;
  newContent: string;
  message: string;
  authorEmail: string;
  authorName: string;
}): Promise<{ prUrl: string; prNumber: number; branch: string }> {
  const gh = client();

  // Get base sha
  const { data: baseRef } = await gh.git.getRef({ owner: OWNER, repo: REPO, ref: `heads/${BRANCH}` });
  const baseSha = baseRef.object.sha;

  // Branch name: safe slug of path + timestamp
  const slug = args.path.replace(/[^a-zA-Z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const stamp = new Date().toISOString().replace(/[^\dT]/g, '').slice(0, 15);
  const branchName = `edit/${slug}-${stamp}`;

  // Create branch
  await gh.git.createRef({
    owner: OWNER,
    repo: REPO,
    ref: `refs/heads/${branchName}`,
    sha: baseSha,
  });

  // Read current file (to get its sha for update)
  const existing = await readFile(args.path);
  const contentB64 = Buffer.from(args.newContent, 'utf-8').toString('base64');

  await gh.repos.createOrUpdateFileContents({
    owner: OWNER,
    repo: REPO,
    path: args.path,
    message: args.message,
    content: contentB64,
    branch: branchName,
    sha: existing?.sha,
    committer: { name: args.authorName, email: args.authorEmail },
    author: { name: args.authorName, email: args.authorEmail },
  });

  const { data: pr } = await gh.pulls.create({
    owner: OWNER,
    repo: REPO,
    title: args.message.split('\n')[0] || `Edit ${args.path}`,
    head: branchName,
    base: BRANCH,
    body: `Proposed by ${args.authorName} <${args.authorEmail}> via enrich-brain-web.`,
    maintainer_can_modify: true,
  });

  return { prUrl: pr.html_url, prNumber: pr.number, branch: branchName };
}

export function brainRepoInfo() {
  return { owner: OWNER, name: REPO, branch: BRANCH };
}
