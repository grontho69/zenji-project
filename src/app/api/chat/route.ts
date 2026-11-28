import { NextResponse } from 'next/server';
import { answerLocally, type ChatMessage } from '@/lib/chat/local';
import { answerWithGemini } from '@/lib/chat/gemini';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!rateLimit(`chat:${clientIp(req)}`, 40, 60_000)) {
    return NextResponse.json({ error: 'You are sending messages too fast. Please wait a moment.' }, { status: 429 });
  }

  let body: { messages?: ChatMessage[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }))
    .slice(-14) as ChatMessage[];

  if (!messages.length || messages[messages.length - 1].role !== 'user' || !messages[messages.length - 1].content.trim()) {
    return NextResponse.json({ error: 'Please type a message.' }, { status: 400 });
  }

  try {
    if (process.env.GEMINI_API_KEY) {
      try {
        return NextResponse.json(await answerWithGemini(messages));
      } catch (e) {
        console.warn('[chat] Gemini unavailable, using database engine:', (e as Error).message);
      }
    }
    return NextResponse.json(answerLocally(messages));
  } catch (e) {
    console.error('[chat] failed', e);
    return NextResponse.json({ error: 'The assistant is unavailable right now. Please try again.' }, { status: 500 });
  }
}
