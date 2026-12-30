import { getOpenTasks, getActiveProjects, type TwTask } from '@/lib/teamwork';
import Link from 'next/link';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function dueBadge(due?: string): { label: string; className: string } {
  if (!due) return { label: 'no due date', className: 'bg-canvas text-framework' };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(due);
  const days = Math.round((d.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return { label: `${-days}d overdue`, className: 'bg-red-100 text-red-800' };
  if (days === 0) return { label: 'today', className: 'bg-amber-100 text-amber-800' };
  if (days <= 2) return { label: `in ${days}d`, className: 'bg-amber-50 text-amber-700' };
  if (days <= 7) return { label: `in ${days}d`, className: 'bg-atmosphere text-strategy' };
  return { label: d.toISOString().slice(0, 10), className: 'bg-canvas text-framework' };
}

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const sp = await searchParams;
  const view = sp.view ?? 'assignee';

  let tasksRes: Awaited<ReturnType<typeof getOpenTasks>>;
  let projects: Awaited<ReturnType<typeof getActiveProjects>>;
  let error: string | null = null;
  try {
    [tasksRes, projects] = await Promise.all([
      getOpenTasks({ limit: 500 }),
      getActiveProjects(),
    ]);
  } catch (e: any) {
    return (
      <div className="p-8 max-w-5xl">
        <h1 className="text-2xl font-semibold text-strategy mb-4">Tasks</h1>
        <div className="bg-red-50 border border-red-200 rounded p-4 text-sm text-red-800">
          <div className="font-medium mb-1">Teamwork is unreachable.</div>
          <div className="font-mono text-xs break-all">{e?.message ?? String(e)}</div>
          <div className="mt-2 text-red-700">
            Check that <code>TEAMWORK_API_KEY</code> and <code>TEAMWORK_HOST</code> are set in Vercel.
          </div>
        </div>
      </div>
    );
  }

  const tasks = tasksRes.tasks ?? [];
  const users = tasksRes.included?.users ?? {};
  const projs = tasksRes.included?.projects ?? {};
  const companies = tasksRes.included?.companies ?? {};
  const projectById = new Map(projects.map((p) => [p.id, p]));

  const userName = (id: number) => {
    const u = users[String(id)];
    return u ? `${u.firstName} ${u.lastName}`.trim() : `user ${id}`;
  };
  const projectName = (id: number) => {
    const p = projectById.get(id);
    if (p) return p.company?.name ? `${p.name} · ${p.company.name}` : p.name;
    const j = projs[String(id)];
    if (!j) return `project ${id}`;
    const co = j.companyId ? companies[String(j.companyId)]?.name : undefined;
    return co ? `${j.name} · ${co}` : j.name;
  };

  // Overdue count for the header
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overdue = tasks.filter((t) => t.dueDate && new Date(t.dueDate).getTime() < today.getTime()).length;

  // Group: by assignee or by project
  type Group = { key: string; label: string; tasks: TwTask[] };
  const groupsMap = new Map<string, Group>();

  if (view === 'project') {
    for (const t of tasks) {
      const key = `p${t.projectId}`;
      const label = projectName(t.projectId);
      if (!groupsMap.has(key)) groupsMap.set(key, { key, label, tasks: [] });
      groupsMap.get(key)!.tasks.push(t);
    }
  } else {
    for (const t of tasks) {
      const ids = (t.assigneeIds ?? []).length > 0 ? t.assigneeIds : [-1];
      for (const uid of ids) {
        const key = `u${uid}`;
        const label = uid === -1 ? 'Unassigned' : userName(uid);
        if (!groupsMap.has(key)) groupsMap.set(key, { key, label, tasks: [] });
        groupsMap.get(key)!.tasks.push(t);
      }
    }
  }

  const groups = [...groupsMap.values()].sort((a, b) => {
    if (b.tasks.length !== a.tasks.length) return b.tasks.length - a.tasks.length;
    return a.label.localeCompare(b.label);
  });

  return (
    <div className="p-8 max-w-6xl">
      <div className="flex items-baseline justify-between mb-2">
        <h1 className="text-2xl font-semibold text-strategy">Tasks</h1>
        <div className="flex gap-1 text-sm">
          <Link
            href="/tasks"
            className={`px-3 py-1 rounded ${view === 'assignee' ? 'bg-strategy text-clarity' : 'text-strategy hover:bg-atmosphere'}`}
          >
            By person
          </Link>
          <Link
            href="/tasks?view=project"
            className={`px-3 py-1 rounded ${view === 'project' ? 'bg-strategy text-clarity' : 'text-strategy hover:bg-atmosphere'}`}
          >
            By project
          </Link>
        </div>
      </div>
      <p className="text-sm text-framework mb-6">
        {tasks.length} open · <span className={overdue ? 'text-red-700 font-medium' : ''}>{overdue} overdue</span> · live from Teamwork (cached 10&nbsp;min)
      </p>

      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.key} className="bg-clarity rounded-lg border border-canvas overflow-hidden">
            <header className="px-4 py-2 bg-foundation border-b border-canvas flex items-baseline justify-between">
              <h2 className="font-semibold text-strategy">{g.label}</h2>
              <span className="text-xs text-framework">{g.tasks.length} open</span>
            </header>
            <ul className="divide-y divide-canvas">
              {g.tasks.slice(0, 50).map((t) => {
                const d = dueBadge(t.dueDate);
                return (
                  <li key={t.id} className="px-4 py-2 flex items-start gap-3 text-sm">
                    <span className={`shrink-0 px-2 py-0.5 rounded text-xs font-medium ${d.className}`}>
                      {d.label}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-framework">{t.name}</div>
                      {view !== 'project' && (
                        <div className="text-xs text-framework/70 truncate">{projectName(t.projectId)}</div>
                      )}
                      {view === 'project' && (t.assigneeIds ?? []).length > 0 && (
                        <div className="text-xs text-framework/70 truncate">
                          {t.assigneeIds.map(userName).join(', ')}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
              {g.tasks.length > 50 && (
                <li className="px-4 py-2 text-xs text-framework/70">+{g.tasks.length - 50} more</li>
              )}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
