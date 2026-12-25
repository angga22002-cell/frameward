import type { CreatorChannel, DailyMetric } from '../types/studio';
import { buildRetentionCurve, generateDefaultAuditActions } from './analytics';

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
    const wave = Math.sin(idx * 0.35) * 0.16 + (idx % 7 === 0 ? 0.25 : 0);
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

export async function fetchLiveYouTubeChannel(rawHandle: string): Promise<CreatorChannel> {
  const cleaned = rawHandle.trim();
  if (!cleaned) {
    throw new Error('Enter a YouTube channel handle such as @googledevelopers.');
  }

  const res = await fetch(`/api/youtube/channel?handle=${encodeURIComponent(cleaned)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not look up YouTube channel.');
  }

  const initials = String(data.name || 'YT')
    .split(/\s+/)
    .slice(0, 2)
    .map((w: string) => w[0]?.toUpperCase() || '')
    .join('');

  const liveVideos: CreatorChannel['videos'] = Array.isArray(data.videos)
    ? data.videos.map((v: {
        id: string;
        title: string;
        publishedAt: string;
        durationSec: number;
        views: number;
        thumbnailUrl?: string;
      }) => {
        const dur = Math.max(15, Number(v.durationSec || 600));
        const format = dur <= 65 ? 'Short' : 'Long-form';
        const views = Math.max(0, Number(v.views || 0));
        const avgPctViewed = format === 'Short' ? 78 : 49;
        const estRpm = format === 'Short' ? 0.2 : 6.5;
        const avd = Math.round((dur * avgPctViewed) / 100);
        const rev = Number(((views / 1000) * estRpm).toFixed(2));
        return {
          id: `yt-vid-${v.id}`,
          title: v.title,
          publishedAt: v.publishedAt,
          format,
          durationSec: dur,
          views,
          impressions: Math.round(views * 10),
          ctrPct: 5.5,
          avgViewDurationSec: avd,
          avgPctViewed,
          watchHours: Number(((views * avd) / 3600).toFixed(1)),
          subscribersGained: Math.round(views * 0.008),
          revenueUsd: rev,
          rpmUsd: estRpm,
          returningViewerPct: 48,
          thumbnailUrl: v.thumbnailUrl || undefined,
          trafficSource: format === 'Short' ? 'Shorts Feed' : 'Browse',
          retentionCurve: buildRetentionCurve(avgPctViewed, format),
        };
      })
    : [];

  const totalLiveViews = liveVideos.reduce((s, v) => s + v.views, 0);
  const channel: CreatorChannel = {
    id: `yt-${data.id}`,
    name: data.name,
    handle: data.handle,
    creatorName: data.name,
    niche: 'Public YouTube API',
    avatarUrl: data.thumbnailUrl || undefined,
    avatarInitials: initials || 'YT',
    source: 'YouTube API',
    connectedAt: new Date().toISOString().slice(0, 10),
    lastSyncedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    subscribers: Number(data.subscribers || 0),
    totalViewsLifetime: Number(data.totalViewsLifetime || 0),
    avgUploadCadencePerMonth: Math.max(1, Math.min(12, Math.round(liveVideos.length / 2) || 4)),
    returningViewersPct: 49,
    dailyMetrics: synthesizeDailyFromVideos(liveVideos),
    videos: liveVideos,
    trafficMix: [
      { source: 'Browse', sharePct: 45, avgCtrPct: 5.9, avgRetentionPct: 50 },
      { source: 'Suggested', sharePct: 27, avgCtrPct: 5.0, avgRetentionPct: 46 },
      { source: 'Search', sharePct: 20, avgCtrPct: 6.4, avgRetentionPct: 53 },
      { source: 'External', sharePct: 8, avgCtrPct: 3.2, avgRetentionPct: 40 },
    ],
    monetization: {
      monthlyViews: Math.max(25_000, Math.round((totalLiveViews || Number(data.totalViewsLifetime || 0) / 36) * 0.6)),
      adSenseRpmUsd: 6.5,
      sponsoredVideosPerMonth: 2,
      sponsorshipCpmUsd: 26,
      sponsorshipFillPct: 75,
      activeMembers: Math.round(Number(data.subscribers || 0) * 0.002),
      avgMembershipUsd: 5,
      affiliateMonthlyUsd: 900,
      digitalProductConversionPct: 1.5,
      digitalProductPriceUsd: 49,
      monthlyLeads: 800,
    },
    auditActions: [],
    savedStrategies: [],
  };

  channel.auditActions = generateDefaultAuditActions(channel);
  return channel;
}
