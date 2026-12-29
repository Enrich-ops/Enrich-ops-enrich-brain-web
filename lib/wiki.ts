import type { TreeEntry } from './github';

export type NavNode = {
  name: string;         // display name (file basename or folder name)
  path: string;         // full path in repo
  type: 'file' | 'folder';
  children?: NavNode[];
};

/** Build a nested nav tree from flat repo entries. Markdown files only. */
export function buildNavTree(entries: TreeEntry[]): NavNode[] {
  const root: NavNode[] = [];
  const dirIndex = new Map<string, NavNode>();

  // Keep wiki/, raw/ markdown, outputs/, CLAUDE.md
  const relevant = entries.filter(
    (e) =>
      e.type === 'blob' &&
      (e.path.endsWith('.md') || e.path === 'CLAUDE.md') &&
      !e.path.startsWith('.github/'),
  );

  for (const e of relevant) {
    const parts = e.path.split('/');
    const fileName = parts.pop()!;
    let bucket = root;
    let accum = '';
    for (const part of parts) {
      accum = accum ? `${accum}/${part}` : part;
      let dir = dirIndex.get(accum);
      if (!dir) {
        dir = { name: part, path: accum, type: 'folder', children: [] };
        dirIndex.set(accum, dir);
        bucket.push(dir);
      }
      bucket = dir.children!;
    }
    bucket.push({ name: fileName.replace(/\.md$/, ''), path: e.path, type: 'file' });
  }

  // Sort: folders first, then files, alpha within.
  const sortTree = (nodes: NavNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((n) => n.children && sortTree(n.children));
  };
  sortTree(root);

  return root;
}

/** Convert a repo path like "wiki/clients/atwal.md" to the URL slug "wiki/clients/atwal". */
export function pathToSlug(repoPath: string): string {
  return repoPath.replace(/\.md$/, '');
}

/** Convert a URL slug back to repo path (adds .md). */
export function slugToPath(slug: string): string {
  return slug.endsWith('.md') ? slug : `${slug}.md`;
}

/** Resolve [[link]] targets against the known file list. Returns a slug or null. */
export function resolveWikiLink(linkTarget: string, allFiles: string[]): string | null {
  const target = linkTarget.trim();
  // If already looks like a full path with directory, try as-is
  const candidates = [
    target,
    `wiki/${target}`,
    `wiki/${target}.md`,
    `${target}.md`,
  ].map((c) => c.replace(/\.md$/, ''));

  // Also try matching by basename
  const basenameMatch = allFiles.find((f) => f.replace(/\.md$/, '').endsWith(`/${target}`) || f === `${target}.md`);
  if (basenameMatch) return pathToSlug(basenameMatch);

  for (const c of candidates) {
    const withMd = `${c}.md`;
    if (allFiles.includes(withMd)) return c;
  }
  return null;
}

/** Transform all [[...]] wiki-links in markdown into proper markdown links. */
export function rewriteWikiLinks(markdown: string, allFiles: string[]): string {
  return markdown.replace(/\[\[([^\]\|]+)(?:\|([^\]]+))?\]\]/g, (_m, target, label) => {
    const slug = resolveWikiLink(target, allFiles);
    const display = (label || target).trim();
    if (slug) return `[${display}](/wiki/${slug})`;
    return `[${display}](#broken-link)`; // rendered but marked
  });
}
