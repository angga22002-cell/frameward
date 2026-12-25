import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, ArrowDownRight, Play, Search } from 'lucide-react';
import type {
  ChannelEvaluation,
  ChannelSummary,
  CreatorChannel,
  NavSection,
  VideoMetric,
} from '../types/studio';
import { formatCompactNumber, formatCurrency, formatDuration } from '../lib/analytics';
import { fetchLiveYouTubeChannel } from '../lib/youtubeClient';
import { PerformanceTrendChart, PillarScoreBarChart } from './Charts';

interface OverviewViewProps {
  channel: CreatorChannel;
  summary: ChannelSummary;
  evaluation: ChannelEvaluation;
  onNavigate: (section: NavSection) => void;
  onImportChannel: (channel: CreatorChannel) => void;
  onSelectVideo: (video: VideoMetric) => void;
}

function DeltaText({ value, suffix = '%' }: { value: number; suffix?: string }) {
  const positive = value >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-mono text-xs font-medium tabular-nums ${
        positive ? 'text-[#166534]' : 'text-[#991B1B]'
      }`}
    >
      {positive ? (
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {positive ? '+' : ''}
      {value.toFixed(1)}
      {suffix}
    </span>
  );
}

export function MediaThumb({
  video,
  className = 'w-28 aspect-video',
}: {
  video: VideoMetric;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (video.thumbnailUrl && !failed) {
    return (
      <div className={`${className} relative shrink-0 overflow-hidden rounded bg-[#E4E7EC]`}>
        <img
          src={video.thumbnailUrl}
          alt={video.title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${className} relative shrink-0 overflow-hidden rounded flex items-center justify-center text-white/90`}
      style={{ backgroundColor: video.accentHex || '#1E293B' }}
    >
      <Play className="h-4 w-4 opacity-80" aria-hidden="true" />
    </div>
  );
}

export function OverviewView({
  channel,
  summary,
  evaluation,
  onNavigate,
  onImportChannel,
  onSelectVideo,
}: OverviewViewProps) {
  const [chartMetric, setChartMetric] = useState<'views' | 'revenueUsd' | 'watchHours'>('views');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [liveApiReady, setLiveApiReady] = useState(false);
  const [quickHandle, setQuickHandle] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/api/youtube/status')
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (mounted) setLiveApiReady(Boolean(data.configured));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleQuickAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickError(null);
    setQuickBusy(true);
    try {
      const liveChannel = await fetchLiveYouTubeChannel(quickHandle);
      setQuickHandle('');
      onImportChannel(liveChannel);
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Unable to fetch channel.');
    } finally {
      setQuickBusy(false);
    }
  };

  const topVideos = [...channel.videos].sort((a, b) => b.views - a.views).slice(0, 4);

  return (
    <div className="space-y-6">
      {liveApiReady && (
        <form
          onSubmit={handleQuickAnalyze}
          className="rounded-lg border border-[#E4E7EC] bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3"
        >
          <div className="flex-1 min-w-0">
            <label htmlFor="quick-yt-handle" className="sr-only">
              Analyze a live YouTube channel by handle
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]"
                aria-hidden="true"
              />
              <input
                id="quick-yt-handle"
                type="text"
                value={quickHandle}
                onChange={(e) => setQuickHandle(e.target.value)}
                placeholder="Analyze any live YouTube channel (e.g. @googledevelopers or your @handle)"
                className="w-full rounded-md border border-[#D0D5DD] pl-9 pr-3 py-2 text-sm text-[#101828] placeholder:text-[#667085] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
              />
            </div>
            {quickError && (
              <p className="mt-1 text-xs font-medium text-[#991B1B]" role="alert">
                {quickError}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={quickBusy || !quickHandle.trim()}
            className="rounded-md bg-[#C42B27] px-4 py-2 text-xs font-medium text-white hover:bg-[#A8231F] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {quickBusy ? 'Analyzing...' : 'Analyze Channel'}
          </button>
        </form>
      )}

      {/* Channel Identity Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#E4E7EC] pb-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#101828] flex items-center justify-center text-white font-display font-semibold text-lg">
            {channel.avatarUrl && !avatarFailed ? (
              <img
                src={channel.avatarUrl}
                alt={channel.creatorName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              channel.avatarInitials
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#101828] truncate">
              {channel.name}
            </h1>
            <p className="mt-0.5 text-sm text-[#475467] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{channel.creatorName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-xs">{channel.handle}</span>
              <span aria-hidden="true">·</span>
              <span>{channel.niche}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-xs tabular-nums">
                {formatCompactNumber(channel.subscribers)} subscribers
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-[#667085] shrink-0">
          <div>
            <p className="text-[#667085]">Composite Evaluation</p>
            <p className="font-mono text-base font-semibold text-[#101828] tabular-nums">
              {evaluation.overallScore}/100 · {evaluation.overallStatus}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('evaluation')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D0D5DD] bg-white px-3.5 py-2 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Audit
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-[#E4E7EC] rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#475467]">Views ({summary.rangeDays}d)</span>
            <DeltaText value={summary.viewsDeltaPct} />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {formatCompactNumber(summary.views)}
          </p>
          <p className="mt-1 text-xs text-[#667085] font-mono tabular-nums">
            {formatCompactNumber(summary.impressions)} impressions · {summary.avgCtrPct.toFixed(1)}% CTR
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#475467]">Watch Time ({summary.rangeDays}d)</span>
            <DeltaText value={summary.watchHoursDeltaPct} />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {formatCompactNumber(summary.watchHours)} hrs
          </p>
          <p className="mt-1 text-xs text-[#667085] font-mono tabular-nums">
            {summary.avgRetentionPct.toFixed(1)}% avg percentage viewed
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#475467]">Ad Revenue ({summary.rangeDays}d)</span>
            <DeltaText value={summary.revenueDeltaPct} />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {formatCurrency(summary.revenueUsd)}
          </p>
          <p className="mt-1 text-xs text-[#667085] font-mono tabular-nums">
            ${summary.rpmUsd.toFixed(2)} RPM · {channel.monetization.sponsoredVideosPerMonth} sponsor {channel.monetization.sponsoredVideosPerMonth === 1 ? 'slot' : 'slots'}/mo
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#475467]">Net Subscribers ({summary.rangeDays}d)</span>
            <DeltaText value={summary.subscribersDeltaPct} />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            +{formatCompactNumber(summary.subscribersGained)}
          </p>
          <p className="mt-1 text-xs text-[#667085] font-mono tabular-nums">
            {channel.returningViewersPct.toFixed(0)}% returning audience share
          </p>
        </div>
      </div>

      {/* Main Split: Trend Chart + Channel Health Pillars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 rounded-lg border border-[#E4E7EC] bg-white p-5 flex flex-col">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#101828]">
                Daily Channel Trajectory
              </h2>
              <p className="text-xs text-[#667085]">
                Hover any point to inspect daily impressions, CTR, and subscriber conversion.
              </p>
            </div>
            <div className="inline-flex items-center rounded-md bg-[#F2F4F7] p-0.5 self-start sm:self-auto" role="tablist" aria-label="Chart metric">
              {(
                [
                  { id: 'views', label: 'Views' },
                  { id: 'revenueUsd', label: 'Revenue' },
                  { id: 'watchHours', label: 'Watch Hrs' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={chartMetric === item.id}
                  onClick={() => setChartMetric(item.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    chartMetric === item.id
                      ? 'bg-white text-[#101828] shadow-xs'
                      : 'text-[#475467] hover:text-[#101828]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 flex items-center">
            <PerformanceTrendChart series={summary.filteredSeries} metric={chartMetric} />
          </div>
        </section>

        <section className="lg:col-span-4 rounded-lg border border-[#E4E7EC] bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-[#101828]">
                Evaluation Pillars
              </h2>
              <span className="font-mono text-xs text-[#667085] tabular-nums">Weighted</span>
            </div>
            <PillarScoreBarChart pillars={evaluation.pillars} />
          </div>

          <div className="mt-5 pt-4 border-t border-[#ECEEF2] text-xs space-y-1.5">
            <p className="text-[#475467]">
              Strongest driver: <span className="font-medium text-[#101828]">{evaluation.topStrength}</span>
            </p>
            <p className="text-[#475467]">
              Priority lever:{' '}
              <span className="font-medium text-[#C42B27]">{evaluation.primaryBottleneck}</span>
            </p>
          </div>
        </section>
      </div>

      {/* Bottom Split: Top Videos + Traffic Discovery Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 rounded-lg border border-[#E4E7EC] bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-[#101828]">
              Top Performing Releases
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('videos')}
              className="text-xs font-medium text-[#C42B27] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              All videos ({channel.videos.length})
            </button>
          </div>

          <div className="divide-y divide-[#ECEEF2]">
            {topVideos.map((video) => (
              <button
                key={video.id}
                type="button"
                onClick={() => onSelectVideo(video)}
                className="w-full py-3 flex items-center gap-3.5 text-left hover:bg-[#F9FAFB] -mx-2 px-2 rounded transition-colors cursor-pointer"
              >
                <MediaThumb video={video} className="w-24 sm:w-28 aspect-video" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#101828] truncate">{video.title}</p>
                  <p className="mt-0.5 text-xs text-[#667085] flex flex-wrap items-center gap-x-2">
                    <span>{video.format}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDuration(video.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{video.trafficSource}</span>
                  </p>
                </div>
                <div className="text-right shrink-0 font-mono tabular-nums">
                  <p className="text-sm font-semibold text-[#101828]">
                    {formatCompactNumber(video.views)}
                  </p>
                  <p className="text-xs text-[#667085]">
                    {video.ctrPct.toFixed(1)}% CTR · {formatCurrency(video.revenueUsd)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-4 rounded-lg border border-[#E4E7EC] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-[#101828]">
              Traffic Sources
            </h2>
            <span className="text-xs text-[#667085] font-mono">Share · CTR</span>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E4E7EC] text-xs font-medium text-[#667085]">
                  <th className="py-2 text-left font-medium">Source</th>
                  <th className="py-2 text-right font-medium">Share</th>
                  <th className="py-2 text-right font-medium">CTR</th>
                  <th className="py-2 text-right font-medium">Ret.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2] font-mono tabular-nums text-xs">
                {channel.trafficMix.map((row) => (
                  <tr key={row.source}>
                    <td className="py-2.5 text-left font-sans font-medium text-[#101828]">
                      {row.source}
                    </td>
                    <td className="py-2.5 text-right text-[#101828]">{row.sharePct}%</td>
                    <td className="py-2.5 text-right text-[#475467]">{row.avgCtrPct.toFixed(1)}%</td>
                    <td className="py-2.5 text-right text-[#475467]">{row.avgRetentionPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-3 border-t border-[#ECEEF2]">
            <button
              type="button"
              onClick={() => onNavigate('monetization')}
              className="w-full inline-flex items-center justify-between text-xs font-medium text-[#101828] hover:text-[#C42B27] transition-colors cursor-pointer"
            >
              <span>Open Monetization Scenario Lab</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
