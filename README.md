# enrich-brain-web

Web interface for Enrich Marketing Inc.'s company brain. Lets the team browse the brain, ask questions grounded in it, and propose changes as PRs — without needing Claude Code or GitHub access.

- **Reads from:** `Enrich-ops/enrich_brain`
- **Auth:** Microsoft Entra ID (tenant-restricted to Enrich)
- **AI:** Claude via the Anthropic API
- **Deploy:** Vercel

## Features (v1)

- Sign in with Microsoft (Enrich workspace only).
- Left-nav tree of the brain, markdown viewer with working `[[page-name]]` links.
- Chat tab: ask a question, Claude answers with the whole brain in context.
- Edit button on any page: opens a form, submit creates a branch + PR on the brain repo for Ryan to merge.

## Setup

### 1. Microsoft Entra app registration

1. Entra admin center → **App registrations** → **New registration**
2. Name: `Enrich Brain Web`
3. Supported accounts: **Single tenant** (Enrich only)
4. Redirect URI (Web): `https://<your-vercel-domain>/api/auth/callback/microsoft-entra-id`
5. After creation, grab from **Overview**:
   - Application (client) ID → `AUTH_MICROSOFT_ENTRA_ID_ID`
   - Directory (tenant) ID → used in `AUTH_MICROSOFT_ENTRA_ID_ISSUER` below
6. **Certificates & secrets** → **New client secret** → copy value → `AUTH_MICROSOFT_ENTRA_ID_SECRET`
7. `AUTH_MICROSOFT_ENTRA_ID_ISSUER` = `https://login.microsoftonline.com/<tenant-id>/v2.0`

### 2. GitHub PAT

1. GitHub → Settings → Developer settings → **Fine-grained personal access tokens** → Generate new
2. Repository access: only `Enrich-ops/enrich_brain`
3. Permissions:
   - **Contents:** Read and write
   - **Pull requests:** Read and write
   - **Metadata:** Read-only (required)
4. Copy token → `GITHUB_TOKEN`

### 3. Anthropic API key

Console → API Keys → Create → copy → `ANTHROPIC_API_KEY`.

### 4. Vercel

1. Import this repo in Vercel.
2. Environment variables: paste each value from `.env.example` into the Vercel UI (do **not** commit a `.env` file).
3. Generate `AUTH_SECRET`: `openssl rand -base64 32`.
4. Deploy. Grab the production URL.
5. Go back to Entra app registration → Authentication → add the real Vercel redirect URI.

### 5. Try it

1. Open the Vercel URL, sign in with your Enrich Microsoft account.
2. Browse a page, ask a question in Chat, hit Edit on a page to propose a change.

## Local dev

```bash
cp .env.example .env.local
# fill in values
npm install
npm run dev
```

## Architecture

- **`app/(app)/`** — protected routes behind Entra auth (middleware redirects to `/signin`).
- **`lib/github.ts`** — Octokit wrapper: list tree, read file, write via PR.
- **`lib/wiki.ts`** — tree shaping, `[[link]]` resolution, slug utilities.
- **`lib/claude.ts`** — Anthropic client, system prompt carries the whole brain.
- **`lib/auth.ts`** — Auth.js v5 config with Entra ID provider.
- **`app/api/chat/route.ts`** — streaming chat endpoint.
- **`app/api/brain/edit/route.ts`** — writes a branch + opens a PR.

## Updating

When the brain repo changes, the app picks it up on the next request (short in-memory cache). No deploy needed to see new content.

When this app's code changes, push to `main` and Vercel redeploys.
