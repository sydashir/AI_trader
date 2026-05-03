'use client'

import { useEffect, useState, useCallback } from 'react'
import { RefreshCw } from 'lucide-react'
import Badge from '@/components/ui/Badge'
import type { NewsItem } from '@/lib/types'

const MOCK_NEWS: NewsItem[] = [
  { id: '1', headline: 'Bitcoin breaks above key resistance as institutional inflows surge to 2024 highs', sentiment: 'bull', source: 'Bloomberg', time: '2m ago' },
  { id: '2', headline: 'Fed signals potential rate cut in Q3, boosting risk-on assets across the board', sentiment: 'bull', source: 'Reuters', time: '8m ago' },
  { id: '3', headline: 'SEC delays ETF options decision — analysts still expect Q4 approval', sentiment: 'neutral', source: 'TheBlock', time: '15m ago' },
  { id: '4', headline: 'Ethereum L2 transaction volume hits all-time high, gas fees drop to yearly low', sentiment: 'bull', source: 'CoinDesk', time: '22m ago' },
  { id: '5', headline: 'Whale alert: 3,800 BTC transferred from Coinbase to cold storage wallets', sentiment: 'bull', source: 'Glassnode', time: '31m ago' },
  { id: '6', headline: 'Bitcoin miner revenue under pressure post-halving as hash rate hits record', sentiment: 'bear', source: 'Hashrate Index', time: '45m ago' },
  { id: '7', headline: 'MicroStrategy adds $600M in Bitcoin, total holdings now exceed 230,000 BTC', sentiment: 'bull', source: 'MicroStrategy', time: '1h ago' },
  { id: '8', headline: 'Crypto market cap dips 2.3% on profit-taking ahead of macro data release', sentiment: 'bear', source: 'CoinGecko', time: '1h ago' },
  { id: '9', headline: 'Tether mints $1.2B USDT as demand from Asian markets accelerates', sentiment: 'neutral', source: 'Tether', time: '2h ago' },
  { id: '10', headline: 'Solana DEX volume overtakes Ethereum for third consecutive week', sentiment: 'bull', source: 'DeFiLlama', time: '2h ago' },
]

const sentimentLabel: Record<NewsItem['sentiment'], string> = {
  bull: 'BULLISH',
  bear: 'BEARISH',
  neutral: 'NEUTRAL',
}

interface NewsPanelProps {
  pair?: string
}

export default function NewsPanel({ pair = 'BTC' }: NewsPanelProps) {
  const [news, setNews] = useState<NewsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const loadNews = useCallback(() => {
    setLoading(true)
    setTimeout(() => {
      const shuffled = [...MOCK_NEWS]
        .sort(() => Math.random() - 0.5)
        .slice(0, 5)
      setNews(shuffled)
      setLastUpdated(new Date())
      setLoading(false)
    }, 600)
  }, [])

  useEffect(() => {
    loadNews()
    const interval = setInterval(loadNews, 120_000)
    return () => clearInterval(interval)
  }, [loadNews])

  // Suppress unused warning — pair is reserved for future live news filtering
  void pair

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--border)] flex-shrink-0">
        <span className="text-[10px] font-bold tracking-[1.5px] uppercase text-[var(--text1)]">
          Market News
        </span>
        <span className="ml-auto text-[9px] font-mono text-[var(--text2)]">
          {lastUpdated
            ? lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '—'}
        </span>
        <button
          onClick={loadNews}
          disabled={loading}
          className="w-5 h-5 flex items-center justify-center text-[var(--text2)] hover:text-[var(--text0)] transition-colors cursor-pointer"
        >
          <RefreshCw
            size={11}
            style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }}
          />
        </button>
      </div>

      {/* News list */}
      <div className="flex-1 overflow-y-auto px-2 py-2 flex flex-col gap-1.5 min-h-0">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-12 rounded-lg shimmer-bg"
                style={{ opacity: 1 - i * 0.15 }}
              />
            ))
          : news.map(item => (
              <div
                key={item.id}
                className={`px-3 py-2.5 rounded-lg bg-[var(--bg2)] border border-[var(--border)] hover:border-[var(--border2)] hover:bg-[var(--bg3)] transition-all cursor-pointer animate-fade-in news-${item.sentiment}`}
              >
                <div className="flex items-center gap-1.5 mb-1.5">
                  <Badge variant={item.sentiment}>
                    {sentimentLabel[item.sentiment]}
                  </Badge>
                  <span className="ml-auto text-[9px] font-mono text-[var(--text2)] flex-shrink-0">
                    {item.source}
                  </span>
                  <span className="text-[9px] font-mono text-[var(--text3)] flex-shrink-0">
                    {item.time}
                  </span>
                </div>
                <p className="text-[11px] leading-[1.5] text-[var(--text1)]">
                  {item.headline}
                </p>
              </div>
            ))}
      </div>
    </div>
  )
}
