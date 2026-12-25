import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Upload, CheckCircle2, Globe } from 'lucide-react';
import type { CreatorChannel, DailyMetric } from '../types/studio';
import {
  formatCompactNumber,
  generateDefaultAuditActions,
  parseYouTubeStudioCsv,
} from '../lib/analytics';
import { fetchLiveYouTubeChannel } from '../lib/youtubeClient';
import { SAMPLE_STUDIO_CSV } from '../data/channels';

interface ConnectStudioViewProps {
  onImportChannel: (channel: CreatorChannel) => void;
  onReplaceActiveVideos: (videos: CreatorChannel['videos'], label: string) => void;
  activeChannelName: string;
}

interface ApiStatus {
  configured: boolean;
  mode: string;
  message: string;
}

function synthesizeDailyFromVideos(videos: CreatorChannel['videos']): DailyMetric[] {
  const totalViews = videos.reduce((sum, v) => sum + v.views, 0) || 120_000;
  const totalRev = videos.reduce((sum, v) => sum + v.revenueUsd, 0) || totalViews * 0.006;
  const avgCtr =
    videos.length > 0 ? videos.reduce((sum, v) => sum + v.ctrPct, 0) / videos.length : 5.4;
  const dailyBaseViews = Math.max(200, Math.round(totalViews / 90));
  const dailyBaseRev = totalRev / 90;
  const end = new Date('2026-12-24T00:00:00Z');

  return Array.from({ length: 90 }, (_, idx) => {
    const i = 89 - idx;
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - i);
    const wave = Math.sin(idx * 0.35) * 0.16 + ((idx % 7 === 0) ? 0.25 : 0);
    const views = Math.max(150, Math.round(dailyBaseViews * (1 + wave)));
    const revenueUsd = Number((dailyBaseRev * (1 + wave * 0.8)).toFixed(2));
    const ctrPct = Number(Math.max(2, avgCtr + Math.sin(idx * 0.22) * 0.45).toFixed(2));
    return {
      date: d.toISOString().slice(0, 10),
      views,
      watchHours: Number(((views * 5.6) / 60).toFixed(1)),
      subscribersGained: Math.max(2, Math.round(views * 0.009)),
      revenueUsd,
      impressions: Math.round(views / Math.max(0.01, ctrPct / 100)),
      ctrPct,
    };
  });
}

export function ConnectStudioView({
  onImportChannel,
  onReplaceActiveVideos,
  activeChannelName,
}: ConnectStudioViewProps) {
  const [apiStatus, setApiStatus] = useState<ApiStatus | null>(null);
  const [lookupHandle, setLookupHandle] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // CSV Import state
  const [csvText, setCsvText] = useState('');
  const [csvChannelName, setCsvChannelName] = useState('');
  const [csvWarnings, setCsvWarnings] = useState<string[]>([]);
  const [csvPreviewCount, setCsvPreviewCount] = useState<number | null>(null);
  const [csvSuccess, setCsvSuccess] = useState<string | null>(null);

  // Manual channel state
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [niche, setNiche] = useState('');
  const [subscribers, setSubscribers] = useState('');
  const [cadence, setCadence] = useState('4');
  const [rpm, setRpm] = useState('7.5');
  const [manualError, setManualError] = useState<string | null>(null);
  const [heroFailed, setHeroFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/youtube/status')
      .then((res) => res.json())
      .then((data: ApiStatus) => {
        if (active) setApiStatus(data);
      })
      .catch(() => {
        if (active) {
          setApiStatus({
            configured: false,
            mode: 'studio_csv_ready',
            message: 'CSV import and manual channel onboarding are ready offline.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setCsvText(content);
      const parsed = parseYouTubeStudioCsv(content);
      setCsvWarnings(parsed.warnings);
      setCsvPreviewCount(parsed.videos.length);
      setCsvSuccess(null);
      if (!csvChannelName) {
        setCsvChannelName(file.name.replace(/\.csv$/i, '').replace(/[_-]+/g, ' '));
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_STUDIO_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'youtube-studio-sample-export.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleLoadSampleCsv = () => {
    setCsvText(SAMPLE_STUDIO_CSV);
    setCsvChannelName('Aperture Lab Studio');
    const parsed = parseYouTubeStudioCsv(SAMPLE_STUDIO_CSV);
    setCsvWarnings(parsed.warnings);
    setCsvPreviewCount(parsed.videos.length);
    setCsvSuccess(null);
  };

  const handleImportCsv = (mode: 'new' | 'merge') => {
    const parsed = parseYouTubeStudioCsv(csvText);
    setCsvWarnings(parsed.warnings);
    setCsvPreviewCount(parsed.videos.length);
    if (parsed.videos.length === 0) return;

    if (mode === 'merge') {
      onReplaceActiveVideos(parsed.videos, `${parsed.videos.length} videos imported from CSV`);
      setCsvSuccess(`Updated ${activeChannelName} with ${parsed.videos.length} videos.`);
      return;
    }

    const chName = csvChannelName.trim() || 'Imported YouTube Studio Channel';
    const totalViews = parsed.videos.reduce((s, v) => s + v.views, 0);
    const totalRev = parsed.videos.reduce((s, v) => s + v.revenueUsd, 0);
    const rpmEst = totalViews > 0 ? Number(((totalRev * 1000) / totalViews).toFixed(2)) : 6.5;
    const initials = chName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'YT';

    const draftChannel: CreatorChannel = {
      id: `csv-ch-${Date.now()}`,
      name: chName,
      handle: `@${chName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'channel'}`,
      creatorName: 'Connected Creator',
      niche: 'YouTube Studio Import',
      avatarInitials: initials,
      source: 'YouTube Studio CSV',
      connectedAt: new Date().toISOString().slice(0, 10),
      lastSyncedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      subscribers: Math.max(1_000, Math.round(totalViews * 0.18)),
      totalViewsLifetime: Math.round(totalViews * 4.2),
      avgUploadCadencePerMonth: Math.max(1, Math.min(12, parsed.videos.length)),
      returningViewersPct: 48,
      dailyMetrics: synthesizeDailyFromVideos(parsed.videos),
      videos: parsed.videos,
      trafficMix: [
        { source: 'Browse', sharePct: 46, avgCtrPct: 6.1, avgRetentionPct: 52 },
        { source: 'Search', sharePct: 24, avgCtrPct: 6.8, avgRetentionPct: 55 },
        { source: 'Suggested', sharePct: 20, avgCtrPct: 5.0, avgRetentionPct: 47 },
        { source: 'Shorts Feed', sharePct: 6, avgCtrPct: 4.5, avgRetentionPct: 79 },
        { source: 'External', sharePct: 4, avgCtrPct: 3.1, avgRetentionPct: 41 },
      ],
      monetization: {
        monthlyViews: Math.max(20_000, Math.round(totalViews / 2)),
        adSenseRpmUsd: rpmEst,
        sponsoredVideosPerMonth: 1,
        sponsorshipCpmUsd: 24,
        sponsorshipFillPct: 70,
        activeMembers: 120,
        avgMembershipUsd: 5,
        affiliateMonthlyUsd: 650,
        digitalProductConversionPct: 1.2,
        digitalProductPriceUsd: 39,
        monthlyLeads: 500,
      },
      auditActions: [],
      savedStrategies: [],
    };
    draftChannel.auditActions = generateDefaultAuditActions(draftChannel);
    onImportChannel(draftChannel);
    setCsvSuccess(`Created workspace "${chName}" from ${parsed.videos.length} videos.`);
  };

  const handleApiLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupBusy(true);
    try {
      const apiChannel = await fetchLiveYouTubeChannel(lookupHandle);
      onImportChannel(apiChannel);
      setLookupHandle('');
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Network error reaching YouTube lookup endpoint.');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedHandle = handle.trim().startsWith('@') ? handle.trim() : `@${handle.trim()}`;
    const parsedSubs = Number(subscribers);
    const parsedCadence = Number(cadence);
    const parsedRpm = Number(rpm);

    if (trimmedName.length < 2) {
      setManualError('Enter a channel name.');
      return;
    }
    if (trimmedHandle.length < 3) {
      setManualError('Enter a channel handle (e.g. @studiocraft).');
      return;
    }
    if (!Number.isFinite(parsedSubs) || parsedSubs <= 0) {
      setManualError('Subscribers must be a positive number.');
      return;
    }

    const estMonthlyViews = Math.max(20_000, Math.round(parsedSubs * 3.2));
    const initials = trimmedName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');

    const channel: CreatorChannel = {
      id: `manual-ch-${Date.now()}`,
      name: trimmedName,
      handle: trimmedHandle,
      creatorName: creatorName.trim() || trimmedName,
      niche: niche.trim() || 'General Creator',
      avatarInitials: initials || 'CH',
      source: 'Manual Entry',
      connectedAt: new Date().toISOString().slice(0, 10),
      lastSyncedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      subscribers: Math.round(parsedSubs),
      totalViewsLifetime: estMonthlyViews * 14,
      avgUploadCadencePerMonth: Number.isFinite(parsedCadence) && parsedCadence > 0 ? parsedCadence : 4,
      returningViewersPct: 46,
      dailyMetrics: synthesizeDailyFromVideos([
        {
          id: 'seed',
          title: 'Baseline',
          publishedAt: new Date().toISOString().slice(0, 10),
          format: 'Long-form',
          durationSec: 600,
          views: estMonthlyViews * 3,
          impressions: estMonthlyViews * 45,
          ctrPct: 5.5,
          avgViewDurationSec: 300,
          avgPctViewed: 50,
          watchHours: (estMonthlyViews * 3 * 300) / 3600,
          subscribersGained: Math.round(estMonthlyViews * 0.025),
          revenueUsd: (estMonthlyViews * 3 * (parsedRpm || 7.5)) / 1000,
          rpmUsd: parsedRpm || 7.5,
          returningViewerPct: 46,
          trafficSource: 'Browse',
          retentionCurve: [],
        },
      ]),
      videos: [],
      trafficMix: [
        { source: 'Browse', sharePct: 44, avgCtrPct: 5.6, avgRetentionPct: 49 },
        { source: 'Suggested', sharePct: 26, avgCtrPct: 4.9, avgRetentionPct: 46 },
        { source: 'Search', sharePct: 22, avgCtrPct: 6.2, avgRetentionPct: 54 },
        { source: 'External', sharePct: 8, avgCtrPct: 3.0, avgRetentionPct: 39 },
      ],
      monetization: {
        monthlyViews: estMonthlyViews,
        adSenseRpmUsd: Number.isFinite(parsedRpm) && parsedRpm > 0 ? parsedRpm : 7.5,
        sponsoredVideosPerMonth: 1,
        sponsorshipCpmUsd: 24,
        sponsorshipFillPct: 65,
        activeMembers: Math.round(parsedSubs * 0.002),
        avgMembershipUsd: 5,
        affiliateMonthlyUsd: Math.round(estMonthlyViews * 0.002),
        digitalProductConversionPct: 1.0,
        digitalProductPriceUsd: 40,
        monthlyLeads: Math.round(estMonthlyViews * 0.0015),
      },
      auditActions: [],
      savedStrategies: [],
    };
    channel.auditActions = generateDefaultAuditActions(channel);
    onImportChannel(channel);
    setName('');
    setHandle('');
    setCreatorName('');
    setNiche('');
    setSubscribers('');
    setManualError(null);
  };

  return (
    <div className="space-y-6">
      {/* Studio Editorial Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-lg border border-[#E4E7EC] bg-white overflow-hidden items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <p className="text-xs font-medium text-[#C42B27] mb-2">
            Frameward Creator Network
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#101828] [text-wrap:balance]">
            Connect YouTube Studio data for growth diagnostics and revenue planning
          </h1>
          <p className="mt-3 text-sm text-[#475467] leading-relaxed max-w-xl">
            Import your YouTube Studio Analytics CSV export directly to benchmark CTR, retention
            curves, traffic diversification, and multi-stream monetization — or onboard a new
            channel manually below.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-[#667085]">
            <span className="inline-flex items-center gap-1.5 text-[#101828] font-medium">
              <FileSpreadsheet className="h-4 w-4 text-[#C42B27]" aria-hidden="true" />
              Studio CSV Import Supported
            </span>
            <span aria-hidden="true">·</span>
            <span>Client-side parsing (exports stay in your browser)</span>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] bg-[#1E293B]">
          {!heroFailed && (
            <img
              src="/src/assets/images/video_thumb_studio_1798181733343.jpg"
              alt="Modern YouTube creator studio desk and camera setup"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="h-full w-full object-cover"
            />
          )}
        </div>
      </div>

      {/* Live API & CSV Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* YouTube Studio CSV Importer */}
        <section className="lg:col-span-7 rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#101828]">
                Import YouTube Studio CSV
              </h2>
              <p className="text-xs text-[#667085]">
                In YouTube Studio, open Analytics → Advanced Mode → Export current view (CSV).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleLoadSampleCsv}
                className="rounded border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] whitespace-nowrap cursor-pointer"
              >
                Load Sample
              </button>
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="inline-flex items-center gap-1 rounded border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Template
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="csv-ch-name" className="block text-xs font-medium text-[#344054] mb-1">
                Workspace Name (for new channel)
              </label>
              <input
                id="csv-ch-name"
                type="text"
                value={csvChannelName}
                onChange={(e) => setCsvChannelName(e.target.value)}
                placeholder="e.g. Aperture Lab Studio"
                className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
              />
            </div>

            <div>
              <label htmlFor="csv-file-input" className="block text-xs font-medium text-[#344054] mb-1">
                Upload .csv File
              </label>
              <label
                htmlFor="csv-file-input"
                className="flex items-center justify-center gap-2 rounded-md border border-dashed border-[#D0D5DD] bg-[#F9FAFB] px-3 py-2 text-xs font-medium text-[#344054] hover:border-[#C42B27] hover:text-[#101828] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Choose YouTube Studio CSV
                <input
                  id="csv-file-input"
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="csv-raw" className="block text-xs font-medium text-[#344054] mb-1">
              Or Paste CSV Contents
            </label>
            <textarea
              id="csv-raw"
              rows={5}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setCsvSuccess(null);
              }}
              placeholder="Video title,Video publish time,Duration,Views,Estimated revenue (USD),Impressions click-through rate (%)"
              className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 font-mono text-xs text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
            />
          </div>

          {csvWarnings.length > 0 && (
            <div className="text-xs text-[#92400E] space-y-1" role="alert">
              {csvWarnings.map((w, idx) => (
                <p key={idx}>{w}</p>
              ))}
            </div>
          )}

          {csvPreviewCount !== null && csvPreviewCount > 0 && !csvSuccess && (
            <p className="text-xs font-medium text-[#166534]">
              Ready to import {csvPreviewCount} parsed video row(s).
            </p>
          )}

          {csvSuccess && (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {csvSuccess}
            </p>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={!csvText.trim()}
              onClick={() => handleImportCsv('new')}
              className="rounded-md bg-[#C42B27] px-4 py-2 text-xs font-medium text-white hover:bg-[#A8231F] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Create New Channel Workspace
            </button>
            <button
              type="button"
              disabled={!csvText.trim()}
              onClick={() => handleImportCsv('merge')}
              className="rounded-md border border-[#D0D5DD] bg-white px-4 py-2 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Update Active ({activeChannelName})
            </button>
          </div>
        </section>

        {/* Right Column: Live API Lookup + Manual Add */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#475467]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#101828]">
                Live YouTube Channel Lookup
              </h2>
            </div>
            <p className="text-xs text-[#475467] leading-relaxed">
              {apiStatus?.message ?? 'Checking server YouTube Data API configuration...'}
            </p>

            {apiStatus?.configured && (
              <form onSubmit={handleApiLookup} className="flex gap-2 pt-1">
                <label htmlFor="yt-handle-lookup" className="sr-only">
                  YouTube Handle
                </label>
                <input
                  id="yt-handle-lookup"
                  type="text"
                  value={lookupHandle}
                  onChange={(e) => setLookupHandle(e.target.value)}
                  placeholder="@channelhandle"
                  className="flex-1 rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
                <button
                  type="submit"
                  disabled={lookupBusy}
                  className="rounded-md bg-[#101828] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D2939] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {lookupBusy ? 'Fetching...' : 'Connect'}
                </button>
              </form>
            )}
            {lookupError && (
              <p className="text-xs font-medium text-[#991B1B]" role="alert">
                {lookupError}
              </p>
            )}
          </section>

          <form
            onSubmit={handleManualSubmit}
            className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3"
            noValidate
          >
            <h2 className="font-display text-base font-semibold text-[#101828]">
              Add Creator Channel Manually
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ch-name" className="block text-xs font-medium text-[#344054] mb-1">
                  Channel Name
                </label>
                <input
                  id="ch-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Soundfield Workshop"
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
              </div>
              <div>
                <label htmlFor="ch-handle" className="block text-xs font-medium text-[#344054] mb-1">
                  Handle
                </label>
                <input
                  id="ch-handle"
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="@soundfield"
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
              </div>
              <div>
                <label htmlFor="ch-creator" className="block text-xs font-medium text-[#344054] mb-1">
                  Creator Name
                </label>
                <input
                  id="ch-creator"
                  type="text"
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="Jordan Lee"
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
              </div>
              <div>
                <label htmlFor="ch-niche" className="block text-xs font-medium text-[#344054] mb-1">
                  Niche
                </label>
                <input
                  id="ch-niche"
                  type="text"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Audio Production"
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
              </div>
              <div>
                <label htmlFor="ch-subs" className="block text-xs font-medium text-[#344054] mb-1">
                  Subscribers
                </label>
                <input
                  id="ch-subs"
                  type="number"
                  min="1"
                  value={subscribers}
                  onChange={(e) => setSubscribers(e.target.value)}
                  placeholder="75000"
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono tabular-nums text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
              </div>
              <div>
                <label htmlFor="ch-rpm" className="block text-xs font-medium text-[#344054] mb-1">
                  Est. RPM (USD)
                </label>
                <input
                  id="ch-rpm"
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={rpm}
                  onChange={(e) => setRpm(e.target.value)}
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono tabular-nums text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
              </div>
            </div>
            <div className="hidden">
              <input value={cadence} onChange={(e) => setCadence(e.target.value)} aria-hidden="true" />
            </div>
            {manualError && (
              <p className="text-xs font-medium text-[#991B1B]" role="alert">
                {manualError}
              </p>
            )}
            <button
              type="submit"
              className="w-full rounded-md bg-[#101828] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D2939] transition-colors cursor-pointer"
            >
              Add Channel to Workspace
            </button>
          </form>
        </div>
      </div>

      {/* Frameward Partnership Tiers */}
      <section className="rounded-lg border border-[#E4E7EC] bg-white p-5">
        <div className="mb-4">
          <h2 className="font-display text-lg font-semibold text-[#101828]">
            Frameward Advisory Partnerships
          </h2>
          <p className="text-xs text-[#667085]">
            Clear engagement tiers connecting analytics diagnostics to measurable channel revenue outcomes.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              name: 'For Independent Creators',
              tier: 'Quarterly Growth Audit',
              price: '$1,250 / quarter',
              mechanism: 'Full YouTube Studio CSV review, packaging tear-down, and 90-day retention roadmap.',
              limits: `${formatCompactNumber(50_000)}+ monthly views · 1 channel · 3 revision reviews`,
            },
            {
              name: 'For Scaling Channels',
              tier: 'Managed Optimization',
              price: '$3,400 / month',
              mechanism: 'Bi-weekly title/thumbnail testing, mid-roll pacing reviews, and sponsor CPM pricing.',
              limits: 'Up to 3 channels · Direct Slack analyst · Monthly revenue modeling',
            },
            {
              name: 'For Media Networks',
              tier: 'Portfolio Representation',
              price: 'Custom + rev share',
              mechanism: 'Cross-channel sponsor packaging, direct brand partnerships, and executive P&L reporting.',
              limits: '4+ channels · Dedicated sales desk · Quarterly board decks',
            },
          ].map((plan) => (
            <div
              key={plan.tier}
              className="border border-[#E4E7EC] rounded-lg p-4 flex flex-col justify-between bg-[#F9FAFB]/60"
            >
              <div>
                <p className="text-xs text-[#667085]">{plan.name}</p>
                <h3 className="mt-1 font-display text-base font-semibold text-[#101828]">
                  {plan.tier}
                </h3>
                <p className="mt-1 font-mono text-sm font-semibold text-[#C42B27] tabular-nums">
                  {plan.price}
                </p>
                <p className="mt-3 text-xs text-[#475467] leading-relaxed">{plan.mechanism}</p>
              </div>
              <p className="mt-4 pt-3 border-t border-[#E4E7EC] text-[11px] font-mono text-[#667085]">
                {plan.limits}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
