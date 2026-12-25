import { useMemo, useState } from 'react';
import type { DailyMetric, EvaluationPillar, VideoRetentionPoint } from '../types/studio';
import { formatCompactNumber, formatCurrency } from '../lib/analytics';

interface PerformanceChartProps {
  series: DailyMetric[];
  metric: 'views' | 'revenueUsd' | 'watchHours';
}

function downsampleSeries(series: DailyMetric[], maxPoints: number): DailyMetric[] {
  if (series.length <= maxPoints) return series;
  const step = Math.ceil(series.length / maxPoints);
  const buckets: DailyMetric[] = [];
  for (let i = 0; i < series.length; i += step) {
    const chunk = series.slice(i, i + step);
    const len = chunk.length;
    buckets.push({
      date: chunk[len - 1].date,
      views: Math.round(chunk.reduce((s, r) => s + r.views, 0) / len),
      watchHours: Number((chunk.reduce((s, r) => s + r.watchHours, 0) / len).toFixed(1)),
      subscribersGained: Math.round(chunk.reduce((s, r) => s + r.subscribersGained, 0) / len),
      revenueUsd: Number((chunk.reduce((s, r) => s + r.revenueUsd, 0) / len).toFixed(2)),
      impressions: Math.round(chunk.reduce((s, r) => s + r.impressions, 0) / len),
      ctrPct: Number((chunk.reduce((s, r) => s + r.ctrPct, 0) / len).toFixed(2)),
    });
  }
  return buckets;
}

export function PerformanceTrendChart({ series, metric }: PerformanceChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const points = useMemo(() => downsampleSeries(series, 42), [series]);

  const width = 760;
  const height = 248;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = points.map((p) => p[metric]);
  const rawMax = Math.max(10, ...values) * 1.08;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  const niceFactor = normalized <= 1.2 ? 1.2 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 4 ? 4 : normalized <= 5 ? 5 : normalized <= 6 ? 6 : normalized <= 8 ? 8 : 10;
  const maxVal = niceFactor * magnitude;
  const minVal = 0;

  const getX = (idx: number) =>
    points.length <= 1 ? padLeft : padLeft + (idx / (points.length - 1)) * plotW;
  const getY = (val: number) =>
    padTop + plotH - ((val - minVal) / (maxVal - minVal || 1)) * plotH;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p[metric]).toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${getX(points.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${padLeft} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxVal * t);

  const formatVal = (v: number) => {
    if (metric === 'revenueUsd') return formatCurrency(v, v < 100 ? 0 : 0);
    return formatCompactNumber(v);
  };

  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const activeX = hoverIdx !== null ? getX(hoverIdx) : 0;
  const activeY = activePoint ? getY(activePoint[metric]) : 0;

  const accentColor = metric === 'revenueUsd' ? '#166534' : metric === 'watchHours' ? '#334155' : '#C42B27';
  const fillColor = metric === 'revenueUsd' ? 'rgba(22, 101, 52, 0.08)' : metric === 'watchHours' ? 'rgba(51, 65, 85, 0.08)' : 'rgba(196, 43, 39, 0.09)';

  const xLabelIndices =
    points.length <= 1
      ? [0]
      : [0, Math.floor((points.length - 1) * 0.33), Math.floor((points.length - 1) * 0.66), points.length - 1];

  const formatShortDate = (iso: string) => {
    const d = new Date(`${iso}T00:00:00Z`);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  };

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={`Daily ${metric === 'revenueUsd' ? 'revenue' : metric === 'watchHours' ? 'watch hours' : 'views'} trend chart`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {yTicks.map((tick, i) => {
          const y = getY(tick);
          return (
            <g key={i}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke={i === 0 ? '#CBD5E1' : '#ECEEF2'}
                strokeWidth="1"
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-[#667085] font-mono text-[11px]"
              >
                {formatVal(tick)}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill={fillColor} />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={accentColor}
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {xLabelIndices.map((idx) => (
          <text
            key={idx}
            x={getX(idx)}
            y={height - 10}
            textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
            className="fill-[#667085] font-mono text-[11px]"
          >
            {formatShortDate(points[idx].date)}
          </text>
        ))}

        {activePoint && (
          <g>
            <line
              x1={activeX}
              x2={activeX}
              y1={padTop}
              y2={padTop + plotH}
              stroke="#98A2B3"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <circle cx={activeX} cy={activeY} r="4.5" fill={accentColor} stroke="#FFFFFF" strokeWidth="2" />
          </g>
        )}

        {points.map((p, i) => {
          const sliceW = plotW / Math.max(1, points.length - 1);
          const rectX = i === 0 ? padLeft : getX(i) - sliceW / 2;
          return (
            <rect
              key={p.date}
              x={rectX}
              y={padTop}
              width={i === 0 || i === points.length - 1 ? sliceW / 2 : sliceW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>

      {activePoint && (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-lg border border-[#E4E7EC] bg-white px-3 py-2 shadow-sm text-xs"
          style={{
            left: `${Math.min(72, Math.max(12, ((hoverIdx ?? 0) / Math.max(1, points.length - 1)) * 78))}%`,
          }}
        >
          <p className="font-mono text-[11px] text-[#667085] mb-0.5">{activePoint.date}</p>
          <p className="font-mono font-semibold text-[#101828] tabular-nums">
            {metric === 'revenueUsd'
              ? `${formatCurrency(activePoint.revenueUsd, 2)} / day`
              : metric === 'watchHours'
              ? `${formatCompactNumber(activePoint.watchHours)} hrs / day`
              : `${formatCompactNumber(activePoint.views)} views / day`}
          </p>
          <p className="text-[11px] text-[#475467] font-mono tabular-nums">
            CTR {activePoint.ctrPct.toFixed(1)}% · +{activePoint.subscribersGained} subs
          </p>
        </div>
      )}
    </div>
  );
}

export function RetentionCurveChart({ curve, avgPctViewed }: { curve: VideoRetentionPoint[]; avgPctViewed: number }) {
  const width = 460;
  const height = 180;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const getX = (pct: number) => padL + (pct / 100) * plotW;
  const getY = (val: number) => padT + plotH - (val / 100) * plotH;

  const path = curve
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(pt.pct).toFixed(1)} ${getY(pt.retainedPct).toFixed(1)}`)
    .join(' ');
  const area = `${path} L ${getX(100).toFixed(1)} ${padT + plotH} L ${padL} ${padT + plotH} Z`;
  const benchmarkY = getY(avgPctViewed);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Audience retention curve">
      {[0, 25, 50, 75, 100].map((tick) => (
        <g key={tick}>
          <line x1={padL} x2={width - padR} y1={getY(tick)} y2={getY(tick)} stroke="#ECEEF2" strokeWidth="1" />
          <text x={padL - 8} y={getY(tick) + 3.5} textAnchor="end" className="fill-[#667085] font-mono text-[10px]">
            {tick}%
          </text>
        </g>
      ))}
      <line
        x1={padL}
        x2={width - padR}
        y1={benchmarkY}
        y2={benchmarkY}
        stroke="#98A2B3"
        strokeDasharray="4 4"
        strokeWidth="1"
      />
      <path d={area} fill="rgba(196, 43, 39, 0.08)" />
      <path d={path} fill="none" stroke="#C42B27" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {[0, 25, 50, 75, 100].map((tick) => (
        <text
          key={tick}
          x={getX(tick)}
          y={height - 8}
          textAnchor={tick === 0 ? 'start' : tick === 100 ? 'end' : 'middle'}
          className="fill-[#667085] font-mono text-[10px]"
        >
          {tick}%
        </text>
      ))}
    </svg>
  );
}

export function PillarScoreBarChart({ pillars }: { pillars: EvaluationPillar[] }) {
  return (
    <div className="space-y-3.5">
      {pillars.map((p) => {
        const barColor =
          p.status === 'Strong' ? 'bg-[#166534]' : p.status === 'Developing' ? 'bg-[#B45309]' : 'bg-[#C42B27]';
        const statusText =
          p.status === 'Strong'
            ? 'text-[#166534]'
            : p.status === 'Developing'
            ? 'text-[#92400E]'
            : 'text-[#991B1B]';
        return (
          <div key={p.id}>
            <div className="flex items-baseline justify-between gap-2 mb-1">
              <span className="text-sm font-medium text-[#101828] truncate">{p.label}</span>
              <span className="flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums">
                <span className={statusText}>{p.status}</span>
                <span className="text-[#667085]">·</span>
                <span className="font-semibold text-[#101828]">{p.score}</span>
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#ECEEF2] overflow-hidden">
              <div
                className={`h-full rounded-full ${barColor} transition-all duration-300`}
                style={{ width: `${Math.min(100, Math.max(4, p.score))}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RevenueComparisonBars({
  baselineMonthly,
  projectedMonthly,
}: {
  baselineMonthly: number;
  projectedMonthly: number;
}) {
  const maxVal = Math.max(1000, baselineMonthly, projectedMonthly) * 1.1;
  const basePct = (baselineMonthly / maxVal) * 100;
  const projPct = (projectedMonthly / maxVal) * 100;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex justify-between text-xs mb-1.5">
          <span className="font-medium text-[#475467]">Current Monthly Baseline</span>
          <span className="font-mono font-semibold text-[#101828] tabular-nums">
            {formatCurrency(baselineMonthly)}
          </span>
        </div>
        <div className="h-3 w-full rounded bg-[#ECEEF2] overflow-hidden">
          <div className="h-full bg-[#334155] rounded" style={{ width: `${basePct}%` }} />
        </div>
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1.5">
          <span className="font-medium text-[#101828]">Modeled Monthly Scenario</span>
          <span className="font-mono font-semibold text-[#C42B27] tabular-nums">
            {formatCurrency(projectedMonthly)}
          </span>
        </div>
        <div className="h-3 w-full rounded bg-[#ECEEF2] overflow-hidden">
          <div
            className="h-full bg-[#C42B27] rounded transition-all duration-200"
            style={{ width: `${projPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
