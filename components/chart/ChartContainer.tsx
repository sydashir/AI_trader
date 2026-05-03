'use client'

import { useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react'
import type {
  IChartApi,
  ISeriesApi,
  CandlestickData,
  HistogramData,
  LineData,
  SeriesMarkerBar,
  Time,
  SeriesType,
} from 'lightweight-charts'
import type { Candle, DrawMode, Drawing, AIAnalysisResult } from '@/lib/types'
import {
  calcEMA,
  calcRSI,
  calcBollingerBands,
  calcMACD,
} from '@/lib/indicators'

interface ChartContainerProps {
  candles: Candle[]
  drawMode: DrawMode
  onDrawComplete: (drawing: Drawing) => void
  onDrawPoint: (msg: string) => void
  showBB: boolean
  showEMA: boolean
  showVolume: boolean
  showRSI: boolean
  showMACD: boolean
  analysisResult: AIAnalysisResult | null
  onPriceClick?: (price: number) => void
}

export interface ChartContainerRef {
  clearDrawings: () => void
  fitContent: () => void
}

type LC = typeof import('lightweight-charts')

const ChartContainer = forwardRef<ChartContainerRef, ChartContainerProps>(
  (
    {
      candles,
      drawMode,
      onDrawComplete,
      onDrawPoint,
      showBB,
      showEMA,
      showVolume,
      showRSI,
      showMACD,
      analysisResult,
      onPriceClick,
    },
    ref
  ) => {
    const chartDivRef = useRef<HTMLDivElement>(null)
    const rsiDivRef = useRef<HTMLDivElement>(null)
    const macdDivRef = useRef<HTMLDivElement>(null)

    // Cached module reference — populated once during chart init
    const lcRef = useRef<LC | null>(null)

    const chartRef = useRef<IChartApi | null>(null)
    const rsiChartRef = useRef<IChartApi | null>(null)
    const macdChartRef = useRef<IChartApi | null>(null)

    const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
    const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null)
    const bbUpperRef = useRef<ISeriesApi<'Line'> | null>(null)
    const bbMiddleRef = useRef<ISeriesApi<'Line'> | null>(null)
    const bbLowerRef = useRef<ISeriesApi<'Line'> | null>(null)
    const ema20Ref = useRef<ISeriesApi<'Line'> | null>(null)
    const ema50Ref = useRef<ISeriesApi<'Line'> | null>(null)
    const rsiSeriesRef = useRef<ISeriesApi<'Line'> | null>(null)
    const macdLineRef = useRef<ISeriesApi<'Line'> | null>(null)
    const macdSignalRef = useRef<ISeriesApi<'Line'> | null>(null)
    const macdHistRef = useRef<ISeriesApi<'Histogram'> | null>(null)

    const aiLinesRef = useRef<ReturnType<ISeriesApi<'Candlestick'>['createPriceLine']>[]>([])
    const drawnSeriesRef = useRef<ISeriesApi<'Line'>[]>([])
    const drawingStateRef = useRef<{ firstPoint: { price: number; time: number } | null }>({ firstPoint: null })
    const rsiRORef = useRef<ResizeObserver | null>(null)
    const macdRORef = useRef<ResizeObserver | null>(null)
    // Mirror candles in a ref so the async chart init can read the latest value
    const candlesRef = useRef<Candle[]>([])
    useEffect(() => { candlesRef.current = candles }, [candles])

    const drawModeRef = useRef(drawMode)
    useEffect(() => { drawModeRef.current = drawMode }, [drawMode])

    const onDrawCompleteRef = useRef(onDrawComplete)
    useEffect(() => { onDrawCompleteRef.current = onDrawComplete }, [onDrawComplete])

    const onDrawPointRef = useRef(onDrawPoint)
    useEffect(() => { onDrawPointRef.current = onDrawPoint }, [onDrawPoint])

    // ── Expose imperative handle ──────────────────────────────────────────────
    useImperativeHandle(ref, () => ({
      clearDrawings() {
        aiLinesRef.current.forEach(line => {
          try { candleSeriesRef.current?.removePriceLine(line) } catch { /* ignore */ }
        })
        aiLinesRef.current = []

        drawnSeriesRef.current.forEach(s => {
          try { chartRef.current?.removeSeries(s) } catch { /* ignore */ }
        })
        drawnSeriesRef.current = []

        drawingStateRef.current.firstPoint = null

        if (candleSeriesRef.current) {
          try {
            import('lightweight-charts').then(LC => {
              if (candleSeriesRef.current) {
                LC.createSeriesMarkers(candleSeriesRef.current, [])
              }
            })
          } catch { /* ignore */ }
        }
      },
      fitContent() {
        chartRef.current?.timeScale().fitContent()
      },
    }))

    // ── Helper: remove optional series safely ─────────────────────────────────
    const removeSeries = useCallback(
      <T extends SeriesType>(seriesRef: React.MutableRefObject<ISeriesApi<T> | null>) => {
        if (seriesRef.current && chartRef.current) {
          try { chartRef.current.removeSeries(seriesRef.current) } catch { /* ignore */ }
          seriesRef.current = null
        }
      },
      []
    )

    // ── Init main chart ───────────────────────────────────────────────────────
    useEffect(() => {
      if (!chartDivRef.current) return

      const init = async () => {
        const LC = await import('lightweight-charts')
        lcRef.current = LC  // cache for sync callbacks

        const chart = LC.createChart(chartDivRef.current!, {
          width: chartDivRef.current!.clientWidth,
          height: chartDivRef.current!.clientHeight,
          layout: {
            background: { type: LC.ColorType.Solid, color: '#0b0f18' },
            textColor: '#7b8db0',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 11,
          },
          grid: {
            vertLines: { color: 'rgba(255,255,255,0.03)' },
            horzLines: { color: 'rgba(255,255,255,0.03)' },
          },
          crosshair: {
            mode: LC.CrosshairMode.Normal,
            vertLine: { color: 'rgba(0,229,176,0.35)', style: LC.LineStyle.Dashed, labelBackgroundColor: '#141c28' },
            horzLine: { color: 'rgba(0,229,176,0.35)', style: LC.LineStyle.Dashed, labelBackgroundColor: '#141c28' },
          },
          rightPriceScale: { borderColor: 'rgba(255,255,255,0.05)', textColor: '#7b8db0' },
          timeScale: {
            borderColor: 'rgba(255,255,255,0.05)',
            timeVisible: true,
            secondsVisible: false,
            rightOffset: 5,
          },
          handleScroll: true,
          handleScale: true,
        })

        chartRef.current = chart

        const cs = chart.addSeries(LC.CandlestickSeries, {
          upColor: '#00e5b0',
          downColor: '#ff3d5a',
          borderUpColor: '#00e5b0',
          borderDownColor: '#ff3d5a',
          wickUpColor: 'rgba(0,229,176,0.5)',
          wickDownColor: 'rgba(255,61,90,0.5)',
        })
        candleSeriesRef.current = cs

        const vs = chart.addSeries(LC.HistogramSeries, {
          color: 'rgba(0,229,176,0.15)',
          priceFormat: { type: 'volume' },
          priceScaleId: 'vol',
        })
        chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 }, visible: false })
        volumeSeriesRef.current = vs

        // If candles already loaded before chart was ready, populate now
        if (candlesRef.current.length) {
          cs.setData(candlesRef.current.map(c => ({ time: c.time as Time, open: c.open, high: c.high, low: c.low, close: c.close })) as CandlestickData[])
          vs.setData(candlesRef.current.map(c => ({ time: c.time as Time, value: c.volume, color: c.close >= c.open ? 'rgba(0,229,176,0.18)' : 'rgba(255,61,90,0.18)' })) as HistogramData[])
          chart.timeScale().fitContent()
        }

        chart.subscribeClick((param) => {
          if (!drawModeRef.current || !param.point || !param.time) return
          const price = cs.coordinateToPrice(param.point.y)
          if (price === null) return
          handleChartClick(price, param.time as number)
        })

        const ro = new ResizeObserver(() => {
          if (chartDivRef.current) {
            chart.applyOptions({
              width: chartDivRef.current.clientWidth,
              height: chartDivRef.current.clientHeight,
            })
          }
        })
        ro.observe(chartDivRef.current!)

        return () => { ro.disconnect(); chart.remove() }
      }

      const cleanup = init()
      return () => { cleanup.then(fn => fn?.()) }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // ── Drawing click handler ────────────────────────────────────────────────
    const handleChartClick = useCallback((price: number, time: number) => {
      const mode = drawModeRef.current
      const LC = lcRef.current
      if (!mode || !candleSeriesRef.current || !chartRef.current || !LC) return

      if (mode === 'hline') {
        const line = candleSeriesRef.current.createPriceLine({
          price,
          color: 'rgba(255,107,53,0.85)',
          lineWidth: 1,
          lineStyle: 2,
          axisLabelVisible: true,
          title: `S/R $${price.toFixed(0)}`,
        })
        aiLinesRef.current.push(line)
        onDrawCompleteRef.current({ id: crypto.randomUUID(), type: 'hline' })
        onDrawPointRef.current(`📊 Horizontal level drawn at **$${price.toFixed(2)}**. This marks a potential support or resistance zone — watch for price reaction here.`)

      } else if (mode === 'trendline') {
        const state = drawingStateRef.current
        if (!state.firstPoint) {
          state.firstPoint = { price, time }
          onDrawPointRef.current('📍 First point set. Click a second point to complete the trendline.')
        } else {
          const p1 = state.firstPoint
          const sorted = [{ time: p1.time, value: p1.price }, { time, value: price }]
            .sort((a, b) => a.time - b.time)
          const s = chartRef.current.addSeries(LC.LineSeries, {
            color: 'rgba(0,229,176,0.75)',
            lineWidth: 2,
            lineStyle: LC.LineStyle.Solid,
            priceLineVisible: false,
            lastValueVisible: false,
          })
          s.setData(sorted as LineData[])
          drawnSeriesRef.current.push(s as ISeriesApi<'Line'>)
          state.firstPoint = null
          onDrawCompleteRef.current({ id: crypto.randomUUID(), type: 'trendline' })
          onDrawPointRef.current(`📈 Trendline drawn from **$${Math.min(p1.price, price).toFixed(0)}** to **$${Math.max(p1.price, price).toFixed(0)}**. Watch for price to respect or break this line.`)
        }

      } else if (mode === 'fibonacci') {
        const state = drawingStateRef.current
        if (!state.firstPoint) {
          state.firstPoint = { price, time }
          onDrawPointRef.current('📍 First point set. Click the swing end point to draw Fibonacci levels.')
        } else {
          const p1 = state.firstPoint
          const high = Math.max(p1.price, price)
          const low = Math.min(p1.price, price)
          const range = high - low
          const levels = [
            { ratio: 0,     color: 'rgba(0,229,176,0.7)'   },
            { ratio: 0.236, color: 'rgba(0,153,255,0.6)'   },
            { ratio: 0.382, color: 'rgba(168,85,247,0.7)'  },
            { ratio: 0.5,   color: 'rgba(255,107,53,0.9)'  },
            { ratio: 0.618, color: 'rgba(168,85,247,0.7)'  },
            { ratio: 0.786, color: 'rgba(0,153,255,0.6)'   },
            { ratio: 1,     color: 'rgba(0,229,176,0.7)'   },
          ]
          levels.forEach(({ ratio, color }) => {
            const lvl = high - range * ratio
            const line = candleSeriesRef.current!.createPriceLine({
              price: lvl, color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true,
              title: `Fib ${(ratio * 100).toFixed(1)}% — $${lvl.toFixed(0)}`,
            })
            aiLinesRef.current.push(line)
          })
          state.firstPoint = null
          onDrawCompleteRef.current({ id: crypto.randomUUID(), type: 'fibonacci' })
          onDrawPointRef.current(`🌀 Fibonacci retracement drawn from **$${low.toFixed(0)}** to **$${high.toFixed(0)}**. Key zones: 0.382 ($${(high - range * 0.382).toFixed(0)}), 0.5 ($${(high - range * 0.5).toFixed(0)}), 0.618 ($${(high - range * 0.618).toFixed(0)}).`)
        }
      }
    }, [])

    // ── Update candle + volume data ───────────────────────────────────────────
    useEffect(() => {
      if (!candles.length || !candleSeriesRef.current || !volumeSeriesRef.current) return
      candleSeriesRef.current.setData(
        candles.map(c => ({ time: c.time as Time, open: c.open, high: c.high, low: c.low, close: c.close })) as CandlestickData[]
      )
      volumeSeriesRef.current.setData(
        candles.map(c => ({
          time: c.time as Time,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(0,229,176,0.18)' : 'rgba(255,61,90,0.18)',
        })) as HistogramData[]
      )
      chartRef.current?.timeScale().fitContent()
    }, [candles])

    // ── Bollinger Bands ───────────────────────────────────────────────────────
    useEffect(() => {
      if (!chartRef.current || !candles.length) return
      if (!showBB) {
        removeSeries(bbUpperRef); removeSeries(bbMiddleRef); removeSeries(bbLowerRef)
        return
      }
      const LC = lcRef.current
      if (!LC) return
      const bb = calcBollingerBands(candles)
      if (!bbUpperRef.current) {
        bbUpperRef.current  = chartRef.current.addSeries(LC.LineSeries, { color: 'rgba(168,85,247,0.55)', lineWidth: 1, priceLineVisible: false, lastValueVisible: false })
        bbMiddleRef.current = chartRef.current.addSeries(LC.LineSeries, { color: 'rgba(168,85,247,0.3)',  lineWidth: 1, lineStyle: LC.LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false })
        bbLowerRef.current  = chartRef.current.addSeries(LC.LineSeries, { color: 'rgba(168,85,247,0.55)', lineWidth: 1, priceLineVisible: false, lastValueVisible: false })
      }
      bbUpperRef.current!.setData(bb.map(p => ({ time: p.time as Time, value: p.upper  })))
      bbMiddleRef.current!.setData(bb.map(p => ({ time: p.time as Time, value: p.middle })))
      bbLowerRef.current!.setData(bb.map(p => ({ time: p.time as Time, value: p.lower  })))
    }, [showBB, candles, removeSeries])

    // ── EMA 20 / 50 ──────────────────────────────────────────────────────────
    useEffect(() => {
      if (!chartRef.current || !candles.length) return
      if (!showEMA) {
        removeSeries(ema20Ref); removeSeries(ema50Ref)
        return
      }
      const LC = lcRef.current
      if (!LC) return
      if (!ema20Ref.current) {
        ema20Ref.current = chartRef.current.addSeries(LC.LineSeries, { color: 'rgba(0,153,255,0.8)',   lineWidth: 2, priceLineVisible: false, lastValueVisible: true, title: 'EMA20' })
        ema50Ref.current = chartRef.current.addSeries(LC.LineSeries, { color: 'rgba(255,107,53,0.8)',  lineWidth: 2, priceLineVisible: false, lastValueVisible: true, title: 'EMA50' })
      }
      ema20Ref.current!.setData(calcEMA(candles, 20).map(p => ({ time: p.time as Time, value: p.value })))
      ema50Ref.current!.setData(calcEMA(candles, 50).map(p => ({ time: p.time as Time, value: p.value })))
    }, [showEMA, candles, removeSeries])

    // ── RSI sub-chart ─────────────────────────────────────────────────────────
    useEffect(() => {
      if (!rsiDivRef.current) return
      if (!showRSI) {
        rsiRORef.current?.disconnect(); rsiRORef.current = null
        if (rsiChartRef.current) { rsiChartRef.current.remove(); rsiChartRef.current = null; rsiSeriesRef.current = null }
        return
      }
      let cancelled = false
      const init = async () => {
        if (rsiChartRef.current || !rsiDivRef.current) return
        const LC = await import('lightweight-charts')
        if (cancelled || !rsiDivRef.current) return
        const rc = LC.createChart(rsiDivRef.current, {
          width: rsiDivRef.current.clientWidth,
          height: rsiDivRef.current.clientHeight,
          layout: { background: { type: LC.ColorType.Solid, color: '#060910' }, textColor: '#7b8db0', fontFamily: "'JetBrains Mono', monospace", fontSize: 10 },
          grid: { vertLines: { color: 'rgba(255,255,255,0.02)' }, horzLines: { color: 'rgba(255,255,255,0.02)' } },
          rightPriceScale: { borderColor: 'rgba(255,255,255,0.05)', textColor: '#7b8db0', scaleMargins: { top: 0.05, bottom: 0.05 } },
          timeScale: { borderColor: 'rgba(255,255,255,0.05)', visible: false },
          handleScroll: false, handleScale: false,
          crosshair: { mode: LC.CrosshairMode.Hidden },
        })
        rsiChartRef.current = rc
        const rs = rc.addSeries(LC.LineSeries, { color: '#ff6b35', lineWidth: 2, priceLineVisible: false, lastValueVisible: true })
        const ob = rc.addSeries(LC.LineSeries, { color: 'rgba(255,61,90,0.3)', lineWidth: 1, lineStyle: LC.LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false })
        const os = rc.addSeries(LC.LineSeries, { color: 'rgba(0,229,176,0.3)', lineWidth: 1, lineStyle: LC.LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false })
        rsiSeriesRef.current = rs
        const rsiData = calcRSI(candles, 14)
        rs.setData(rsiData.map(p => ({ time: p.time as Time, value: p.value })))
        ob.setData(rsiData.map(p => ({ time: p.time as Time, value: 70 })))
        os.setData(rsiData.map(p => ({ time: p.time as Time, value: 30 })))
        const ro = new ResizeObserver(() => {
          if (rsiDivRef.current) rc.applyOptions({ width: rsiDivRef.current.clientWidth })
        })
        rsiRORef.current = ro
        ro.observe(rsiDivRef.current)
      }
      init()
      return () => { cancelled = true }
    }, [showRSI, candles])

    // ── MACD sub-chart ────────────────────────────────────────────────────────
    useEffect(() => {
      if (!macdDivRef.current) return
      if (!showMACD) {
        macdRORef.current?.disconnect(); macdRORef.current = null
        if (macdChartRef.current) { macdChartRef.current.remove(); macdChartRef.current = null; macdLineRef.current = null; macdSignalRef.current = null; macdHistRef.current = null }
        return
      }
      let cancelled = false
      const init = async () => {
        if (macdChartRef.current || !macdDivRef.current) return
        const LC = await import('lightweight-charts')
        if (cancelled || !macdDivRef.current) return
        const mc = LC.createChart(macdDivRef.current, {
          width: macdDivRef.current.clientWidth,
          height: macdDivRef.current.clientHeight,
          layout: { background: { type: LC.ColorType.Solid, color: '#060910' }, textColor: '#7b8db0', fontFamily: "'JetBrains Mono', monospace", fontSize: 10 },
          grid: { vertLines: { color: 'rgba(255,255,255,0.02)' }, horzLines: { color: 'rgba(255,255,255,0.02)' } },
          rightPriceScale: { borderColor: 'rgba(255,255,255,0.05)', textColor: '#7b8db0' },
          timeScale: { borderColor: 'rgba(255,255,255,0.05)', visible: false },
          handleScroll: false, handleScale: false,
          crosshair: { mode: LC.CrosshairMode.Hidden },
        })
        macdChartRef.current = mc
        macdLineRef.current   = mc.addSeries(LC.LineSeries,      { color: '#0099ff', lineWidth: 2, priceLineVisible: false, lastValueVisible: false })
        macdSignalRef.current = mc.addSeries(LC.LineSeries,      { color: '#ff6b35', lineWidth: 2, priceLineVisible: false, lastValueVisible: false })
        macdHistRef.current   = mc.addSeries(LC.HistogramSeries, { priceLineVisible: false, lastValueVisible: false })
        const macdData = calcMACD(candles)
        macdLineRef.current!.setData(macdData.map(p => ({ time: p.time as Time, value: p.macd })))
        macdSignalRef.current!.setData(macdData.map(p => ({ time: p.time as Time, value: p.signal })))
        macdHistRef.current!.setData(macdData.map(p => ({
          time: p.time as Time, value: p.histogram,
          color: p.histogram >= 0 ? 'rgba(0,229,176,0.5)' : 'rgba(255,61,90,0.5)',
        })))
        const ro = new ResizeObserver(() => {
          if (macdDivRef.current) mc.applyOptions({ width: macdDivRef.current.clientWidth })
        })
        macdRORef.current = ro
        ro.observe(macdDivRef.current)
      }
      init()
      return () => { cancelled = true }
    }, [showMACD, candles])

    // ── AI analysis lines + markers ───────────────────────────────────────────
    useEffect(() => {
      if (!analysisResult || !candleSeriesRef.current || !candles.length) return
      aiLinesRef.current.forEach(line => {
        try { candleSeriesRef.current?.removePriceLine(line) } catch { /* ignore */ }
      })
      aiLinesRef.current = []

      if (analysisResult.support) {
        aiLinesRef.current.push(candleSeriesRef.current.createPriceLine({
          price: analysisResult.support,
          color: 'rgba(0,229,176,0.8)', lineWidth: 1, lineStyle: 1,
          axisLabelVisible: true, title: `AI Support $${analysisResult.support.toFixed(0)}`,
        }))
      }
      if (analysisResult.resistance) {
        aiLinesRef.current.push(candleSeriesRef.current.createPriceLine({
          price: analysisResult.resistance,
          color: 'rgba(255,61,90,0.8)', lineWidth: 1, lineStyle: 1,
          axisLabelVisible: true, title: `AI Resistance $${analysisResult.resistance.toFixed(0)}`,
        }))
      }

      const last = candles[candles.length - 1]
      const markerColor = analysisResult.signal === 'BUY' ? '#00e5b0' : analysisResult.signal === 'SELL' ? '#ff3d5a' : '#ff6b35'
      const marker: SeriesMarkerBar<Time> = {
        time: last.time as Time,
        position: analysisResult.signal === 'BUY' ? 'belowBar' : 'aboveBar',
        color: markerColor,
        shape: analysisResult.signal === 'BUY' ? 'arrowUp' : analysisResult.signal === 'SELL' ? 'arrowDown' : 'circle',
        text: analysisResult.signal,
        size: 1,
      }

      import('lightweight-charts').then(LC => {
        if (candleSeriesRef.current) {
          LC.createSeriesMarkers(candleSeriesRef.current, [marker])
        }
      })
    }, [analysisResult, candles])

    const cursor = drawMode ? 'crosshair' : 'default'

    // Suppress unused prop warnings
    void onPriceClick
    void showVolume

    return (
      <div className="flex flex-col w-full h-full">
        <div ref={chartDivRef} className="flex-1 min-h-0 w-full" style={{ cursor }} />

        {showRSI && (
          <div className="w-full flex-shrink-0 border-t border-white/5 relative" style={{ height: 88 }}>
            <span className="absolute top-1.5 left-2.5 text-[9px] font-bold tracking-widest z-10 pointer-events-none" style={{ color: '#ff6b35', fontFamily: 'var(--mono)' }}>RSI(14)</span>
            <div ref={rsiDivRef} className="w-full h-full" />
          </div>
        )}

        {showMACD && (
          <div className="w-full flex-shrink-0 border-t border-white/5 relative" style={{ height: 88 }}>
            <span className="absolute top-1.5 left-2.5 text-[9px] font-bold tracking-widest z-10 pointer-events-none" style={{ color: '#0099ff', fontFamily: 'var(--mono)' }}>MACD(12,26,9)</span>
            <div ref={macdDivRef} className="w-full h-full" />
          </div>
        )}
      </div>
    )
  }
)

ChartContainer.displayName = 'ChartContainer'
export default ChartContainer
