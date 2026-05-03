'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Send } from 'lucide-react'
import type { ChatMessage, AIAnalysisResult } from '@/lib/types'

interface ChatPanelProps {
  pair: string
  timeframe: string
  price: number
  rsi: number
  ema20: number
  pattern: string
  analysisResult: AIAnalysisResult | null
}

const QUICK_PROMPTS = [
  'What pattern is forming?',
  'Key support & resistance?',
  'Is this a good entry?',
  'What does RSI say?',
  'Bullish or bearish?',
]

function TypingIndicator() {
  return (
    <div className="flex gap-1 items-center px-3 py-2">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="w-1.5 h-1.5 rounded-full bg-[var(--text2)]"
          style={{ animation: `typing-bounce 0.8s ${delay}ms infinite` }}
        />
      ))}
    </div>
  )
}

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isAI = msg.role === 'ai'
  return (
    <div className={`flex flex-col gap-1 animate-fade-in ${isAI ? 'items-start' : 'items-end'}`}>
      <div
        className={`max-w-[90%] px-3 py-2 text-[12px] leading-relaxed ${
          isAI
            ? 'bg-[var(--bg3)] border border-[var(--border)] text-[var(--text1)] rounded-[10px_10px_10px_2px]'
            : 'bg-[rgba(0,229,176,0.1)] border border-[rgba(0,229,176,0.2)] text-[var(--text0)] rounded-[10px_10px_2px_10px]'
        }`}
        dangerouslySetInnerHTML={{
          __html: msg.content
            .replace(/\*\*(.*?)\*\*/g, '<strong style="color:var(--text0)">$1</strong>')
            .replace(/\n/g, '<br/>'),
        }}
      />
      <span className="text-[9px] text-[var(--text2)] font-mono px-1">
        {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </span>
    </div>
  )
}

export default function ChatPanel({
  pair, timeframe, price, rsi, ema20, pattern, analysisResult,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '0',
      role: 'ai',
      content: `👋 **TradeAI is live.**\n\nWatching **${pair}** on the **${timeframe}** chart. Hit **AI Analyze** for a full breakdown, or ask me anything about the current price action.`,
      timestamp: new Date(),
    },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const send = useCallback(async (text: string) => {
    if (!text.trim() || loading) return
    setInput('')

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    }
    setMessages(prev => [...prev, userMsg])
    setLoading(true)

    try {
      const history = messages.slice(-6).map(m => ({
        role: m.role === 'ai' ? 'assistant' : 'user',
        content: m.content,
      }))

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          pair,
          timeframe,
          price: price.toFixed(2),
          rsi: rsi.toFixed(1),
          ema20: ema20.toFixed(2),
          pattern,
          signal: analysisResult?.signal || 'NEUTRAL',
          history,
        }),
      })

      const data = await res.json()
      const aiMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'ai',
        content: data.text || 'No response from AI.',
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, aiMsg])
    } catch {
      setMessages(prev => [...prev, {
        id: crypto.randomUUID(),
        role: 'ai',
        content: '⚠️ Connection error. Check your API key in .env.local.',
        timestamp: new Date(),
      }])
    } finally {
      setLoading(false)
    }
  }, [loading, messages, pair, timeframe, price, rsi, ema20, pattern, analysisResult])

  useEffect(() => {
    const handler = (e: CustomEvent<string>) => {
      setMessages(prev => [...prev, {
        id: crypto.randomUUID(),
        role: 'ai',
        content: e.detail,
        timestamp: new Date(),
      }])
    }
    window.addEventListener('tradeai:chat', handler as EventListener)
    return () => window.removeEventListener('tradeai:chat', handler as EventListener)
  }, [])

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--border)] flex-shrink-0">
        <span
          className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]"
          style={{ animation: 'pulse-dot 2s infinite', boxShadow: '0 0 6px var(--accent)' }}
        />
        <span className="text-[10px] font-bold tracking-[1.5px] uppercase text-[var(--text1)]">
          AI Assistant
        </span>
        <span className="ml-auto text-[9px] font-mono text-[var(--text2)]">
          {pair} · {timeframe}
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto sidebar-scroll px-3 py-3 flex flex-col gap-2.5 min-h-0">
        {messages.map(msg => <MessageBubble key={msg.id} msg={msg} />)}
        {loading && (
          <div className="bg-[var(--bg3)] border border-[var(--border)] rounded-[10px_10px_10px_2px] w-fit animate-fade-in">
            <TypingIndicator />
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="px-3 pb-3 pt-2 border-t border-[var(--border)] flex-shrink-0">
        <div className="flex gap-1.5 mb-2 flex-wrap">
          {QUICK_PROMPTS.map(p => (
            <button
              key={p}
              onClick={() => send(p)}
              className="px-2 py-1 rounded text-[10px] border border-[var(--border2)] text-[var(--text2)] hover:border-[var(--accent2)] hover:text-[var(--accent2)] transition-colors bg-transparent cursor-pointer"
              style={{ fontFamily: 'var(--font)' }}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex gap-2 items-center">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && send(input)}
            placeholder="Ask about this chart..."
            className="flex-1 bg-[var(--bg3)] border border-[var(--border2)] rounded-lg px-3 py-2 text-[12px] text-[var(--text0)] placeholder:text-[var(--text2)] outline-none focus:border-[rgba(0,229,176,0.4)] transition-colors"
            style={{ fontFamily: 'var(--font)', height: 36 }}
          />
          <button
            onClick={() => send(input)}
            disabled={loading || !input.trim()}
            className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 transition-all disabled:opacity-40 cursor-pointer"
            style={{ background: 'var(--accent)', boxShadow: loading ? 'none' : '0 0 12px rgba(0,229,176,0.35)' }}
          >
            <Send size={13} color="#060910" strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </div>
  )
}
