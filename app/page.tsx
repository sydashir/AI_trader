'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import dynamic from 'next/dynamic'
import {
  TrendingUp, Minus, GitBranch, Trash2,
  Activity, Layers, ChevronDown, Zap,
} from 'lucide-react'
import type { ChartContainerRef } from '@/components/chart/ChartContainer'
import type {
  Candle, DrawMode, Drawing, AIAnalysisResult,
  PairInfo, Timeframe,
} from '@/lib/types'
import { getLatestRSI, getLatestEMA, detectPattern } from '@/lib/indicators'
import ChatPanel from '@/components/sidebar/ChatPanel'
import NewsPanel from '@/components/sidebar/NewsPanel'
import Badge from '@/components/ui/Badge'

const ChartContainer = dynamic(
  () => import('@/components/chart/ChartContainer'),
  { ssr: false, loading: () => <div className="w-full h-full bg-[var(--bg1)]" /> }
)

// ── Constants ────────────────────────────────────────────────────────────────
const PAIRS: PairInfo[] = [
  { symbol: 'BTCUSDT', label: 'BTC/USDT', baseAsset: 'BTC' },
  { symbol: 'ETHUSDT', label: 'ETH/USDT', baseAsset: 'ETH' },
  { symbol: 'SOLUSDT', label: 'SOL/USDT', baseAsset: 'SOL' },
  { symbol: 'BNBUSDT', label: 'BNB/USDT', baseAsset: 'BNB' },
  { symbol: 'XRPUSDT', label: 'XRP/USDT', baseAsset: 'XRP' },
]

const TIMEFRAMES: { label: string; value: Timeframe; binance: string }[] = [
  { label: '1m',  value: '1m',  binance: '1m'  },
  { label: '5m',  value: '5m',  binance: '5m'  },
  { label: '15m', value: '15m', binance: '15m' },
  { label: '1H',  value: '1h',  binance: '1h'  },
  { label: '4H',  value: '4h',  binance: '4h'  },
  { label: '1D',  value: '1d',  binance: '1d'  },
  { label: '1W',  value: '1w',  binance: '1w'  },
]

const DRAW_TOOLS: { mode: DrawMode; icon: React.ReactNode; label: string }[] = [
  { mode: 'trendline', icon: <TrendingUp size={13} />, label: 'Trend Line' },
  { mode: 'hline',     icon: <Minus size={13} />,      label: 'H. Level'  },
  { mode: 'fibonacci', icon: <GitBranch size={13} />,  label: 'Fibonacci' },
]

// ── Helpers ──────────────────────────────────────────────────────────────────
function fmt(n: number, decimals = 2) {
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}
function fmtVol(v: number) {
  if (v > 1e9) return (v / 1e9).toFixed(2) + 'B'
  if (v > 1e6) return (v / 1e6).toFixed(2) + 'M'
  if (v > 1e3) return (v / 1e3).toFixed(1) + 'K'
  return v.toFixed(0)
}

// ── Component ────────────────────────────────────────────────────────────────
export default function Page() {
  // Market data
  const [candles, setCandles]         = useState<Candle[]>([])
  const [price, setPrice]             = useState(0)
  const [priceChange, setPriceChange] = useState(0)
  const [high24, setHigh24]           = useState(0)
  const [low24, setLow24]             = useState(0)
  const [vol24, setVol24]             = useState(0)

  // Pair / TF
  const [activePair, setActivePair]   = useState<PairInfo>(PAIRS[0])
  const [activeTF, setActiveTF]       = useState(TIMEFRAMES[4]) // 4H default

  // Indicators
  const [showBB, setShowBB]           = useState(false)
  const [showEMA, setShowEMA]         = useState(false)
  const [showVolume]                  = useState(true)
  const [showRSI, setShowRSI]         = useState(false)
  const [showMACD, setShowMACD]       = useState(false)

  // Drawing
  const [drawMode, setDrawMode]       = useState<DrawMode>(null)
  const [drawings, setDrawings]       = useState<Drawing[]>([])

  // AI
  const [analysisResult, setAnalysis] = useState<AIAnalysisResult | null>(null)
  const [analyzing, setAnalyzing]     = useState(false)
  const [showAnalysisCard, setShowCard] = useState(false)

  // Sidebar tab
  const [sideTab, setSideTab]         = useState<'chat' | 'news'>('chat')

  // Pair dropdown
  const [pairOpen, setPairOpen]       = useState(false)

  // Loading state
  const [candlesLoading, setCandlesLoading] = useState(true)

  const chartRef = useRef<ChartContainerRef>(null)

  // ── Derived stats ──────────────────────────────────────────────────────────
  const rsi     = candles.length ? getLatestRSI(candles)     : 50
  const ema20   = candles.length ? getLatestEMA(candles, 20) : 0
  const ema50   = candles.length ? getLatestEMA(candles, 50) : 0
  const pattern = candles.length ? detectPattern(candles)    : '—'

  // ── Load candles ───────────────────────────────────────────────────────────
  const loadCandles = useCallback(async (pair: PairInfo, tf: typeof TIMEFRAMES[0], signal?: AbortSignal) => {
    setCandlesLoading(true)
    try {
      const url = `https://api.binance.com/api/v3/klines?symbol=${pair.symbol}&interval=${tf.binance}&limit=200`
      const res = await fetch(url, { signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const raw: number[][] = await res.json()
      const data: Candle[] = raw.map(k => ({
        time:   Math.floor(k[0] / 1000),
        open:   parseFloat(k[1] as unknown as string),
        high:   parseFloat(k[2] as unknown as string),
        low:    parseFloat(k[3] as unknown as string),
        close:  parseFloat(k[4] as unknown as string),
        volume: parseFloat(k[5] as unknown as string),
      })).sort((a, b) => a.time - b.time)
      setCandles(data)
      setCandlesLoading(false)
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return
      const now = Math.floor(Date.now() / 1000)
      let p = 67000
      const data: Candle[] = []
      for (let i = 200; i >= 0; i--) {
        const t = now - i * 14400
        const chg = (Math.random() - 0.48) * 800
        const o = p
        p = Math.max(50000, Math.min(80000, p + chg))
        const c = p
        data.push({
          time: t, open: o, high: Math.max(o, c) + Math.random() * 300,
          low: Math.min(o, c) - Math.random() * 300, close: c,
          volume: Math.random() * 1000 + 200,
        })
      }
      setCandles(data)
      setCandlesLoading(false)
    }
  }, [])

  // ── Live ticker ────────────────────────────────────────────────────────────
  const loadTicker = useCallback(async (pair: PairInfo) => {
    try {
      const res = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${pair.symbol}`)
      if (!res.ok) return
      const d = await res.json()
      setPrice(parseFloat(d.lastPrice))
      setPriceChange(parseFloat(d.priceChangePercent))
      setHigh24(parseFloat(d.highPrice))
      setLow24(parseFloat(d.lowPrice))
      setVol24(parseFloat(d.volume))
    } catch { /* ignore */ }
  }, [])

  // Initial load + polling
  useEffect(() => {
    const controller = new AbortController()
    loadCandles(activePair, activeTF, controller.signal)
    loadTicker(activePair)
    const interval = setInterval(() => loadTicker(activePair), 4000)
    return () => { controller.abort(); clearInterval(interval) }
  }, [activePair, activeTF, loadCandles, loadTicker])

  // ── Pair / TF switch ───────────────────────────────────────────────────────
  const switchPair = (pair: PairInfo) => {
    setActivePair(pair)
    setPairOpen(false)
    setAnalysis(null)
    setShowCard(false)
    setDrawings([])
    chartRef.current?.clearDrawings()
  }

  const switchTF = (tf: typeof TIMEFRAMES[0]) => {
    setActiveTF(tf)
    setAnalysis(null)
    setShowCard(false)
  }

  // ── Draw mode ──────────────────────────────────────────────────────────────
  const toggleDraw = (mode: DrawMode) => {
    setDrawMode(prev => prev === mode ? null : mode)
  }

  const handleDrawComplete = (drawing: Drawing) => {
    setDrawings(prev => [...prev, drawing])
    setDrawMode(null)
  }

  const handleDrawPoint = (msg: string) => {
    window.dispatchEvent(new CustomEvent('tradeai:chat', { detail: msg }))
  }

  const clearAll = () => {
    chartRef.current?.clearDrawings()
    setDrawings([])
    setAnalysis(null)
    setShowCard(false)
    setDrawMode(null)
    window.dispatchEvent(new CustomEvent('tradeai:chat', { detail: '🗑️ Chart cleared.' }))
  }

  // ── AI Analyze ─────────────────────────────────────────────────────────────
  const runAnalysis = useCallback(async () => {
    if (analyzing || !candles.length) return
    setAnalyzing(true)
    setShowCard(true)
    setAnalysis(null)

    const last20 = candles.slice(-20)
    const closes = last20.map(c => c.close)
    const high20 = Math.max(...last20.map(c => c.high)).toFixed(2)
    const low20  = Math.min(...last20.map(c => c.low)).toFixed(2)
    const recentCloses = closes.slice(-5).map(c => '$' + c.toFixed(0))

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pair:         activePair.label,
          timeframe:    activeTF.label,
          currentPrice: price.toFixed(2),
          high20,
          low20,
          rsi:          rsi.toFixed(1),
          ema20:        ema20.toFixed(2),
          ema50:        ema50.toFixed(2),
          pattern,
          recentCloses,
        }),
      })
      const data: AIAnalysisResult = await res.json()
      setAnalysis(data)

      const signal = data.signal
      const emoji  = signal === 'BUY' ? '🟢' : signal === 'SELL' ? '🔴' : '🟡'
      window.dispatchEvent(new CustomEvent('tradeai:chat', {
        detail: `${emoji} **AI Analysis complete — ${signal}**\nSupport: $${data.support?.toFixed(0) ?? '—'} · Resistance: $${data.resistance?.toFixed(0) ?? '—'}\nPattern: ${data.pattern ?? pattern}`,
      }))
    } catch {
      window.dispatchEvent(new CustomEvent('tradeai:chat', { detail: '⚠️ AI analysis failed. Check server logs.' }))
      setShowCard(false)
    } finally {
      setAnalyzing(false)
    }
  }, [analyzing, candles, activePair, activeTF, price, rsi, ema20, ema50, pattern])

  const bullish = priceChange >= 0

  return (
    <div
      className="flex flex-col h-screen w-screen overflow-hidden"
      style={{ background: 'var(--bg0)', fontFamily: 'var(--font)' }}
    >
      {/* ── HEADER ── */}
      <header
        className="flex items-center gap-3 px-4 flex-shrink-0 border-b border-[var(--border)] z-20"
        style={{ height: 52, background: 'rgba(6,9,16,0.97)', backdropFilter: 'blur(20px)' }}
      >
        {/* Logo */}
        <div className="flex items-center gap-2 mr-3 flex-shrink-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--accent)', boxShadow: '0 0 16px rgba(0,229,176,0.5)' }}
          >
            <Activity size={14} color="#060910" strokeWidth={2.5} />
          </div>
          <span className="text-[15px] font-extrabold tracking-tight">
            Trade<span style={{ color: 'var(--accent)' }}>AI</span>
          </span>
        </div>

        {/* Pair dropdown */}
        <div className="relative flex-shrink-0">
          <button
            onClick={() => setPairOpen(p => !p)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border2)] text-[12px] font-bold hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            style={{ background: 'var(--bg3)', color: 'var(--text0)', fontFamily: 'var(--font)' }}
          >
            {activePair.label}
            <ChevronDown size={11} style={{ opacity: 0.6 }} />
          </button>
          {pairOpen && (
            <div
              className="absolute top-full left-0 mt-1 rounded-xl border border-[var(--border2)] overflow-hidden z-50 animate-slide-down"
              style={{ background: 'var(--bg3)', minWidth: 140, boxShadow: '0 16px 48px rgba(0,0,0,0.6)' }}
            >
              {PAIRS.map(p => (
                <button
                  key={p.symbol}
                  onClick={() => switchPair(p)}
                  className="w-full text-left px-4 py-2.5 text-[12px] font-bold hover:bg-[var(--bg4)] transition-colors cursor-pointer flex items-center justify-between"
                  style={{
                    color: p.symbol === activePair.symbol ? 'var(--accent)' : 'var(--text1)',
                    fontFamily: 'var(--font)',
                  }}
                >
                  {p.label}
                  {p.symbol === activePair.symbol && (
                    <span style={{ color: 'var(--accent)', fontSize: 8 }}>●</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Live price */}
        <div className="flex items-baseline gap-2 flex-shrink-0">
          <span
            key={price}
            className={`text-[20px] font-extrabold tracking-tight ${bullish ? 'flash-bull' : 'flash-bear'}`}
            style={{ fontFamily: 'var(--mono)', color: 'var(--text0)' }}
          >
            {price > 0 ? '$' + fmt(price, price > 100 ? 2 : 4) : '—'}
          </span>
          <span
            className="text-[11px] font-bold px-2 py-0.5 rounded"
            style={{
              fontFamily: 'var(--mono)',
              background: bullish ? 'var(--bull-dim)' : 'var(--bear-dim)',
              color: bullish ? 'var(--bull)' : 'var(--bear)',
            }}
          >
            {priceChange > 0 ? '+' : ''}{priceChange.toFixed(2)}%
          </span>
        </div>

        {/* 24h stats */}
        <div className="hidden md:flex items-center gap-4 ml-2">
          {[
            { label: 'H',   value: high24 > 0 ? '$' + fmt(high24, high24 > 100 ? 0 : 4) : '—', color: 'var(--bull)'  },
            { label: 'L',   value: low24  > 0 ? '$' + fmt(low24,  low24  > 100 ? 0 : 4) : '—', color: 'var(--bear)'  },
            { label: 'VOL', value: vol24  > 0 ? fmtVol(vol24) : '—',                            color: 'var(--text1)' },
          ].map(s => (
            <div key={s.label} className="flex items-center gap-1">
              <span className="text-[9px] font-mono text-[var(--text2)] tracking-widest">{s.label}</span>
              <span className="text-[11px] font-bold font-mono" style={{ color: s.color }}>{s.value}</span>
            </div>
          ))}
        </div>

        <div className="flex-1" />

        {/* Timeframes */}
        <div
          className="flex gap-0.5 p-1 rounded-lg border border-[var(--border)] flex-shrink-0"
          style={{ background: 'var(--bg3)' }}
        >
          {TIMEFRAMES.map(tf => (
            <button
              key={tf.value}
              onClick={() => switchTF(tf)}
              className="px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer"
              style={{
                fontFamily: 'var(--mono)',
                background: activeTF.value === tf.value ? 'var(--bg5)' : 'transparent',
                color: activeTF.value === tf.value ? 'var(--accent)' : 'var(--text2)',
                boxShadow: activeTF.value === tf.value ? '0 0 8px rgba(0,229,176,0.2)' : 'none',
              }}
            >
              {tf.label}
            </button>
          ))}
        </div>

        {/* AI Analyze */}
        <button
          onClick={runAnalysis}
          disabled={analyzing}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-[12px] font-bold flex-shrink-0 transition-all cursor-pointer disabled:opacity-60 ${!analyzing ? 'analyze-ring' : ''}`}
          style={{
            background: 'linear-gradient(135deg, var(--accent), #00aaff)',
            color: '#060910',
            boxShadow: analyzing ? 'none' : '0 0 20px rgba(0,229,176,0.35)',
            fontFamily: 'var(--font)',
          }}
        >
          <Zap size={13} fill="#060910" />
          {analyzing ? 'Analyzing...' : 'AI Analyze'}
        </button>
      </header>

      {/* ── BODY ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* ── CHART COLUMN ── */}
        <div className="flex flex-col flex-1 min-w-0 border-r border-[var(--border)]">

          {/* Toolbar */}
          <div
            className="flex items-center gap-2 px-3 flex-shrink-0 border-b border-[var(--border)]"
            style={{ height: 40, background: 'var(--bg1)' }}
          >
            {/* Indicator toggles */}
            <div className="flex items-center gap-1.5">
              {[
                { key: 'bb',   label: 'BB',        active: showBB,   set: setShowBB,   color: '#a855f7' },
                { key: 'ema',  label: 'EMA 20/50', active: showEMA,  set: setShowEMA,  color: 'var(--accent2)' },
                { key: 'rsi',  label: 'RSI',        active: showRSI,  set: setShowRSI,  color: 'var(--accent3)' },
                { key: 'macd', label: 'MACD',       active: showMACD, set: setShowMACD, color: 'var(--accent2)' },
              ].map(ind => (
                <button
                  key={ind.key}
                  onClick={() => ind.set(v => !v)}
                  className="px-2.5 py-1 rounded-md text-[10px] font-bold border transition-all cursor-pointer"
                  style={{
                    fontFamily: 'var(--mono)',
                    background: ind.active ? `${ind.color}18` : 'transparent',
                    borderColor: ind.active ? ind.color : 'var(--border2)',
                    color: ind.active ? ind.color : 'var(--text2)',
                  }}
                >
                  {ind.label}
                </button>
              ))}
            </div>

            <div className="w-px h-4 bg-[var(--border2)] mx-1" />

            {/* Draw tools */}
            <div className="flex items-center gap-1">
              {DRAW_TOOLS.map(tool => (
                <button
                  key={tool.mode}
                  onClick={() => toggleDraw(tool.mode)}
                  title={tool.label}
                  className="w-7 h-7 rounded-md flex items-center justify-center border transition-all cursor-pointer"
                  style={{
                    background: drawMode === tool.mode ? 'var(--accent-dim)' : 'transparent',
                    borderColor: drawMode === tool.mode ? 'var(--accent)' : 'var(--border2)',
                    color: drawMode === tool.mode ? 'var(--accent)' : 'var(--text2)',
                  }}
                >
                  {tool.icon}
                </button>
              ))}
              <button
                onClick={clearAll}
                title="Clear all drawings"
                className="w-7 h-7 rounded-md flex items-center justify-center border border-[var(--border2)] transition-all cursor-pointer hover:border-[var(--bear)] hover:text-[var(--bear)]"
                style={{ color: 'var(--text2)' }}
              >
                <Trash2 size={12} />
              </button>
            </div>

            {drawings.length > 0 && (
              <span className="text-[9px] font-mono text-[var(--text2)] ml-1">
                {drawings.length} drawing{drawings.length !== 1 ? 's' : ''}
              </span>
            )}

            {drawMode && (
              <span className="text-[10px] font-mono ml-1 animate-fade-in" style={{ color: 'var(--accent)' }}>
                Click chart to place {drawMode === 'trendline' ? 'first point' : drawMode === 'fibonacci' ? 'swing high/low' : 'level'}
              </span>
            )}

            {pattern && pattern !== '—' && (
              <div className="ml-auto flex items-center gap-1.5">
                <span className="text-[9px] font-mono text-[var(--text2)]">PATTERN</span>
                <Badge variant="blue">{pattern}</Badge>
              </div>
            )}
          </div>

          {/* Chart */}
          <div className="flex-1 min-h-0 relative">
            {candlesLoading && candles.length === 0 && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3" style={{ background: 'var(--bg1)' }}>
                <div className="w-8 h-8 rounded-full border-2 border-[var(--bg5)] border-t-[var(--accent)]" style={{ animation: 'spin 0.9s linear infinite' }} />
                <span className="text-[11px] font-mono text-[var(--text2)] tracking-widest">LOADING {activePair.label}...</span>
              </div>
            )}
            <ChartContainer
              ref={chartRef}
              candles={candles}
              drawMode={drawMode}
              onDrawComplete={handleDrawComplete}
              onDrawPoint={handleDrawPoint}
              showBB={showBB}
              showEMA={showEMA}
              showVolume={showVolume}
              showRSI={showRSI}
              showMACD={showMACD}
              analysisResult={analysisResult}
            />

            {/* Analysis card overlay */}
            {showAnalysisCard && (
              <div
                className={`absolute top-3 left-3 z-10 rounded-xl border border-[rgba(0,229,176,0.25)] animate-slide-down ${analysisResult ? 'analysis-card-active' : ''}`}
                style={{
                  maxWidth: 460,
                  background: 'rgba(11,15,24,0.97)',
                  backdropFilter: 'blur(24px)',
                  boxShadow: '0 0 40px rgba(0,229,176,0.08), 0 20px 60px rgba(0,0,0,0.6)',
                }}
              >
                <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--border)]">
                  <span
                    className="text-[9px] font-bold tracking-[1.5px] px-2 py-0.5 rounded"
                    style={{ background: 'var(--accent-dim)', color: 'var(--accent)', border: '1px solid rgba(0,229,176,0.25)' }}
                  >
                    AI ANALYSIS
                  </span>
                  <span className="text-[12px] font-bold ml-1">{activePair.label} · {activeTF.label}</span>
                  {analysisResult && (
                    <Badge
                      variant={analysisResult.signal === 'BUY' ? 'bull' : analysisResult.signal === 'SELL' ? 'bear' : 'neutral'}
                      className="ml-1"
                    >
                      {analysisResult.signal === 'BUY' ? '▲' : analysisResult.signal === 'SELL' ? '▼' : '◆'} {analysisResult.signal}
                    </Badge>
                  )}
                  <button
                    onClick={() => setShowCard(false)}
                    className="ml-auto text-[var(--text2)] hover:text-[var(--text0)] transition-colors cursor-pointer text-base leading-none"
                  >
                    ✕
                  </button>
                </div>

                <div className="px-4 py-3">
                  {analyzing ? (
                    <div className="flex flex-col gap-2">
                      {[100, 85, 70].map((w, i) => (
                        <div key={i} className="h-3 rounded shimmer-bg" style={{ width: `${w}%` }} />
                      ))}
                    </div>
                  ) : analysisResult ? (
                    <>
                      <p
                        className="text-[12px] leading-relaxed text-[var(--text1)] mb-3"
                        dangerouslySetInnerHTML={{
                          __html: analysisResult.text
                            .replace(/\*\*(.*?)\*\*/g, '<strong style="color:var(--text0)">$1</strong>')
                            .replace(/\n/g, '<br/>'),
                        }}
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {analysisResult.support && (
                          <Badge variant="bull">Support ${analysisResult.support.toFixed(0)}</Badge>
                        )}
                        {analysisResult.resistance && (
                          <Badge variant="bear">Resist ${analysisResult.resistance.toFixed(0)}</Badge>
                        )}
                        <Badge variant="default">RSI {Number(analysisResult.rsi).toFixed(1)}</Badge>
                        {analysisResult.pattern && (
                          <Badge variant="blue">{analysisResult.pattern}</Badge>
                        )}
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            )}
          </div>

          {/* Bottom stats bar */}
          <div
            className="flex items-center flex-shrink-0 border-t border-[var(--border)] overflow-x-auto"
            style={{ height: 36, background: 'var(--bg0)' }}
          >
            {/* RSI with OB/OS label */}
            <div className="flex items-center gap-1.5 px-4 border-r border-[var(--border)] flex-shrink-0 h-full">
              <span className="text-[9px] font-mono text-[var(--text2)] tracking-widest">RSI(14)</span>
              <span className="text-[11px] font-bold font-mono" style={{ color: rsi > 70 ? 'var(--bear)' : rsi < 30 ? 'var(--bull)' : 'var(--text1)' }}>{rsi.toFixed(1)}</span>
              <span className="text-[8px] font-mono ml-0.5" style={{ color: rsi > 70 ? 'var(--bear)' : rsi < 30 ? 'var(--bull)' : 'var(--text3)' }}>
                {rsi > 70 ? 'OB' : rsi < 30 ? 'OS' : ''}
              </span>
            </div>
            {[
              { label: 'EMA20',   value: ema20 > 0 ? '$' + fmt(ema20, ema20 > 100 ? 0 : 4) : '—', color: 'var(--accent2)' },
              { label: 'EMA50',   value: ema50 > 0 ? '$' + fmt(ema50, ema50 > 100 ? 0 : 4) : '—', color: 'var(--accent3)' },
              { label: 'SIGNAL',  value: analysisResult?.signal ?? '—', color: analysisResult?.signal === 'BUY' ? 'var(--bull)' : analysisResult?.signal === 'SELL' ? 'var(--bear)' : 'var(--accent3)' },
              { label: 'PATTERN', value: pattern, color: 'var(--text1)' },
              { label: 'OPEN',    value: candles.length ? '$' + fmt(candles[candles.length - 1].open, candles[candles.length - 1].open > 100 ? 0 : 4) : '—', color: 'var(--text1)' },
            ].map(s => (
              <div key={s.label} className="flex items-center gap-1.5 px-4 border-r border-[var(--border)] flex-shrink-0 h-full">
                <span className="text-[9px] font-mono text-[var(--text2)] tracking-widest">{s.label}</span>
                <span className="text-[11px] font-bold font-mono" style={{ color: s.color }}>{s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── SIDEBAR ── */}
        <div
          className="flex flex-col flex-shrink-0 overflow-hidden"
          style={{ width: 320, background: 'var(--bg1)' }}
        >
          {/* Tab bar */}
          <div
            className="flex flex-shrink-0 border-b border-[var(--border)]"
            style={{ height: 40, background: 'var(--bg0)' }}
          >
            {[
              { key: 'chat', label: 'AI Chat',   icon: <Activity size={11} /> },
              { key: 'news', label: 'News Feed', icon: <Layers size={11} />   },
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setSideTab(tab.key as 'chat' | 'news')}
                className="flex-1 flex items-center justify-center gap-1.5 text-[11px] font-bold transition-all cursor-pointer"
                style={{
                  fontFamily: 'var(--font)',
                  color: sideTab === tab.key ? 'var(--accent)' : 'var(--text2)',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: `2px solid ${sideTab === tab.key ? 'var(--accent)' : 'transparent'}`,
                }}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="flex-1 min-h-0 overflow-hidden">
            {sideTab === 'chat' ? (
              <ChatPanel
                pair={activePair.label}
                timeframe={activeTF.label}
                price={price}
                rsi={rsi}
                ema20={ema20}
                pattern={pattern}
                analysisResult={analysisResult}
              />
            ) : (
              <NewsPanel pair={activePair.baseAsset} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
