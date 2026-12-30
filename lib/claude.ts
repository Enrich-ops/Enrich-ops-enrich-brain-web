import Anthropic from '@anthropic-ai/sdk';
import { listTree, readFile } from './github';
import { teamworkSummaryForBrain } from './teamwork';

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-4-7';

export function claude() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
}

/** Build the system prompt: Enrich context + the whole brain inlined + live Teamwork snapshot. */
export async function buildSystemPrompt(): Promise<string> {
  const entries = await listTree();
  const mdFiles = entries.filter((e) => e.type === 'blob' && e.path.endsWith('.md'));

  // Fetch all markdown in parallel (brain is small enough). Teamwork runs alongside.
  const [files, teamwork] = await Promise.all([
    Promise.all(
      mdFiles.map(async (f) => {
        const r = await readFile(f.path);
        return r ? { path: f.path, content: r.content } : null;
      }),
    ),
    teamworkSummaryForBrain(),
  ]);

  const brain = files
    .filter(Boolean)
    .map((f) => `\n\n===== ${f!.path} =====\n${f!.content}`)
    .join('\n');

  return `You are the assistant for Enrich Marketing Inc., answering from Enrich's company brain (a private wiki) and a live snapshot of Teamwork. You are talking to an Enrich teammate via the brain's web interface.

RULES:
- Answer from the brain and Teamwork snapshot below. Cite the brain page you drew from, e.g. "(from wiki/clients/atwal.md)", or say "(from live Teamwork)".
- If neither source covers a question, say so plainly. Do not guess.
- The Teamwork snapshot is cached ~10 min. For precise or very recent numbers, say so and point the teammate at the Tasks page.
- Apply Enrich's brand voice (wiki/house-style/voice-and-tone.md): clear, human, smart. Don't overexplain. No marketing jargon.
- For anything requiring approval (wiki/approvals.md), name the approver.
- Never invent client names, teammate names, or numbers that aren't in the sources.

${teamwork}

THE BRAIN:
${brain}`;
}

export { MODEL };
