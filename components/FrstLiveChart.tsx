'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDownRight, ArrowUpRight, Clock } from 'lucide-react';
import { FrstTick } from '@/hooks/useFrstMarket';
import {
  formatKrons,
  formatSignedKrons,
  formatSignedPercent,
  formatTimeLabel,
  KRON_SYMBOL,
  kronUnit,
  TICK_INTERVAL_MS,
} from '@/lib/kron';

interface FrstLiveChartProps {
  ticks: FrstTick[];
  tickCycleKey: number;
  secondsLeft: number;
  currentPrice: number;
  lastDelta: number;
  lastDeltaPct: number;
  lastDirection: 'up' | 'down';
  sessionHigh: number;
  sessionLow: number;
}

type WindowSize = 20 | 45 | 120;

const WINDOW_OPTIONS: { label: string; value: WindowSize }[] = [
  { label: '20 Ticks', value: 20 },
  { label: '45 Ticks', value: 45 },
  { label: 'Session', value: 120 },
];

const UP_COLOR = '#22C55E';
const DOWN_COLOR = '#EF4444';
const SLIDE_DURATION_MS = 1150;

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function computeDomain(list: FrstTick[]): { min: number; max: number } {
  if (list.length === 0) return { min: 100, max: 180 };
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  for (const t of list) {
    if (t.price < minPrice) minPrice = t.price;
    if (t.price > maxPrice) maxPrice = t.price;
  }
  const rawRange = Math.max(maxPrice - minPrice, 2);
  const padRange = rawRange * 0.16;
  return {
    min: Math.max(0, minPrice - padRange),
    max: maxPrice + padRange,
  };
}

interface SlideAnimState {
  progress: number;
  domainMin: number;
  domainMax: number;
  displayPrice: number;
  isRolling: boolean;
}

export function FrstLiveChart({
  ticks,
  tickCycleKey,
  secondsLeft,
  currentPrice,
  lastDelta,
  lastDeltaPct,
  lastDirection,
  sessionHigh,
  sessionLow,
}: FrstLiveChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 820, height: 390 });
  const [windowSize, setWindowSize] = useState<WindowSize>(20);
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const visibleTicks = useMemo(() => {
    if (ticks.length <= windowSize) return ticks;
    return ticks.slice(ticks.length - windowSize);
  }, [ticks, windowSize]);

  // Include 1 extra leading tick when rolling so the leftmost tick glides smoothly off-screen
  const rollingTicks = useMemo(() => {
    if (ticks.length > windowSize) {
      return ticks.slice(ticks.length - (windowSize + 1));
    }
    return ticks;
  }, [ticks, windowSize]);

  const targetDomain = useMemo(
    () => computeDomain(visibleTicks),
    [visibleTicks]
  );

  const latestTickId = ticks[ticks.length - 1]?.id ?? 0;
  const prevTickIdRef = useRef<number>(latestTickId);
  const prevWindowRef = useRef<WindowSize>(windowSize);
  const currentAnimRef = useRef<SlideAnimState>({
    progress: 1,
    domainMin: targetDomain.min,
    domainMax: targetDomain.max,
    displayPrice: currentPrice,
    isRolling: false,
  });

  const [anim, setAnim] = useState<SlideAnimState>(() => ({
    progress: 1,
    domainMin: targetDomain.min,
    domainMax: targetDomain.max,
    displayPrice: currentPrice,
    isRolling: false,
  }));

  useEffect(() => {
    const windowChanged = prevWindowRef.current !== windowSize;
    const tickAdvanced = latestTickId > prevTickIdRef.current;
    prevWindowRef.current = windowSize;
    prevTickIdRef.current = latestTickId;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (windowChanged || !tickAdvanced || prefersReduced) {
      const snap: SlideAnimState = {
        progress: 1,
        domainMin: targetDomain.min,
        domainMax: targetDomain.max,
        displayPrice: currentPrice,
        isRolling: false,
      };
      currentAnimRef.current = snap;
      const immediateTimer = window.setTimeout(() => setAnim(snap), 0);
      return () => window.clearTimeout(immediateTimer);
    }

    const fromMin = currentAnimRef.current.domainMin;
    const fromMax = currentAnimRef.current.domainMax;
    const fromPrice = currentAnimRef.current.displayPrice;
    const toMin = targetDomain.min;
    const toMax = targetDomain.max;
    const toPrice = currentPrice;
    const isRolling = ticks.length > windowSize;

    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / SLIDE_DURATION_MS);
      const eased = easeOutQuart(rawT);

      const nextState: SlideAnimState = {
        progress: eased,
        domainMin: fromMin + (toMin - fromMin) * eased,
        domainMax: fromMax + (toMax - fromMax) * eased,
        displayPrice: fromPrice + (toPrice - fromPrice) * eased,
        isRolling,
      };

      currentAnimRef.current = nextState;
      setAnim(nextState);

      if (rawT < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [latestTickId, windowSize, targetDomain.min, targetDomain.max, currentPrice, ticks.length]);

  const padding = { top: 28, right: 86, bottom: 38, left: 16 };
  const plotWidth = Math.max(120, size.width - padding.left - padding.right);
  const plotHeight = Math.max(160, size.height - padding.top - padding.bottom);

  const chartGeometry = useMemo(() => {
    const domainMin = anim.domainMin;
    const domainMax = anim.domainMax;
    const domainSpan = Math.max(domainMax - domainMin, 1);

    const yForPrice = (price: number) => {
      const ratio = (price - domainMin) / domainSpan;
      return padding.top + plotHeight - ratio * plotHeight;
    };

    const isSlidingRoll =
      anim.isRolling && anim.progress < 1 && rollingTicks.length === windowSize + 1;
    const renderList = isSlidingRoll ? rollingTicks : visibleTicks;
    const slotCount = Math.max(1, visibleTicks.length - 1);
    const stepX = plotWidth / slotCount;

    const points = renderList.map((tick, idx) => {
      let x: number;
      if (isSlidingRoll) {
        // Every tick smoothly glides left by `anim.progress * stepX`
        x = padding.left + (idx - anim.progress) * stepX;
      } else if (renderList.length <= 1) {
        x = padding.left + plotWidth / 2;
      } else if (!anim.isRolling && anim.progress < 1 && renderList.length > 2) {
        // Non-rolling growth (Session view): smoothly compress old spacing to new spacing
        const oldStepX = plotWidth / (renderList.length - 2);
        const oldX =
          idx === renderList.length - 1
            ? padding.left + plotWidth
            : padding.left + idx * oldStepX;
        const newX = padding.left + idx * stepX;
        x = oldX + (newX - oldX) * anim.progress;
      } else {
        x = padding.left + idx * stepX;
      }

      // On the brand-new rightmost point in non-rolling mode, smoothly glide Y from previous price
      const isNewest = idx === renderList.length - 1;
      const effectivePrice =
        isNewest && anim.progress < 1
          ? tick.prevPrice + (tick.price - tick.prevPrice) * anim.progress
          : tick.price;

      return {
        tick,
        idx,
        x,
        y: yForPrice(effectivePrice),
      };
    });

    const baselineY = padding.top + plotHeight;
    const segments = [];
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const isUp = curr.tick.price >= prev.tick.price;
      const dx = curr.x - prev.x;
      const c1x = prev.x + dx * 0.36;
      const c2x = curr.x - dx * 0.36;
      const linePath = `M ${prev.x.toFixed(2)} ${prev.y.toFixed(2)} C ${c1x.toFixed(2)} ${prev.y.toFixed(2)}, ${c2x.toFixed(2)} ${curr.y.toFixed(2)}, ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`;
      const areaPath = `${linePath} L ${curr.x.toFixed(2)} ${baselineY.toFixed(2)} L ${prev.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;

      segments.push({
        key: `${prev.tick.id}-${curr.tick.id}`,
        tickId: curr.tick.id,
        prev,
        curr,
        isUp,
        color: isUp ? UP_COLOR : DOWN_COLOR,
        linePath,
        areaPath,
      });
    }

    const yTicks = Array.from({ length: 5 }, (_, i) => {
      const ratio = i / 4;
      const price = domainMax - ratio * domainSpan;
      const y = padding.top + ratio * plotHeight;
      return { price, y };
    });

    // Bottom X-axis time labels anchored to the visible points
    const xTickIndices: number[] = [];
    const stepCount = Math.min(5, visibleTicks.length);
    if (stepCount > 1) {
      for (let i = 0; i < stepCount; i++) {
        xTickIndices.push(
          Math.round((i / (stepCount - 1)) * (visibleTicks.length - 1))
        );
      }
    } else if (visibleTicks.length === 1) {
      xTickIndices.push(0);
    }

    const xTicks = Array.from(new Set(xTickIndices)).map((vIdx) => {
      const matchedPt = isSlidingRoll ? points[vIdx + 1] : points[vIdx];
      return {
        key: matchedPt?.tick.id ?? vIdx,
        x: matchedPt ? matchedPt.x : padding.left + vIdx * stepX,
        label: formatTimeLabel(visibleTicks[vIdx].timestamp),
      };
    });

    const liveY = yForPrice(anim.displayPrice);

    return {
      points,
      segments,
      yTicks,
      xTicks,
      baselineY,
      liveY,
    };
  }, [
    anim.domainMin,
    anim.domainMax,
    anim.progress,
    anim.isRolling,
    anim.displayPrice,
    rollingTicks,
    visibleTicks,
    windowSize,
    plotWidth,
    plotHeight,
    padding.left,
    padding.top,
  ]);

  const activePoint = useMemo(() => {
    if (hoveredId !== null) {
      const found = chartGeometry.points.find((p) => p.tick.id === hoveredId);
      if (found) return found;
    }
    return chartGeometry.points[chartGeometry.points.length - 1];
  }, [chartGeometry.points, hoveredId]);

  const lastPoint = chartGeometry.points[chartGeometry.points.length - 1];

  const handlePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    let closestId: number | null = null;
    let bestDist = Infinity;
    for (const pt of chartGeometry.points) {
      if (pt.x < padding.left - 4 || pt.x > padding.left + plotWidth + 4) {
        continue;
      }
      const d = Math.abs(pt.x - relX);
      if (d < bestDist) {
        bestDist = d;
        closestId = pt.tick.id;
      }
    }
    setHoveredId(closestId);
  };

  const handlePointerLeave = () => {
    setHoveredId(null);
  };

  const displayTick = activePoint?.tick;
  const displayIsUp = displayTick
    ? displayTick.direction === 'up'
    : lastDirection === 'up';

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="bg-[#10141D] border border-[#1E2534] rounded-xl overflow-hidden flex flex-col flex-1 min-h-0"
    >
      {/* Top Instrument Header */}
      <div className="px-4 py-3 border-b border-[#1E2534] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8D99AE]">
            <span className="font-medium text-[#CBD5E1]">FRST / KRN</span>
            <span aria-hidden="true">·</span>
            <span>Frost Spot</span>
            <span aria-hidden="true">·</span>
            <span>5s live updates</span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <div className="flex items-baseline gap-1.5">
              <span className="text-xs font-medium text-[#8D99AE]">1 FRST =</span>
              <span className="font-mono tabular-nums text-2xl font-semibold tracking-tight text-[#F8FAFC]">
                {formatKrons(anim.displayPrice)}
              </span>
              <span className="text-xs font-medium text-[#8D99AE]">
                {kronUnit(anim.displayPrice)}
              </span>
            </div>

            <div
              className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs font-medium transition-colors duration-700 ${
                lastDirection === 'up' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {lastDirection === 'up' ? (
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{formatSignedKrons(lastDelta)}</span>
              <span>({formatSignedPercent(lastDeltaPct)})</span>
              <span className="font-sans font-normal opacity-80">
                {lastDirection === 'up' ? 'Up' : 'Down'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Controls: Window Tabs + 5s Next Tick Meter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <Clock className="w-3.5 h-3.5 text-[#64748B]" />
            <span className="font-mono tabular-nums whitespace-nowrap">
              {secondsLeft}s
            </span>
            <div className="w-14 h-1.5 bg-[#1B2230] rounded-full overflow-hidden">
              <motion.div
                key={tickCycleKey}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: TICK_INTERVAL_MS / 1000,
                  ease: 'linear',
                }}
                style={{ transformOrigin: '0% 50%' }}
                className={`h-full w-full ${
                  lastDirection === 'up' ? 'bg-emerald-500/80' : 'bg-rose-500/80'
                }`}
              />
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Chart window"
            className="flex items-center gap-0.5 p-0.5 bg-[#0A0D14] border border-[#1E2534] rounded-lg"
          >
            {WINDOW_OPTIONS.map((opt) => {
              const active = windowSize === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setWindowSize(opt.value)}
                  className={`relative px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors duration-500 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[#F8FAFC]'
                      : 'text-[#8D99AE] hover:text-[#CBD5E1]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="chart-window-indicator"
                      transition={{ type: 'spring', stiffness: 170, damping: 28 }}
                      className="absolute inset-0 bg-[#1B2332] rounded-md"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Sub-Header Session Strip & Directional Legend */}
      <div className="px-4 py-2 border-b border-[#19202D] bg-[#0D1119] flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[#7D899E]">High</span>
            <span className="font-mono tabular-nums font-medium text-[#E2E8F0]">
              {formatKrons(sessionHigh)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#7D899E]">Low</span>
            <span className="font-mono tabular-nums font-medium text-[#E2E8F0]">
              {formatKrons(sessionLow)}
            </span>
          </div>
          {displayTick && (
            <div className="flex items-center gap-1.5">
              <span className="text-[#7D899E]">
                {hoveredId !== null ? 'Inspecting' : 'Latest'}
              </span>
              <span className="font-mono tabular-nums font-medium text-[#E2E8F0]">
                {formatKrons(displayTick.price)}
              </span>
              <span
                className={`font-mono tabular-nums ${
                  displayIsUp ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatSignedKrons(displayTick.delta)}
              </span>
              <span className="text-[#64748B] font-mono tabular-nums hidden sm:inline">
                {formatTimeLabel(displayTick.timestamp)}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 text-[#8D99AE]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-emerald-500 rounded-full" />
            <span>Up</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-rose-500 rounded-full" />
            <span>Down</span>
          </span>
        </div>
      </div>

      {/* Interactive Smooth-Sliding Segment-Colored Live Line Graph */}
      <div
        ref={containerRef}
        className="relative flex-1 w-full min-h-[260px] md:min-h-0 select-none bg-[#0B0F17]"
      >
        <svg
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          className="block w-full h-full cursor-crosshair"
          onMouseMove={handlePointerMove}
          onMouseLeave={handlePointerLeave}
          role="img"
          aria-label={`Live FRST price chart in Krons, currently ${formatKrons(currentPrice)}`}
        >
          <defs>
            <linearGradient id="frstUpFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22C55E" stopOpacity="0.24" />
              <stop offset="85%" stopColor="#22C55E" stopOpacity="0.03" />
              <stop offset="100%" stopColor="#22C55E" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="frstDownFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EF4444" stopOpacity="0.24" />
              <stop offset="85%" stopColor="#EF4444" stopOpacity="0.03" />
              <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
            </linearGradient>
            <clipPath id="frstPlotClip">
              <rect
                x={padding.left}
                y={padding.top - 12}
                width={plotWidth + 8}
                height={plotHeight + 24}
              />
            </clipPath>
            <clipPath id="frstXAxisClip">
              <rect
                x={padding.left - 8}
                y={size.height - 28}
                width={plotWidth + 24}
                height={26}
              />
            </clipPath>
          </defs>

          {/* Horizontal Grid Lines & Right-Axis Kron Labels */}
          {chartGeometry.yTicks.map((yt, idx) => (
            <g key={idx}>
              <line
                x1={padding.left}
                x2={padding.left + plotWidth}
                y1={yt.y}
                y2={yt.y}
                stroke="#182030"
                strokeWidth="1"
              />
              <text
                x={padding.left + plotWidth + 12}
                y={yt.y + 4}
                fill="#7D899E"
                fontSize="11"
                fontFamily="var(--font-jetbrains), monospace"
              >
                {KRON_SYMBOL}
                {yt.price.toFixed(2)}
              </text>
            </g>
          ))}

          {/* Sliding Bottom Time Labels */}
          <g clipPath="url(#frstXAxisClip)">
            {chartGeometry.xTicks.map((xt) => (
              <text
                key={xt.key}
                x={xt.x}
                y={size.height - 12}
                textAnchor="middle"
                fill="#6E7B91"
                fontSize="11"
                fontFamily="var(--font-jetbrains), monospace"
              >
                {xt.label}
              </text>
            ))}
          </g>

          {/* Clipped Sliding Plot Region */}
          <g clipPath="url(#frstPlotClip)">
            {/* Per-Segment Directional Area Fills (Green under Up moves, Red under Down moves) */}
            {chartGeometry.segments.map((seg) => (
              <path
                key={`area-${seg.key}`}
                d={seg.areaPath}
                fill={seg.isUp ? 'url(#frstUpFill)' : 'url(#frstDownFill)'}
                opacity={
                  hoveredId === null
                    ? 1
                    : hoveredId === seg.tickId
                    ? 1
                    : 0.45
                }
              />
            ))}

            {/* Per-Segment Colored Strokes (Green where it went UP, Red where it went DOWN) */}
            {chartGeometry.segments.map((seg) => {
              const isHighlighted = hoveredId === seg.tickId;
              return (
                <path
                  key={`line-${seg.key}`}
                  d={seg.linePath}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isHighlighted ? 3.5 : 2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

            {/* Subtle Directional Node Dots on Each Tick Point */}
            {chartGeometry.points.map((pt, idx) => {
              if (idx === 0) return null;
              const isLatest = idx === chartGeometry.points.length - 1;
              const isHovered = hoveredId === pt.tick.id;
              const color = pt.tick.direction === 'up' ? UP_COLOR : DOWN_COLOR;

              if (!isLatest && !isHovered && visibleTicks.length > 35) {
                return null;
              }

              return (
                <circle
                  key={`dot-${pt.tick.id}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 5 : isLatest ? 4.5 : 2.5}
                  fill={isHovered || isLatest ? color : '#0B0F17'}
                  stroke={color}
                  strokeWidth={isHovered || isLatest ? 2 : 1.75}
                />
              );
            })}
          </g>

          {/* Smoothly Gliding Live Horizontal Reference Line + Right-Axis Current Price Tag */}
          {lastPoint && (
            <g>
              <line
                x1={padding.left}
                x2={padding.left + plotWidth}
                y1={chartGeometry.liveY}
                y2={chartGeometry.liveY}
                stroke={lastDirection === 'up' ? UP_COLOR : DOWN_COLOR}
                strokeOpacity="0.45"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <rect
                x={padding.left + plotWidth + 6}
                y={chartGeometry.liveY - 11}
                width={74}
                height={22}
                rx={5}
                fill={lastDirection === 'up' ? '#14532D' : '#7F1D1D'}
                stroke={lastDirection === 'up' ? UP_COLOR : DOWN_COLOR}
                strokeWidth="1"
              />
              <text
                x={padding.left + plotWidth + 43}
                y={chartGeometry.liveY + 4}
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="11"
                fontWeight="600"
                fontFamily="var(--font-jetbrains), monospace"
              >
                {KRON_SYMBOL}
                {anim.displayPrice.toFixed(2)}
              </text>
            </g>
          )}

          {/* Hover Vertical Crosshair Line */}
          {hoveredId !== null && activePoint && (
            <g pointerEvents="none">
              <line
                x1={activePoint.x}
                x2={activePoint.x}
                y1={padding.top}
                y2={chartGeometry.baselineY}
                stroke="#475569"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r={9}
                fill={
                  activePoint.tick.direction === 'up'
                    ? 'rgba(34, 197, 94, 0.18)'
                    : 'rgba(239, 68, 68, 0.18)'
                }
              />
            </g>
          )}
        </svg>

        {/* Floating Hover Tooltip */}
        {hoveredId !== null && activePoint && (
          <div
            style={{
              left:
                activePoint.x > size.width * 0.65
                  ? Math.max(12, activePoint.x - 196)
                  : Math.min(size.width - 208, activePoint.x + 14),
              top: Math.max(14, Math.min(size.height - 110, activePoint.y - 44)),
            }}
            className="pointer-events-none absolute z-20 w-48 rounded-lg bg-[#141A26]/95 border border-[#283246] px-3.5 py-2.5 shadow-xl backdrop-blur-sm"
          >
            <div className="flex items-center justify-between text-[11px] text-[#8D99AE] mb-1">
              <span>FRST Price</span>
              <span className="font-mono tabular-nums">
                {formatTimeLabel(activePoint.tick.timestamp)}
              </span>
            </div>
            <div className="font-mono tabular-nums text-base font-semibold text-[#F8FAFC]">
              {formatKrons(activePoint.tick.price, true)}
            </div>
            <div
              className={`mt-1 flex items-center gap-1 font-mono tabular-nums text-xs ${
                activePoint.tick.direction === 'up'
                  ? 'text-emerald-400'
                  : 'text-rose-400'
              }`}
            >
              {activePoint.tick.direction === 'up' ? (
                <ArrowUpRight className="w-3.5 h-3.5" />
              ) : (
                <ArrowDownRight className="w-3.5 h-3.5" />
              )}
              <span>{formatSignedKrons(activePoint.tick.delta)}</span>
              <span>({formatSignedPercent(activePoint.tick.deltaPct)})</span>
            </div>
          </div>
        )}
      </div>
    </motion.section>
  );
}
