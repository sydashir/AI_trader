import type { Candle, IndicatorPoint, BollingerPoint, MACDPoint } from './types'

export function calcEMA(candles: Candle[], period: number): IndicatorPoint[] {
  if (candles.length < period) return []
  const k = 2 / (period + 1)
  const result: IndicatorPoint[] = []
  let ema = candles.slice(0, period).reduce((s, c) => s + c.close, 0) / period
  result.push({ time: candles[period - 1].time, value: ema })
  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k)
    result.push({ time: candles[i].time, value: ema })
  }
  return result
}

export function calcRSI(candles: Candle[], period = 14): IndicatorPoint[] {
  if (candles.length < period + 1) return []
  const result: IndicatorPoint[] = []
  let gains = 0, losses = 0
  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close
    if (diff > 0) gains += diff
    else losses -= diff
  }
  let avgGain = gains / period
  let avgLoss = losses / period
  const toRSI = (g: number, l: number) => (g === 0 && l === 0) ? 50 : l === 0 ? 100 : 100 - 100 / (1 + g / l)
  result.push({ time: candles[period].time, value: toRSI(avgGain, avgLoss) })
  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close
    avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period
    avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period
    const rsi = toRSI(avgGain, avgLoss)
    result.push({ time: candles[i].time, value: rsi })
  }
  return result
}

export function calcBollingerBands(candles: Candle[], period = 20, stdDev = 2): BollingerPoint[] {
  if (candles.length < period) return []
  const result: BollingerPoint[] = []
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1)
    const mean = slice.reduce((s, c) => s + c.close, 0) / period
    const variance = slice.reduce((s, c) => s + Math.pow(c.close - mean, 2), 0) / period
    const std = Math.sqrt(variance)
    result.push({
      time: candles[i].time,
      upper: mean + stdDev * std,
      middle: mean,
      lower: mean - stdDev * std,
    })
  }
  return result
}

export function calcMACD(
  candles: Candle[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): MACDPoint[] {
  if (candles.length < slowPeriod + signalPeriod) return []
  const fastEMA = calcEMA(candles, fastPeriod)
  const slowEMA = calcEMA(candles, slowPeriod)
  const offset = slowPeriod - fastPeriod
  const macdLine: IndicatorPoint[] = slowEMA.map((s, i) => ({
    time: s.time,
    value: fastEMA[i + offset]?.value - s.value,
  })).filter(p => p.value !== undefined && !isNaN(p.value))
  if (macdLine.length < signalPeriod) return []
  const k = 2 / (signalPeriod + 1)
  let sig = macdLine.slice(0, signalPeriod).reduce((s, p) => s + p.value, 0) / signalPeriod
  const result: MACDPoint[] = []
  macdLine.slice(signalPeriod).forEach((p, i) => {
    if (i === 0) {
      result.push({ time: p.time, macd: p.value, signal: sig, histogram: p.value - sig })
      return
    }
    sig = p.value * k + sig * (1 - k)
    result.push({ time: p.time, macd: p.value, signal: sig, histogram: p.value - sig })
  })
  return result
}

export function calcSMA(candles: Candle[], period: number): IndicatorPoint[] {
  if (candles.length < period) return []
  const result: IndicatorPoint[] = []
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1)
    const value = slice.reduce((s, c) => s + c.close, 0) / period
    result.push({ time: candles[i].time, value })
  }
  return result
}

export function getLatestRSI(candles: Candle[]): number {
  const rsi = calcRSI(candles, 14)
  return rsi.length ? parseFloat(rsi[rsi.length - 1].value.toFixed(2)) : 50
}

export function getLatestEMA(candles: Candle[], period: number): number {
  const ema = calcEMA(candles, period)
  return ema.length ? parseFloat(ema[ema.length - 1].value.toFixed(2)) : 0
}

export function detectPattern(candles: Candle[]): string {
  if (candles.length < 20) return 'Insufficient data'
  const last = candles.slice(-20)
  const closes = last.map(c => c.close)
  const highs = last.map(c => c.high)
  const lows = last.map(c => c.low)
  const firstHalf = closes.slice(0, 10)
  const secondHalf = closes.slice(10)
  const firstAvg = firstHalf.reduce((a, b) => a + b) / 10
  const secondAvg = secondHalf.reduce((a, b) => a + b) / 10
  const recentHigh = Math.max(...highs.slice(-10))
  const recentLow = Math.min(...lows.slice(-10))
  const priceRange = recentHigh - recentLow
  const currentPrice = closes[closes.length - 1]
  if (secondAvg > firstAvg * 1.02) return 'Ascending Channel'
  if (secondAvg < firstAvg * 0.98) return 'Descending Channel'
  const midPoint = (recentHigh + recentLow) / 2
  if (Math.abs(currentPrice - midPoint) / priceRange < 0.15) return 'Consolidation Zone'
  if (currentPrice > recentHigh * 0.98) return 'Near Resistance Breakout'
  if (currentPrice < recentLow * 1.02) return 'Near Support Breakdown'
  return 'Ranging Market'
}
