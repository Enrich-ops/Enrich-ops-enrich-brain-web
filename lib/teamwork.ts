/**
 * Teamwork Projects API v3 wrapper.
 * Auth: Basic with the API key as username, "x" as password.
 * Host: enrichmarketing.teamwork.com (from TEAMWORK_HOST).
 * See https://apidocs.teamwork.com/docs/teamwork/v3
 */

const HOST = process.env.TEAMWORK_HOST || 'enrichmarketing.teamwork.com';
const KEY = process.env.TEAMWORK_API_KEY;

export type TwUser = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
};

export type TwProject = {
  id: number;
  name: string;
  status: string;
  company?: { id: number; name: string };
  startDate?: string;
  endDate?: string;
};

export type TwTask = {
  id: number;
  name: string;
  status: string;
  priority?: string;
  dueDate?: string;
  startDate?: string;
  completed: boolean;
  assigneeIds: number[];
  projectId: number;
  tasklistId: number;
  updatedAt?: string;
};

export type TwTasksResponse = {
  tasks: TwTask[];
  included?: {
    users?: Record<string, TwUser>;
    projects?: Record<string, { id: number; name: string; companyId?: number }>;
    companies?: Record<string, { id: number; name: string }>;
    tasklists?: Record<string, { id: number; name: string }>;
  };
};

// In-memory cache per server instance. 10 min default; passed-in ttl wins.
type CacheEntry = { at: number; data: unknown };
const cache = new Map<string, CacheEntry>();
const DEFAULT_TTL_MS = 10 * 60 * 1000;

/** Core fetch wrapper. Returns parsed JSON. Throws on non-2xx. */
export async function tw<T = unknown>(
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
  opts: { ttlMs?: number } = {},
): Promise<T> {
  if (!KEY) throw new Error('TEAMWORK_API_KEY is not set');

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) qs.set(k, String(v));
  }
  const url = `https://${HOST}/projects/api/v3${path}${qs.toString() ? `?${qs}` : ''}`;
  const ttl = opts.ttlMs ?? DEFAULT_TTL_MS;

  const cached = cache.get(url);
  if (cached && Date.now() - cached.at < ttl) return cached.data as T;

  const auth = Buffer.from(`${KEY}:x`).toString('base64');
  const res = await fetch(url, {
    headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Teamwork ${res.status} on ${path}: ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as T;
  cache.set(url, { at: Date.now(), data });
  return data;
}

/** The user that owns the API key (for "my tasks" on single-key setups). */
export async function getMe(): Promise<TwUser | null> {
  try {
    const data = await tw<{ person: TwUser }>('/me.json');
    return data.person ?? null;
  } catch {
    return null;
  }
}

/** Active projects, with company name resolved. Cached 10 min. */
export async function getActiveProjects(): Promise<TwProject[]> {
  const data = await tw<{
    projects: TwProject[];
    included?: { companies?: Record<string, { id: number; name: string }> };
  }>('/projects.json', {
    'status': 'active',
    'include': 'companies',
    'pageSize': 250,
  });
  const companies = data.included?.companies ?? {};
  return (data.projects ?? []).map((p: any) => {
    const companyId = p.company?.id ?? p.companyId;
    const company = companyId && companies[companyId] ? companies[companyId] : p.company;
    return { ...p, company };
  });
}

/**
 * Open tasks across the whole account. `assignedTo` optional. `limit` caps.
 * The join data (users/projects/companies/tasklists) is in `included`.
 */
export async function getOpenTasks(opts: { assignedTo?: number; limit?: number } = {}): Promise<TwTasksResponse> {
  return tw<TwTasksResponse>('/tasks.json', {
    'completed': false,
    'include': 'users,projects,companies,tasklists',
    'orderBy': 'duedate',
    'orderMode': 'asc',
    'pageSize': opts.limit ?? 200,
    ...(opts.assignedTo ? { 'assigneeUserIds': opts.assignedTo } : {}),
  });
}

/**
 * A short plain-text Teamwork snapshot for the chat system prompt.
 * Keep it compact — this goes into every chat turn.
 */
export async function teamworkSummaryForBrain(): Promise<string> {
  try {
    const projects = await getActiveProjects();
    const tasksRes = await getOpenTasks({ limit: 500 });
    const tasks = tasksRes.tasks ?? [];
    const users = tasksRes.included?.users ?? {};
    const projs = tasksRes.included?.projects ?? {};

    // Group open task counts by project
    const byProject = new Map<number, number>();
    for (const t of tasks) byProject.set(t.projectId, (byProject.get(t.projectId) ?? 0) + 1);

    // Group open task counts by assignee
    const byAssignee = new Map<number, number>();
    for (const t of tasks) for (const u of t.assigneeIds ?? []) byAssignee.set(u, (byAssignee.get(u) ?? 0) + 1);

    const topProjects = projects
      .slice(0, 50)
      .map((p) => `- ${p.name}${p.company?.name ? ` (${p.company.name})` : ''}: ${byProject.get(p.id) ?? 0} open tasks`)
      .join('\n');

    const assignees = [...byAssignee.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([uid, n]) => {
        const u = users[String(uid)];
        const name = u ? `${u.firstName} ${u.lastName}`.trim() : `user ${uid}`;
        return `- ${name}: ${n} open tasks`;
      })
      .join('\n');

    const asOf = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    return `LIVE TEAMWORK SNAPSHOT (as of ${asOf}, cached 10 min)
Active projects: ${projects.length}. Open tasks: ${tasks.length}.

PROJECTS (open task counts):
${topProjects || '(none)'}

TOP ASSIGNEES (open task counts):
${assignees || '(none)'}`;
  } catch (e: any) {
    return `LIVE TEAMWORK SNAPSHOT: unavailable (${e?.message ?? 'unknown error'})`;
  }
}
