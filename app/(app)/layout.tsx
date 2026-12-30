import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { listTree } from '@/lib/github';
import { buildNavTree } from '@/lib/wiki';
import Nav from '@/components/Nav';
import SignOutButton from '@/components/SignOutButton';
import Link from 'next/link';
import { MessageSquare, BookOpen, CheckSquare, BarChart3, ClipboardList } from 'lucide-react';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect('/signin');

  const entries = await listTree();
  const tree = buildNavTree(entries);

  return (
    <div className="min-h-screen flex">
      <aside className="w-72 bg-strategy text-clarity flex flex-col">
        <div className="p-4 border-b border-clarity/10">
          <Link href="/" className="block">
            <div className="text-xl font-semibold">[en·rich]</div>
            <div className="text-xs tracking-widest text-momentum">BRAIN</div>
          </Link>
        </div>
        <div className="p-2 border-b border-clarity/10 grid grid-cols-2 gap-1">
          <Link href="/wiki/wiki/INDEX" className="flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-clarity/10 text-sm">
            <BookOpen size={14} /> Wiki
          </Link>
          <Link href="/tasks" className="flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-clarity/10 text-sm">
            <CheckSquare size={14} /> Tasks
          </Link>
          <Link href="/briefs" className="flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-clarity/10 text-sm">
            <ClipboardList size={14} /> Briefs
          </Link>
          <Link href="/digital-ads" className="flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-clarity/10 text-sm">
            <BarChart3 size={14} /> Ads
          </Link>
          <Link href="/chat" className="flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-clarity/10 text-sm col-span-2">
            <MessageSquare size={14} /> Chat
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          <Nav nodes={tree} />
        </div>
        <div className="p-3 border-t border-clarity/10 text-xs">
          <div className="text-clarity/60 truncate mb-2">{session.user?.email}</div>
          <SignOutButton />
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto bg-foundation">{children}</main>
    </div>
  );
}
