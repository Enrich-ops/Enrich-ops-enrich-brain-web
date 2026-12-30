/**
 * Brief persistence + domain helpers. Vercel Postgres backs it.
 * Table is created on first access; no migration script needed.
 */

import { createPool } from '@vercel/postgres';
import { ALL_FIELDS, COVER_FIELDS, type BriefStatus } from './brief-schema';

// Explicitly use the brain-web-db Postgres store. The Vercel integration
// prefixes env vars with the store name (uppercased, underscores), so
// `brain-web-db` becomes BRAIN_WEB_DB_*. Falls back to the unprefixed
// POSTGRES_URL for local dev or if the store is ever reattached unprefixed.
const connectionString =
  process.env.BRAIN_WEB_DB_POSTGRES_URL ?? process.env.POSTGRES_URL;

const pool = createPool({ connectionString });
const sql = pool.sql.bind(pool);

export type DeliverableRow = Partial<Record<string, string>>;
export type LinkRow = { label?: string; url?: string };

export type BriefData = {
  cover: Record<string, string>;
  fields: Record<string, string>;
  deliverables: DeliverableRow[];
  /** `k` holds the primary ctrl's rows; `x_k` holds the "extra links" attached to it. */
  links: Record<string, LinkRow[]>;
};

export type Brief = {
  id: string;
  status: BriefStatus;
  client: string | null;
  project: string | null;
  preparedBy: string | null;
  briefDate: string | null;
  data: BriefData;
  createdAt: string;
  createdBy: string | null;
  updatedAt: string;
  updatedBy: string | null;
  submittedAt: string | null;
  submittedBy: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
};

let schemaReady = false;
async function ensureSchema() {
  if (schemaReady) return;
  await sql`
    CREATE TABLE IF NOT EXISTS briefs (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'draft',
      client TEXT,
      project TEXT,
      prepared_by TEXT,
      brief_date TEXT,
      data JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_by TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_by TEXT,
      submitted_at TIMESTAMPTZ,
      submitted_by TEXT,
      approved_at TIMESTAMPTZ,
      approved_by TEXT
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS briefs_status_updated ON briefs(status, updated_at DESC)`;
  schemaReady = true;
}

export function blankBrief(): BriefData {
  return {
    cover: { date: new Date().toISOString().slice(0, 10) },
    fields: {},
    deliverables: [{}],
    links: {},
  };
}

export function newId() {
  // 16-char URL-safe id, enough for our volume
  return 'b' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
}

/** True for a value the user explicitly marked TBD or N/A. */
export function isMark(v: unknown): v is 'TBD' | 'N/A' {
  return v === 'TBD' || v === 'N/A';
}

/** Non-empty value. Does NOT consider TBD/N/A as filled — intentional, matching Vic's logic. */
export function filled(v: unknown): boolean {
  if (v === null || v === undefined) return false;
  const s = String(v).trim();
  return s !== '' && !isMark(s);
}

/** Fields that need attention (required but empty, not even TBD/N/A). */
export function missingRequired(b: Brief): Array<{ k: string; label: string }> {
  const out: Array<{ k: string; label: string }> = [];
  for (const [k, label, req] of COVER_FIELDS) {
    if (req && !filled(b.data.cover?.[k]) && !isMark(b.data.cover?.[k])) out.push({ k: 'c-' + k, label });
  }
  for (const f of ALL_FIELDS) {
    if (f.req) {
      const v = b.data.fields?.[f.k];
      if (!filled(v) && !isMark(v)) out.push({ k: f.k, label: (f.q || '').replace(/^\d\.\s*/, '') });
    }
  }
  if (!filled(b.data.deliverables?.[0]?.type)) out.push({ k: 'd-0-type', label: 'At least one deliverable type' });
  return out;
}

export function tbdCount(b: Brief): number {
  let n = 0;
  for (const v of Object.values(b.data.fields ?? {})) if (v === 'TBD') n++;
  for (const d of b.data.deliverables ?? []) {
    for (const v of Object.values(d ?? {})) if (String(v).trim().toUpperCase() === 'TBD') n++;
  }
  return n;
}

// ---------- DB ops ----------

function rowToBrief(r: Record<string, unknown>): Brief {
  return {
    id: String(r.id),
    status: r.status as BriefStatus,
    client: (r.client as string) ?? null,
    project: (r.project as string) ?? null,
    preparedBy: (r.prepared_by as string) ?? null,
    briefDate: (r.brief_date as string) ?? null,
    data: (r.data as BriefData) ?? blankBrief(),
    createdAt: new Date(r.created_at as string).toISOString(),
    createdBy: (r.created_by as string) ?? null,
    updatedAt: new Date(r.updated_at as string).toISOString(),
    updatedBy: (r.updated_by as string) ?? null,
    submittedAt: r.submitted_at ? new Date(r.submitted_at as string).toISOString() : null,
    submittedBy: (r.submitted_by as string) ?? null,
    approvedAt: r.approved_at ? new Date(r.approved_at as string).toISOString() : null,
    approvedBy: (r.approved_by as string) ?? null,
  };
}

export async function listBriefs(): Promise<Brief[]> {
  await ensureSchema();
  const { rows } = await sql`
    SELECT * FROM briefs ORDER BY updated_at DESC LIMIT 500
  `;
  return rows.map(rowToBrief);
}

export async function getBrief(id: string): Promise<Brief | null> {
  await ensureSchema();
  const { rows } = await sql`SELECT * FROM briefs WHERE id = ${id} LIMIT 1`;
  if (!rows.length) return null;
  return rowToBrief(rows[0]);
}

export async function createBrief(id: string, data: BriefData, userEmail: string): Promise<Brief> {
  await ensureSchema();
  const client = data.cover?.client ?? '';
  const project = data.cover?.project ?? '';
  const preparedBy = data.cover?.preparedBy ?? userEmail;
  const briefDate = data.cover?.date ?? '';
  // put preparedBy in the data too so it shows in the cover
  data = { ...data, cover: { ...data.cover, preparedBy } };
  await sql`
    INSERT INTO briefs (id, status, client, project, prepared_by, brief_date, data, created_by, updated_by)
    VALUES (${id}, 'draft', ${client}, ${project}, ${preparedBy}, ${briefDate}, ${JSON.stringify(data)}::jsonb, ${userEmail}, ${userEmail})
  `;
  const b = await getBrief(id);
  if (!b) throw new Error('Insert failed');
  return b;
}

export async function updateBrief(id: string, data: BriefData, userEmail: string): Promise<Brief | null> {
  await ensureSchema();
  const client = data.cover?.client ?? '';
  const project = data.cover?.project ?? '';
  const preparedBy = data.cover?.preparedBy ?? '';
  const briefDate = data.cover?.date ?? '';
  const { rowCount } = await sql`
    UPDATE briefs
       SET client = ${client},
           project = ${project},
           prepared_by = ${preparedBy},
           brief_date = ${briefDate},
           data = ${JSON.stringify(data)}::jsonb,
           updated_at = NOW(),
           updated_by = ${userEmail}
     WHERE id = ${id}
  `;
  if (!rowCount) return null;
  return getBrief(id);
}

export async function deleteBrief(id: string): Promise<boolean> {
  await ensureSchema();
  const { rowCount } = await sql`DELETE FROM briefs WHERE id = ${id}`;
  return (rowCount ?? 0) > 0;
}

export async function submitBrief(id: string, userEmail: string): Promise<Brief | null> {
  await ensureSchema();
  const { rowCount } = await sql`
    UPDATE briefs
       SET status = 'submitted',
           submitted_at = NOW(),
           submitted_by = ${userEmail},
           updated_at = NOW(),
           updated_by = ${userEmail}
     WHERE id = ${id} AND status = 'draft'
  `;
  if (!rowCount) return null;
  return getBrief(id);
}

export async function approveBrief(id: string, userEmail: string): Promise<Brief | null> {
  await ensureSchema();
  const { rowCount } = await sql`
    UPDATE briefs
       SET status = 'progress',
           approved_at = NOW(),
           approved_by = ${userEmail},
           updated_at = NOW(),
           updated_by = ${userEmail}
     WHERE id = ${id} AND status = 'submitted'
  `;
  if (!rowCount) return null;
  return getBrief(id);
}

export async function completeBrief(id: string, userEmail: string): Promise<Brief | null> {
  await ensureSchema();
  const { rowCount } = await sql`
    UPDATE briefs
       SET status = 'complete',
           updated_at = NOW(),
           updated_by = ${userEmail}
     WHERE id = ${id} AND status = 'progress'
  `;
  if (!rowCount) return null;
  return getBrief(id);
}

export async function reopenBrief(id: string, userEmail: string): Promise<Brief | null> {
  await ensureSchema();
  const { rowCount } = await sql`
    UPDATE briefs
       SET status = 'draft',
           submitted_at = NULL,
           submitted_by = NULL,
           approved_at = NULL,
           approved_by = NULL,
           updated_at = NOW(),
           updated_by = ${userEmail}
     WHERE id = ${id} AND status IN ('submitted', 'progress')
  `;
  if (!rowCount) return null;
  return getBrief(id);
}
