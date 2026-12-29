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

## File map

```
app/
  (app)/                 # protected routes (middleware enforces auth)
    layout.tsx           # shell: nav + content pane
    page.tsx             # wiki home (shows INDEX.md)
    wiki/[...slug]/      # markdown viewer
    edit/[...slug]/      # edit form
    chat/                # chat UI
  api/
    auth/[...nextauth]/  # Auth.js handler
    chat/                # streaming chat endpoint
    brain/edit/          # POST: creates branch + PR
  signin/                # public sign-in page
  layout.tsx             # root layout, fonts, session provider
components/              # client components (Nav, Chat, EditForm, MarkdownView)
lib/
  auth.ts                # Auth.js config
  github.ts              # Octokit wrapper
  claude.ts              # Anthropic wrapper
  wiki.ts                # tree shaping, link resolution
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

## Related
- Brain repo: `Enrich-ops/enrich_brain`
- Brain operating manual: `enrich_brain/CLAUDE.md`
- Brand voice: `enrich_brain/wiki/house-style/voice-and-tone.md`
