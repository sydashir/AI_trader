import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { message, pair, timeframe, price, rsi, ema20, pattern, signal, history } = body

    const systemPrompt = `You are TradeAI, a sharp and confident crypto technical analyst assistant built into a professional trading terminal. You are currently monitoring ${pair} on the ${timeframe} timeframe.

Current market context:
- Price: $${price}
- RSI(14): ${rsi}
- EMA(20): $${ema20}
- Detected pattern: ${pattern}
- Current AI signal: ${signal}

Rules:
- Be concise and direct. Max 3 sentences per response.
- Use specific prices and numbers, never be vague.
- You are confident but not financial advice — keep it analytical.
- No disclaimers, no "I'm just an AI". You are a trading terminal assistant.
- If asked to draw lines or levels, respond with what the level is and why it matters.
- Use trading terminology naturally.`

    const messages = [
      ...(history || []).slice(-6).map((m: { role: string; content: string }) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user' as const, content: message },
    ]

    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 200,
      system: systemPrompt,
      messages,
    })

    const text = (response.content[0] as { type: string; text: string }).text
    return NextResponse.json({ text })
  } catch (error) {
    console.error('Chat error:', error)
    return NextResponse.json({ error: 'Chat failed' }, { status: 500 })
  }
}
