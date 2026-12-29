import { auth } from '@/lib/auth';
import { claude, MODEL, buildSystemPrompt } from '@/lib/claude';
import type Anthropic from '@anthropic-ai/sdk';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await auth();
  if (!session) return new Response('Unauthorized', { status: 401 });

  const body = (await req.json()) as {
    messages: { role: 'user' | 'assistant'; content: string }[];
  };

  const system = await buildSystemPrompt();
  const client = claude();

  const stream = await client.messages.stream({
    model: MODEL,
    max_tokens: 4096,
    system,
    messages: body.messages.map((m) => ({ role: m.role, content: m.content })),
  });

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of stream as unknown as AsyncIterable<Anthropic.MessageStreamEvent>) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        controller.close();
      } catch (e: any) {
        controller.enqueue(encoder.encode(`\n\n[stream error: ${e.message || e}]`));
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
