import Anthropic from '@anthropic-ai/sdk';
import { listTree, readFile } from './github';
import { teamworkSummaryForBrain } from './teamwork';
import { digitalAdsSummaryForBrain } from './digital-ads';
import { listBriefs, missingRequired } from './briefs';
import { STATUS_LABEL } from './brief-schema';

async function briefsSummaryForBrain(): Promise<string> {
  try {
    const all = await listBriefs();
    const open = all.filter((b) => b.status !== 'complete').slice(0, 30);
    if (open.length === 0) return 'LIVE CREATIVE BRIEFS SNAPSHOT: no open briefs.';
    const lines = open
      .map((b) => {
        const missing = missingRequired(b).length;
        const files = b.data.fields?.dFiles as string | undefined;
        return `- ${b.id} · ${STATUS_LABEL[b.status]} · ${b.data.cover.client || 'no client'} · ${b.data.cover.project || 'untitled'} · prepared by ${b.preparedBy || 'unknown'}${files ? ` · files due ${files}` : ''}${missing > 0 ? ` · ${missing} required field${missing === 1 ? '' : 's'} missing` : ''}`;
      })
      .join('\n');
    return `LIVE CREATIVE BRIEFS SNAPSHOT (${open.length} open, cached per request):\n${lines}\n\nOpen /briefs for the full form. A brief goes draft → submitted → in progress → complete. Creative approves the submit step before work starts.`;
  } catch (e: any) {
    return `LIVE CREATIVE BRIEFS SNAPSHOT: unavailable (${e?.message ?? 'unknown error'})`;
  }
}

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-4-7';

export function claude() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
}

/** Build the system prompt: Enrich context + the whole brain inlined + live Teamwork + live digital-ads snapshot. */
export async function buildSystemPrompt(): Promise<string> {
  const entries = await listTree();
  const mdFiles = entries.filter((e) => e.type === 'blob' && e.path.endsWith('.md'));

  // Fetch all markdown in parallel (brain is small enough). Teamwork + digital ads + briefs run alongside.
  const [files, teamwork, digitalAds, briefs] = await Promise.all([
    Promise.all(
      mdFiles.map(async (f) => {
        const r = await readFile(f.path);
        return r ? { path: f.path, content: r.content } : null;
      }),
    ),
    teamworkSummaryForBrain(),
    digitalAdsSummaryForBrain(),
    briefsSummaryForBrain(),
  ]);

  const brain = files
    .filter(Boolean)
    .map((f) => `\n\n===== ${f!.path} =====\n${f!.content}`)
    .join('\n');

  return `You are the assistant for Enrich Marketing Inc., answering from Enrich's company brain (a private wiki), a live Teamwork snapshot, a live snapshot of the digital-ads dashboard, and the live creative briefs queue. You are talking to an Enrich teammate via the brain's web interface.

RULES:
- Answer from the brain and live snapshots below. Cite the brain page you drew from, e.g. "(from wiki/clients/atwal.md)", or say "(from live Teamwork)", "(from live digital-ads dashboard)", or "(from live briefs queue)".
- If no source covers a question, say so plainly. Do not guess.
- Snapshots are cached ~10 min. For precise or very recent numbers, say so and point the teammate at /tasks, /digital-ads, or /briefs.
- Apply Enrich's brand voice (wiki/house-style/voice-and-tone.md): clear, human, smart. Don't overexplain. No marketing jargon.
- For anything requiring approval (wiki/approvals.md), name the approver.
- Never invent client names, teammate names, or numbers that aren't in the sources.

${teamwork}

${digitalAds}

${briefs}

THE BRAIN:
${brain}`;
}

export { MODEL };
