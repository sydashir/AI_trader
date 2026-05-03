import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { pair, timeframe, currentPrice, high20, low20, rsi, ema20, ema50, pattern, recentCloses } = body

    const prompt = `You are an elite crypto technical analyst. Analyze this chart and give a sharp, direct technical breakdown.

Chart Data:
- Pair: ${pair}
- Timeframe: ${timeframe}
- Current Price: $${currentPrice}
- 20-period High: $${high20}
- 20-period Low: $${low20}
- RSI(14): ${rsi}
- EMA(20): $${ema20}
- EMA(50): $${ema50}
- Detected Pattern: ${pattern}
- Recent closes (last 5): ${recentCloses.join(', ')}

Respond in this EXACT format, keep each section concise:

TREND: [1 sentence on overall direction and strength]
SUPPORT: $[exact price level]
RESISTANCE: $[exact price level]
PATTERN: [pattern name and what it means in 1 sentence]
RSI_NOTE: [what RSI level means right now in context]
SIGNAL: [BUY / SELL / NEUTRAL]
REASON: [1 sentence justifying the signal]
OUTLOOK: [1 sentence on what to watch for next]`

    const message = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 400,
      messages: [{ role: 'user', content: prompt }],
    })

    const text = (message.content[0] as { type: string; text: string }).text

    // Parse signal
    const signalMatch = text.match(/SIGNAL:\s*(BUY|SELL|NEUTRAL)/i)
    const signal = (signalMatch?.[1]?.toUpperCase() || 'NEUTRAL') as 'BUY' | 'SELL' | 'NEUTRAL'

    // Parse support/resistance
    const supportMatch = text.match(/SUPPORT:\s*\$?([\d,]+\.?\d*)/i)
    const resistMatch = text.match(/RESISTANCE:\s*\$?([\d,]+\.?\d*)/i)
    const support = supportMatch ? parseFloat(supportMatch[1].replace(',', '')) : null
    const resistance = resistMatch ? parseFloat(resistMatch[1].replace(',', '')) : null

    // Parse pattern
    const patternMatch = text.match(/PATTERN:\s*(.+)/i)
    const detectedPattern = patternMatch?.[1]?.trim() || null

    return NextResponse.json({ text, signal, support, resistance, rsi, pattern: detectedPattern })
  } catch (error) {
    console.error('Analyze error:', error)
    return NextResponse.json({ error: 'Analysis failed' }, { status: 500 })
  }
}
