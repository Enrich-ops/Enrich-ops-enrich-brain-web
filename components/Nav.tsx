'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ChevronRight, ChevronDown, FileText, Folder } from 'lucide-react';
import type { NavNode } from '@/lib/wiki';
import { pathToSlug } from '@/lib/wiki';
import clsx from 'clsx';

function NavItem({ node, depth }: { node: NavNode; depth: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(depth < 1);

  if (node.type === 'file') {
    const slug = pathToSlug(node.path);
    const href = `/wiki/${slug}`;
    const active = pathname === href;
    return (
      <Link
        href={href}
        className={clsx(
          'flex items-center gap-1.5 px-2 py-1 text-sm rounded hover:bg-clarity/10 truncate',
          active && 'bg-momentum/20 text-momentum',
        )}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
      >
        <FileText size={12} className="shrink-0 opacity-60" />
        <span className="truncate">{node.name}</span>
      </Link>
    );
  }

  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-1.5 px-2 py-1 text-sm rounded hover:bg-clarity/10 text-left"
        style={{ paddingLeft: `${depth * 12 + 4}px` }}
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <Folder size={12} className="opacity-60" />
        <span className="truncate font-medium">{node.name}</span>
      </button>
      {open && node.children && (
        <div>
          {node.children.map((c) => (
            <NavItem key={c.path} node={c} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Nav({ nodes }: { nodes: NavNode[] }) {
  return (
    <nav className="space-y-0.5">
      {nodes.map((n) => (
        <NavItem key={n.path} node={n} depth={0} />
      ))}
    </nav>
  );
}
