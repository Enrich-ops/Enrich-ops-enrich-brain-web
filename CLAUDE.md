# enrich-brain-web — notes for Claude sessions working on this repo

This is a Next.js 15 (App Router) app that serves Enrich's company brain (`Enrich-ops/enrich_brain`) as a web interface for the team. Microsoft Entra sign-in, Claude-powered chat, edits via GitHub PR.

## Ground rules

- **Never commit secrets.** Everything sensitive lives in Vercel env vars. The `.env.example` is the only credentials-shaped file that belongs in git. If you find a real token in source, treat it as leaked and tell Ryan.
- **Don't write to the brain repo directly from code.** Always go through the PR flow in `lib/github.ts`'s `openEditPR` — Ryan is the merge gate.
- **The brand voice applies here too.** UI copy follows [[../enrich_brain/wiki/house-style/voice-and-tone]]: clear, human, smart. Short labels. No marketing jargon.
- **Brand colors are tokens in `tailwind.config.ts`.** Use them (`bg-strategy`, `text-momentum`, etc.) instead of hex codes in components.

## Stack specifics

- **Next.js 15 App Router.** React 19. Server components by default; client components only where they need to be.
- **Auth.js v5 beta.** Config in `lib/auth.ts`. Entra ID provider, tenant-restricted via `AUTH_MICROSOFT_ENTRA_ID_ISSUER`. Session via JWT (no DB).
- **Octokit (`@octokit/rest`)** for GitHub. Rate-limited; cache responses in memory where cheap.
- **Anthropic SDK.** Default model from `ANTHROPIC_MODEL` env; chat streams responses.
- **react-markdown + remark-gfm** for rendering. Custom link component resolves `[[page-name]]` to internal routes.
- **Teamwork Projects API v3** (`lib/teamwork.ts`) for live tasks and projects. Basic auth (API key as username, `x` as password). 10-min in-memory cache. Feeds the `/tasks` page and the chat system prompt.
- **Digital-ads dashboard read-only API** (`lib/digital-ads.ts`) — the Lovable `client-whisperer` dashboard exposes a dedicated server-to-server endpoint at `{ADS_SUPABASE_URL}/functions/v1/brain-web-digital-ads`. Brain-web authenticates with `Authorization: Bearer {BRAIN_WEB_API_KEY}` (a revocable key created in the dashboard's Settings → API Keys). Returns active clients, per-platform gross+net MTD spend, and a per-client `errors` list for ad accounts that couldn't be read. 10-min in-memory cache. Feeds the `/digital-ads` page and the chat system prompt.<br><br>**Why not MCP:** the dashboard's MCP server (`/functions/v1/mcp`) requires OAuth 2.1 tokens with a `client_id` claim (DCR flow). Plain Supabase user JWTs don't carry that claim, so the dedicated read-only endpoint is the sanctioned path for server-to-server callers. Don't try to swap back to MCP without doing the full DCR dance.
- **Creative briefs** (`lib/briefs.ts` + `lib/brief-schema.ts`) — the handoff form from Account to Creative, ported from Vic Marrele's standalone Claude artifact so it lives behind Enrich's Entra sign-in. Vercel Postgres backs it (table `briefs`, created on first access). Field schema in `brief-schema.ts` is a faithful copy of the artifact — keep keys, labels, help text, and required flags in sync if Vic updates his version. Status machine: `draft` → `submitted` → `progress` (Creative approves) → `complete`. Any status can `reopen` back to draft. API routes under `app/api/briefs/`. UI under `app/(app)/briefs/`. Feeds the chat system prompt (summary of open briefs). Pending: SharePoint + Teamwork auto-push on approval — see `wiki/ai-operating-system-roadmap.md` in the brain repo for the spec.

## File map

```
app/
  (app)/                 # protected routes (middleware enforces auth)
    layout.tsx           # shell: nav + content pane
    page.tsx             # wiki home (shows INDEX.md)
    wiki/[...slug]/      # markdown viewer
    edit/[...slug]/      # edit form for wiki pages (opens brain PR)
    chat/                # chat UI
    tasks/               # live Teamwork tasks
    digital-ads/         # live ad spend + pacing
    briefs/              # creative briefs — list/new/[id]/edit
  api/
    auth/[...nextauth]/  # Auth.js handler
    chat/                # streaming chat endpoint
    brain/edit/          # POST: creates branch + PR against enrich_brain
    briefs/              # GET list, POST new, [id] CRUD, [id]/submit|approve|complete|reopen
  signin/                # public sign-in page
  layout.tsx             # root layout, fonts, session provider
components/              # client components (Nav, Chat, EditForm, MarkdownView, BriefEditor, BriefActions, BriefsFilter)
lib/
  auth.ts                # Auth.js config
  github.ts              # Octokit wrapper
  claude.ts              # Anthropic wrapper (system prompt stitches brain + Teamwork + ads + briefs)
  wiki.ts                # tree shaping, link resolution
  teamwork.ts            # Teamwork Projects API wrapper
  digital-ads.ts         # client-whisperer brain-web-digital-ads endpoint wrapper
  briefs.ts              # Vercel Postgres persistence + status machine
  brief-schema.ts        # creative brief field schema (faithful port of Vic's artifact)
middleware.ts            # redirect unauthenticated to /signin
```

## Workflows

### Add a new page type to the viewer
Pages are just markdown files in the brain repo. No app changes needed; they appear in the nav and viewer automatically.

### Change how chat answers
Edit the system prompt in `lib/claude.ts` → `buildSystemPrompt`.

### Change the sign-in restriction
Edit `AUTH_MICROSOFT_ENTRA_ID_ISSUER` in Vercel. Use a specific tenant URL to limit to that tenant's users.

### Add a new API route
`app/api/<name>/route.ts`. Always check session: `const session = await auth(); if (!session) return new Response('Unauthorized', { status: 401 });`.

### Add a new live-data source
Follow the Teamwork pattern (`lib/teamwork.ts` + `app/(app)/tasks/page.tsx`):
1. Make a lib wrapper with a core `fetch` helper, per-URL 10-min cache, and a `summaryForBrain()` that returns compact plain text.
2. Expose typed read functions for the pages that need them.
3. Catch errors in `summaryForBrain()` — the chat prompt must still render if the source is down.
4. Add a nav entry + page under `app/(app)/`.
5. Wire the `summaryForBrain()` into `lib/claude.ts`'s `buildSystemPrompt` (parallel with the brain fetch).

## Setup gotchas (learned the hard way)

### Vercel preview + production URLs each need their own Entra redirect URI
Entra matches the callback URL **exactly** — `AADSTS50011` is the error. Vercel
gives the app three domains:

- `enrich-ops-enrich-brain-web.vercel.app` (production alias — the one you'd type)
- `enrich-ops-enrich-brain-web-git-main-enrich3.vercel.app` (git-branch preview)
- `enrich-ops-enrich-brain-<hash>-enrich3.vercel.app` (per-deployment)

Register the **callback path** (`/api/auth/callback/microsoft-entra-id`) on each
domain you'll sign in from. Bare `https://<domain>/` entries are useless — Entra
only accepts the exact URL including the callback path.

Entra admin → App registrations → Enrich Brain Web → Authentication →
Add platform → Web → paste the full URL.

### `AUTH_TRUST_HOST=true` is mandatory on Vercel
Without it, Auth.js v5 throws `UnknownAction: Unsupported action` on the callback
step. Already set in Vercel; keep it set.

### GitHub fine-grained PAT gotchas
A 404 from `/repos/Enrich-ops/enrich_brain/...` means the PAT exists but can't
see the repo. Three causes, most to least common:

1. **Resource owner is wrong.** When creating the PAT, the "Resource owner"
   dropdown offers your personal account *and* every org you belong to. If you
   pick personal, the PAT can't touch org repos even if you ticked them. Must
   be set to `Enrich-ops`.
2. **Org disallows fine-grained PATs.** Org Settings → Third-party access →
   Personal access tokens → "Allow access via fine-grained personal access
   tokens". Ryan is an org admin and can toggle this.
3. **Token pending org approval.** Same settings page has a Pending requests
   list — approve there.

### Route handler syntax for Auth.js v5
`app/api/auth/[...nextauth]/route.ts` must be:

```ts
import { handlers } from '@/lib/auth';
export const { GET, POST } = handlers;
```

Do not use the `with { 'resolution-mode': 'import' }` TypeScript syntax — it
transpiles to something Vercel's runtime rejects.

## Related
- Brain repo: `Enrich-ops/enrich_brain`
- Brain operating manual: `enrich_brain/CLAUDE.md`
- Brand voice: `enrich_brain/wiki/house-style/voice-and-tone.md`
