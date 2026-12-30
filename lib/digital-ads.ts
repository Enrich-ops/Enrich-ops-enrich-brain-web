/**
 * Live data from the Enrich digital-ads dashboard
 * (Lovable app "client-whisperer"; Supabase project mqmjkvklmkblyhjvnzrl).
 *
 * The dashboard exposes a Model Context Protocol (MCP) server as a Supabase
 * Edge Function at `/functions/v1/mcp` (`digital-playbook`). Brain-web signs
 * in as a dedicated read-only service user, then calls the MCP tools over
 * JSON-RPC/HTTP: list_clients, get_client, list_client_budgets, get_gross_spend.
 *
 * All calls are server-side only. Service credentials come from Vercel env.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.ADS_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = process.env.ADS_SUPABASE_PUBLISHABLE_KEY;
const SERVICE_EMAIL = process.env.ADS_SERVICE_USER_EMAIL;
const SERVICE_PASSWORD = process.env.ADS_SERVICE_USER_PASSWORD;

type Session = { accessToken: string; expiresAt: number };
let sessionCache: Session | null = null;
let sessionPromise: Promise<Session> | null = null;

function supabase(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error('ADS_SUPABASE_URL and ADS_SUPABASE_PUBLISHABLE_KEY are required');
  }
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Get a valid Supabase session JWT for the service user. Cached in memory. */
async function getSession(): Promise<Session> {
  const now = Date.now();
  if (sessionCache && sessionCache.expiresAt > now + 60_000) return sessionCache;
  if (sessionPromise) return sessionPromise;

  if (!SERVICE_EMAIL || !SERVICE_PASSWORD) {
    throw new Error('ADS_SERVICE_USER_EMAIL and ADS_SERVICE_USER_PASSWORD are required');
  }

  sessionPromise = (async () => {
    const { data, error } = await supabase().auth.signInWithPassword({
      email: SERVICE_EMAIL!,
      password: SERVICE_PASSWORD!,
    });
    if (error || !data.session) throw new Error(`Supabase sign-in failed: ${error?.message ?? 'no session'}`);
    const session: Session = {
      accessToken: data.session.access_token,
      expiresAt: data.session.expires_at ? data.session.expires_at * 1000 : now + 55 * 60_000,
    };
    sessionCache = session;
    return session;
  })();
  try {
    return await sessionPromise;
  } finally {
    sessionPromise = null;
  }
}

// ---------- MCP client over JSON-RPC/HTTP (streamable transport) ----------

type JsonRpcResponse<T = unknown> = {
  jsonrpc: '2.0';
  id: number | string;
  result?: T;
  error?: { code: number; message: string; data?: unknown };
};

type McpSession = { sessionId: string | null; nextId: number };
let mcpSession: McpSession | null = null;
let mcpInitPromise: Promise<McpSession> | null = null;

function decodeJwtPayload(jwt: string): unknown {
  try {
    const part = jwt.split('.')[1] ?? '';
    const pad = part.length % 4 === 0 ? '' : '='.repeat(4 - (part.length % 4));
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return { decodeError: true };
  }
}

async function mcpPost<T = unknown>(body: unknown, sessionId?: string | null, jwt?: string): Promise<{ response: JsonRpcResponse<T>; sessionId: string | null }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream',
  };
  if (jwt) headers['Authorization'] = `Bearer ${jwt}`;
  if (SUPABASE_PUBLISHABLE_KEY) headers['apikey'] = SUPABASE_PUBLISHABLE_KEY;
  if (sessionId) headers['Mcp-Session-Id'] = sessionId;

  const url = `${SUPABASE_URL}/functions/v1/mcp`;
  const method = (body as { method?: string })?.method ?? '(no method)';
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const nextSessionId = res.headers.get('mcp-session-id') ?? sessionId ?? null;

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const respHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => { respHeaders[k] = v; });
    // DIAG: log everything we can about this failure so we can see why MCP rejected us.
    console.error('[digital-ads/mcp] FAIL', JSON.stringify({
      url,
      jsonRpcMethod: method,
      status: res.status,
      statusText: res.statusText,
      responseHeaders: respHeaders,
      responseBody: text.slice(0, 1000),
      sentHeaders: {
        hasAuthorization: !!headers['Authorization'],
        apikeyPrefix: SUPABASE_PUBLISHABLE_KEY ? SUPABASE_PUBLISHABLE_KEY.slice(0, 20) : null,
        sessionId: sessionId ?? null,
      },
      jwtPayload: jwt ? decodeJwtPayload(jwt) : null,
    }));
    throw new Error(`MCP ${res.status}: ${text.slice(0, 300)}`);
  }

  const ct = res.headers.get('content-type') ?? '';
  let response: JsonRpcResponse<T>;
  if (ct.includes('text/event-stream')) {
    // SSE: read the first data: event with a JSON-RPC response in it.
    const text = await res.text();
    const chunk = text
      .split('\n\n')
      .map((b) => b.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join(''))
      .filter(Boolean)
      .find(Boolean);
    if (!chunk) throw new Error('MCP: empty SSE stream');
    response = JSON.parse(chunk) as JsonRpcResponse<T>;
  } else {
    response = (await res.json()) as JsonRpcResponse<T>;
  }
  return { response, sessionId: nextSessionId };
}

async function ensureMcpSession(): Promise<McpSession> {
  if (mcpSession?.sessionId) return mcpSession;
  if (mcpInitPromise) return mcpInitPromise;

  mcpInitPromise = (async () => {
    const { accessToken } = await getSession();
    const { response, sessionId } = await mcpPost(
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'enrich-brain-web', version: '0.1.0' },
        },
      },
      null,
      accessToken,
    );
    if (response.error) throw new Error(`MCP initialize: ${response.error.message}`);
    // Send initialized notification (fire-and-forget; server is now ready).
    try {
      await mcpPost({ jsonrpc: '2.0', method: 'notifications/initialized' }, sessionId, accessToken);
    } catch { /* non-fatal */ }
    const s: McpSession = { sessionId, nextId: 2 };
    mcpSession = s;
    return s;
  })();
  try {
    return await mcpInitPromise;
  } finally {
    mcpInitPromise = null;
  }
}

/** Call an MCP tool by name and return its structured result. */
async function callTool<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  // Retry once on session drop (edge function recycle).
  for (let attempt = 0; attempt < 2; attempt++) {
    const session = await ensureMcpSession();
    const { accessToken } = await getSession();
    const id = session.nextId++;
    try {
      const { response } = await mcpPost<{ structuredContent?: T; content?: Array<{ type: string; text: string }>; isError?: boolean }>(
        { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } },
        session.sessionId,
        accessToken,
      );
      if (response.error) throw new Error(`MCP ${name}: ${response.error.message}`);
      const result = response.result;
      if (!result) throw new Error(`MCP ${name}: empty result`);
      if (result.isError) {
        const msg = result.content?.[0]?.text ?? 'tool error';
        throw new Error(`MCP ${name}: ${msg}`);
      }
      if (result.structuredContent) return result.structuredContent;
      // Fall back to parsing the text content as JSON.
      const text = result.content?.[0]?.text;
      if (text) return JSON.parse(text) as T;
      throw new Error(`MCP ${name}: no content`);
    } catch (e) {
      if (attempt === 0 && String(e).match(/40[14]|session/i)) {
        mcpSession = null;
        continue;
      }
      throw e;
    }
  }
  throw new Error(`MCP ${name}: retries exhausted`);
}

// ---------- 10-min result cache per (tool, args) ----------
type CacheEntry<T = unknown> = { at: number; data: T };
const resultCache = new Map<string, CacheEntry>();
const RESULT_TTL_MS = 10 * 60 * 1000;

async function cached<T>(key: string, fn: () => Promise<T>, ttl = RESULT_TTL_MS): Promise<T> {
  const hit = resultCache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data as T;
  const data = await fn();
  resultCache.set(key, { at: Date.now(), data });
  return data;
}

// ---------- Typed wrappers for the four MCP tools ----------

export type AdClient = {
  code: string;
  name: string;
  category: string | null;
  status: 'active' | 'paused' | 'onboarding' | 'cancelled';
  team_lead: string | null;
};

export type ClientBudget = {
  client_code: string;
  month: string;
  platform: string;
  budget: number;
  [k: string]: unknown;
};

export type PlatformSpend = {
  platform: string;
  net_spend: number;
  gross_spend: number;
  campaigns?: Array<{ campaign_id: string; campaign_name: string; net_spend: number; gross_spend: number }>;
};

export type ClientSpend = {
  client_code: string;
  client_name: string;
  fee_pct: number;
  fee_mode: string;
  total_net_spend: number;
  total_gross_spend: number;
  platforms: PlatformSpend[];
  errors: Array<{ platform: string; account_id: string; error: string }>;
};

export type GrossSpendResult = { start_date: string; end_date: string; clients: ClientSpend[] };

export function listClients(status?: AdClient['status']): Promise<AdClient[]> {
  return cached(`list_clients:${status ?? 'all'}`, async () => {
    const r = await callTool<{ clients: AdClient[] }>('list_clients', status ? { status } : {});
    return r.clients ?? [];
  });
}

export function getClient(code: string): Promise<unknown> {
  return cached(`get_client:${code}`, () => callTool('get_client', { code }));
}

export function listClientBudgets(code: string, month?: string): Promise<{ budgets: ClientBudget[] }> {
  return cached(`list_client_budgets:${code}:${month ?? 'current'}`, () =>
    callTool<{ budgets: ClientBudget[] }>('list_client_budgets', month ? { code, month } : { code }),
  );
}

export function getGrossSpend(opts: {
  client_codes?: string[];
  start_date?: string;
  end_date?: string;
  include_campaigns?: boolean;
} = {}): Promise<GrossSpendResult> {
  const key = `get_gross_spend:${opts.client_codes?.join(',') ?? 'all'}:${opts.start_date ?? 'mtd'}:${opts.end_date ?? 'today'}:${opts.include_campaigns ? 'c' : 'n'}`;
  return cached(key, () => callTool<GrossSpendResult>('get_gross_spend', opts));
}

// ---------- Chat system-prompt snapshot ----------

export async function digitalAdsSummaryForBrain(): Promise<string> {
  try {
    const [clients, spend] = await Promise.all([listClients('active'), getGrossSpend({})]);
    const byCode = new Map(spend.clients.map((c) => [c.client_code, c]));

    const asOf = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const totalGross = spend.clients.reduce((t, c) => t + (c.total_gross_spend || 0), 0);
    const totalNet = spend.clients.reduce((t, c) => t + (c.total_net_spend || 0), 0);

    const lines = clients
      .map((c) => {
        const s = byCode.get(c.code);
        if (!s || !s.total_gross_spend) return `- ${c.code} (${c.name}): no spend MTD`;
        const platforms = s.platforms
          .filter((p) => p.gross_spend > 0)
          .map((p) => `${p.platform} $${Math.round(p.gross_spend).toLocaleString()}`)
          .join(', ');
        return `- ${c.code} (${c.name}): $${Math.round(s.total_gross_spend).toLocaleString()} gross MTD · ${platforms}`;
      })
      .join('\n');

    return `LIVE DIGITAL ADS SNAPSHOT (MTD, as of ${asOf}, cached 10 min)
Active ad clients: ${clients.length}. Total gross MTD: $${Math.round(totalGross).toLocaleString()} (net $${Math.round(totalNet).toLocaleString()}).
Source: digital dashboard MCP (${SUPABASE_URL}).

PER-CLIENT GROSS SPEND MTD:
${lines || '(no clients)'}`;
  } catch (e: any) {
    return `LIVE DIGITAL ADS SNAPSHOT: unavailable (${e?.message ?? 'unknown error'})`;
  }
}
