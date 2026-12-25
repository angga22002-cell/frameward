import { useMemo, useState } from 'react';
import { ArrowUpDown, Plus, Search, X } from 'lucide-react';
import type { VideoFormat, VideoMetric } from '../types/studio';
import {
  buildRetentionCurve,
  formatCompactNumber,
  formatCurrency,
  formatDuration,
} from '../lib/analytics';
import { MediaThumb } from './OverviewView';
import { RetentionCurveChart } from './Charts';

type SortKey = 'views' | 'ctrPct' | 'avgPctViewed' | 'revenueUsd' | 'rpmUsd' | 'publishedAt';

interface VideosViewProps {
  videos: VideoMetric[];
  selectedVideo: VideoMetric | null;
  onSelectVideo: (video: VideoMetric | null) => void;
  onAddVideo: (video: VideoMetric) => void;
}

export function VideosView({
  videos,
  selectedVideo,
  onSelectVideo,
  onAddVideo,
}: VideosViewProps) {
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<'All' | VideoFormat>('All');
  const [sortKey, setSortKey] = useState<SortKey>('views');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add Video form state
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<VideoFormat>('Long-form');
  const [views, setViews] = useState('');
  const [ctr, setCtr] = useState('5.8');
  const [retention, setRetention] = useState('51');
  const [revenue, setRevenue] = useState('');
  const [durationMin, setDurationMin] = useState('11');
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...videos]
      .filter((v) => {
        if (formatFilter !== 'All' && v.format !== formatFilter) return false;
        if (q && !v.title.toLowerCase().includes(q) && !v.trafficSource.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const av = sortKey === 'publishedAt' ? a.publishedAt : a[sortKey];
        const bv = sortKey === 'publishedAt' ? b.publishedAt : b[sortKey];
        if (av < bv) return sortDir === 'asc' ? -1 : 1;
        if (av > bv) return sortDir === 'asc' ? 1 : -1;
        return 0;
      });
  }, [videos, search, formatFilter, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const handleSubmitVideo = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const parsedViews = Number(views);
    const parsedCtr = Number(ctr);
    const parsedRet = Number(retention);
    const parsedRev = Number(revenue || 0);
    const parsedDur = Math.max(10, Math.round(Number(durationMin) * 60));

    if (trimmedTitle.length < 3) {
      setFormError('Enter a video title of at least 3 characters.');
      return;
    }
    if (!Number.isFinite(parsedViews) || parsedViews <= 0) {
      setFormError('Views must be a positive number.');
      return;
    }
    if (!Number.isFinite(parsedCtr) || parsedCtr <= 0 || parsedCtr > 100) {
      setFormError('CTR must be between 0.1 and 100.');
      return;
    }
    if (!Number.isFinite(parsedRet) || parsedRet <= 0 || parsedRet > 100) {
      setFormError('Retention must be between 1 and 100%.');
      return;
    }

    const rpmUsd = parsedViews > 0 ? Number(((parsedRev * 1000) / parsedViews).toFixed(2)) : 0;
    const avgViewDurationSec = Math.round((parsedDur * parsedRet) / 100);
    const newVideo: VideoMetric = {
      id: `manual-${Date.now()}`,
      title: trimmedTitle,
      publishedAt: new Date().toISOString().slice(0, 10),
      format,
      durationSec: format === 'Short' ? Math.min(60, parsedDur) : parsedDur,
      views: Math.round(parsedViews),
      impressions: Math.round(parsedViews / Math.max(0.01, parsedCtr / 100)),
      ctrPct: Number(parsedCtr.toFixed(2)),
      avgViewDurationSec,
      avgPctViewed: Number(parsedRet.toFixed(1)),
      watchHours: Number(((parsedViews * avgViewDurationSec) / 3600).toFixed(1)),
      subscribersGained: Math.round(parsedViews * 0.012),
      revenueUsd: Number(parsedRev.toFixed(2)),
      rpmUsd,
      returningViewerPct: 48,
      accentHex: '#1E293B',
      trafficSource: format === 'Short' ? 'Shorts Feed' : 'Browse',
      retentionCurve: buildRetentionCurve(parsedRet, format),
    };

    onAddVideo(newVideo);
    setTitle('');
    setViews('');
    setRevenue('');
    setFormError(null);
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E4E7EC] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#101828]">
            Video Analytics
          </h1>
          <p className="text-sm text-[#475467]">
            Compare CTR, retention pacing, revenue, and RPM across every catalog release.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#101828] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D2939] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Log Video
        </button>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleSubmitVideo}
          className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4"
          noValidate
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#101828]">
              Log New Video Performance
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="Close log video form"
              className="p-1 text-[#667085] hover:text-[#101828] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="vid-title" className="block text-xs font-medium text-[#344054] mb-1">
                Video Title
              </label>
              <input
                id="vid-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Testing Studio Microphones Under $200"
                className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/30 focus:border-[#C42B27]"
              />
            </div>

            <div>
              <label htmlFor="vid-format" className="block text-xs font-medium text-[#344054] mb-1">
                Format
              </label>
              <select
                id="vid-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as VideoFormat)}
                className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] bg-white focus:outline-none focus:ring-2 focus:ring-[#C42B27]/30 focus:border-[#C42B27]"
              >
                <option value="Long-form">Long-form</option>
                <option value="Short">Short</option>
                <option value="Live">Live</option>
              </select>
            </div>

            <div>
              <label htmlFor="vid-duration" className="block text-xs font-medium text-[#344054] mb-1">
                Length (minutes)
              </label>
              <input
                id="vid-duration"
                type="number"
                step="0.5"
                min="0.5"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono tabular-nums text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/30 focus:border-[#C42B27]"
              />
            </div>

            <div>
              <label htmlFor="vid-views" className="block text-xs font-medium text-[#344054] mb-1">
                Views
              </label>
              <input
                id="vid-views"
                type="number"
                min="1"
                value={views}
                onChange={(e) => setViews(e.target.value)}
                placeholder="45000"
                className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono tabular-nums text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/30 focus:border-[#C42B27]"
              />
            </div>

            <div>
              <label htmlFor="vid-ctr" className="block text-xs font-medium text-[#344054] mb-1">
                CTR (%)
              </label>
              <input
                id="vid-ctr"
                type="number"
                step="0.1"
                min="0.1"
                max="100"
                value={ctr}
                onChange={(e) => setCtr(e.target.value)}
                className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono tabular-nums text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/30 focus:border-[#C42B27]"
              />
            </div>

            <div>
              <label htmlFor="vid-ret" className="block text-xs font-medium text-[#344054] mb-1">
                Avg Viewed (%)
              </label>
              <input
                id="vid-ret"
                type="number"
                step="0.5"
                min="1"
                max="100"
                value={retention}
                onChange={(e) => setRetention(e.target.value)}
                className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono tabular-nums text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/30 focus:border-[#C42B27]"
              />
            </div>

            <div>
              <label htmlFor="vid-rev" className="block text-xs font-medium text-[#344054] mb-1">
                Est. Revenue (USD)
              </label>
              <input
                id="vid-rev"
                type="number"
                step="0.01"
                min="0"
                value={revenue}
                onChange={(e) => setRevenue(e.target.value)}
                placeholder="420.00"
                className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono tabular-nums text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/30 focus:border-[#C42B27]"
              />
            </div>
          </div>

          {formError && (
            <p className="text-xs font-medium text-[#991B1B]" role="alert">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setFormError(null);
              }}
              className="px-3.5 py-2 text-xs font-medium text-[#475467] hover:text-[#101828] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-[#C42B27] text-xs font-medium text-white hover:bg-[#A8231F] transition-colors cursor-pointer"
            >
              Save Video
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667085]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles or traffic source..."
            aria-label="Search videos"
            className="w-full rounded-md border border-[#D0D5DD] bg-white pl-9 pr-3 py-2 text-sm text-[#101828] placeholder:text-[#667085] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
          />
        </div>

        <div className="inline-flex items-center rounded-md bg-[#ECEEF2] p-0.5 self-start sm:self-auto" role="tablist" aria-label="Filter by video format">
          {(['All', 'Long-form', 'Short', 'Live'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              role="tab"
              aria-selected={formatFilter === fmt}
              onClick={() => setFormatFilter(fmt)}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                formatFilter === fmt
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#475467] hover:text-[#101828]'
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>
      </div>

      {/* High-Density Data Table */}
      <div className="rounded-lg border border-[#E4E7EC] bg-white overflow-x-auto">
        <table className="w-full min-w-[780px] text-sm">
          <thead>
            <tr className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#475467]">
              <th className="py-3 px-4 text-left font-medium">Video</th>
              <th className="py-3 px-3 text-right font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('publishedAt')}
                  className="inline-flex items-center gap-1 hover:text-[#101828] cursor-pointer whitespace-nowrap"
                >
                  Published
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="py-3 px-3 text-right font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('views')}
                  className="inline-flex items-center gap-1 hover:text-[#101828] cursor-pointer whitespace-nowrap"
                >
                  Views
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="py-3 px-3 text-right font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('ctrPct')}
                  className="inline-flex items-center gap-1 hover:text-[#101828] cursor-pointer whitespace-nowrap"
                >
                  CTR
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="py-3 px-3 text-right font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('avgPctViewed')}
                  className="inline-flex items-center gap-1 hover:text-[#101828] cursor-pointer whitespace-nowrap"
                >
                  Avg Viewed
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="py-3 px-3 text-right font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('revenueUsd')}
                  className="inline-flex items-center gap-1 hover:text-[#101828] cursor-pointer whitespace-nowrap"
                >
                  Revenue
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th className="py-3 px-4 text-right font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('rpmUsd')}
                  className="inline-flex items-center gap-1 hover:text-[#101828] cursor-pointer whitespace-nowrap"
                >
                  RPM
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#ECEEF2]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 px-4 text-center">
                  <p className="text-sm font-medium text-[#101828]">No videos match your filter</p>
                  <p className="mt-1 text-xs text-[#667085]">
                    Adjust the search term or format tab to view matching uploads.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setFormatFilter('All');
                    }}
                    className="mt-3 rounded-md border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    Clear Filters
                  </button>
                </td>
              </tr>
            ) : (
              filtered.map((video) => (
                <tr
                  key={video.id}
                  onClick={() => onSelectVideo(video)}
                  className="hover:bg-[#F9FAFB] transition-colors cursor-pointer"
                >
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-3 min-w-0 max-w-md">
                      <MediaThumb video={video} className="w-20 aspect-video" />
                      <div className="min-w-0">
                        <p className="font-medium text-[#101828] truncate">{video.title}</p>
                        <p className="text-xs text-[#667085]">
                          {video.format} · {formatDuration(video.durationSec)} · {video.trafficSource}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs text-[#475467] whitespace-nowrap">
                    {video.publishedAt}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs font-medium text-[#101828] tabular-nums whitespace-nowrap">
                    {formatCompactNumber(video.views)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                    <span
                      className={
                        video.ctrPct >= 6.2
                          ? 'text-[#166534]'
                          : video.ctrPct >= 4.8
                          ? 'text-[#475467]'
                          : 'text-[#991B1B]'
                      }
                    >
                      {video.ctrPct.toFixed(1)}%
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs text-[#475467] tabular-nums whitespace-nowrap">
                    {video.avgPctViewed.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs font-medium text-[#101828] tabular-nums whitespace-nowrap">
                    {formatCurrency(video.revenueUsd)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs text-[#475467] tabular-nums whitespace-nowrap">
                    ${video.rpmUsd.toFixed(2)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Video Diagnostic Slide-Over Drawer */}
      {selectedVideo && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Video diagnostics for ${selectedVideo.title}`}>
          <div
            className="fixed inset-0 bg-[#101828]/30 backdrop-blur-[1px]"
            onClick={() => onSelectVideo(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg bg-white h-full overflow-y-auto border-l border-[#E4E7EC] p-6 space-y-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[#667085] mb-1">
                  {selectedVideo.format} · Published {selectedVideo.publishedAt}
                </p>
                <h2 className="font-display text-lg font-semibold text-[#101828] leading-snug">
                  {selectedVideo.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectVideo(null)}
                aria-label="Close video diagnostics drawer"
                className="rounded p-1.5 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828] cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <MediaThumb video={selectedVideo} className="w-full aspect-video" />

            <div className="grid grid-cols-3 gap-4 border-y border-[#E4E7EC] py-4 font-mono tabular-nums">
              <div>
                <p className="font-sans text-xs text-[#667085]">Views</p>
                <p className="mt-0.5 text-base font-semibold text-[#101828]">
                  {formatCompactNumber(selectedVideo.views)}
                </p>
              </div>
              <div>
                <p className="font-sans text-xs text-[#667085]">Click Rate</p>
                <p className="mt-0.5 text-base font-semibold text-[#101828]">
                  {selectedVideo.ctrPct.toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="font-sans text-xs text-[#667085]">Est. Revenue</p>
                <p className="mt-0.5 text-base font-semibold text-[#101828]">
                  {formatCurrency(selectedVideo.revenueUsd)}
                </p>
              </div>
              <div>
                <p className="font-sans text-xs text-[#667085]">Avg Viewed</p>
                <p className="mt-0.5 text-base font-semibold text-[#101828]">
                  {selectedVideo.avgPctViewed.toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="font-sans text-xs text-[#667085]">RPM</p>
                <p className="mt-0.5 text-base font-semibold text-[#101828]">
                  ${selectedVideo.rpmUsd.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="font-sans text-xs text-[#667085]">New Subs</p>
                <p className="mt-0.5 text-base font-semibold text-[#101828]">
                  +{formatCompactNumber(selectedVideo.subscribersGained)}
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-2">
                <h3 className="font-display text-sm font-semibold text-[#101828]">
                  Audience Retention Profile
                </h3>
                <span className="font-mono text-xs text-[#667085] tabular-nums">
                  AVD {formatDuration(selectedVideo.avgViewDurationSec)} / {formatDuration(selectedVideo.durationSec)}
                </span>
              </div>
              <RetentionCurveChart
                curve={selectedVideo.retentionCurve}
                avgPctViewed={selectedVideo.avgPctViewed}
              />
              <p className="mt-1 text-xs text-[#667085]">
                Dashed line marks average percentage viewed ({selectedVideo.avgPctViewed.toFixed(1)}%).
              </p>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#E4E7EC]">
              <h3 className="font-display text-sm font-semibold text-[#101828]">
                Diagnostic Notes
              </h3>
              <p className="text-sm text-[#475467] leading-relaxed">
                {selectedVideo.ctrPct >= 6.2
                  ? 'Packaging outperformed baseline impressions, driving strong click intent from Browse and Home surfaces.'
                  : 'Click-through rate sits below the 6.2% breakout threshold. Test a higher-contrast thumbnail crop and a tighter 6–8 word headline.'}
              </p>
              <p className="text-sm text-[#475467] leading-relaxed">
                {selectedVideo.avgPctViewed >= 52
                  ? 'Retention holds comfortably past mid-roll placement, supporting strong watch-hour compounding and repeat recommendations.'
                  : 'Tighten the opening 35 seconds to preview the payoff faster and reduce early session abandonment before chapter two.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
