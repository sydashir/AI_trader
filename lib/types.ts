export interface Candle {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface IndicatorPoint {
  time: number
  value: number
}

export interface BollingerPoint {
  time: number
  upper: number
  middle: number
  lower: number
}

export interface MACDPoint {
  time: number
  macd: number
  signal: number
  histogram: number
}

export type DrawMode = 'trendline' | 'hline' | 'fibonacci' | 'rectangle' | null

export type DrawingType = 'hline' | 'trendline' | 'fibonacci'

export interface Drawing {
  id: string
  type: DrawingType
}

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w'

export type Pair = 'BTCUSDT' | 'ETHUSDT' | 'SOLUSDT' | 'BNBUSDT' | 'XRPUSDT'

export interface PairInfo {
  symbol: Pair
  label: string
  baseAsset: string
}

export interface TickerData {
  price: number
  change: number
  changePercent: number
  high: number
  low: number
  volume: number
  open: number
}

export interface AIAnalysisResult {
  text: string
  signal: 'BUY' | 'SELL' | 'NEUTRAL'
  support: number | null
  resistance: number | null
  rsi: number
  pattern: string | null
}

export interface ChatMessage {
  id: string
  role: 'user' | 'ai'
  content: string
  timestamp: Date
}

export interface NewsItem {
  id: string
  headline: string
  sentiment: 'bull' | 'bear' | 'neutral'
  source: string
  url?: string
  time: string
}
