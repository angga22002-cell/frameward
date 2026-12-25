import type {
  ChannelEvaluation,
  ChannelSummary,
  CreatorChannel,
  VideoFormat,
  VideoMetric,
} from '../types/studio';
import { projectMonetization } from './analytics';

export interface FormatPerformanceRow {
  format: VideoFormat;
  count: number;
  totalViews: number;
  viewsSharePct: number;
  totalRevenueUsd: number;
  revenueSharePct: number;
  avgViewsPerVideo: number;
  avgCtrPct: number;
  avgRetentionPct: number;
  effectiveRpmUsd: number;
  verdict: string;
}

export interface VideoOutlierItem {
  video: VideoMetric;
  bucket: 'Breakout' | 'Packaging Fix' | 'Retention Fix' | 'Monitor';
  viewsVsMedianPct: number;
  reason: string;
}

export interface RevenueOpportunityItem {
  id: string;
  label: string;
  monthlyUpsideUsd: number;
  annualUpsideUsd: number;
  assumption: string;
}

export interface DeepChannelAnalysis {
  generatedAt: string;
  headline: string;
  summaryText: string;
  fastestWin: string;
  primaryRisk: string;
  medianViews: number;
  medianCtrPct: number;
  medianRetentionPct: number;
  optimalDurationLabel: string;
  formatRows: FormatPerformanceRow[];
  outliers: VideoOutlierItem[];
  opportunities: RevenueOpportunityItem[];
  totalMonthlyUpsideUsd: number;
  nonAdRevenueSharePct: number;
  adSenseDependencyRisk: 'Low' | 'Moderate' | 'High';
  dataConfidenceNote: string;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function safePct(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return Number(((part / total) * 100).toFixed(1));
}

function durationBand(sec: number): string {
  if (sec <= 65) return 'Short (<65s)';
  if (sec <= 600) return 'Mid (1–10 min)';
  if (sec <= 1080) return 'Core (10–18 min)';
  return 'Deep-dive (18+ min)';
}

export function analyzeChannelDeep(
  channel: CreatorChannel,
  evaluation: ChannelEvaluation,
  summary: ChannelSummary
): DeepChannelAnalysis {
  const videos = channel.videos;
  const totalViews = videos.reduce((s, v) => s + v.views, 0);
  const totalRev = videos.reduce((s, v) => s + v.revenueUsd, 0);

  const medianViews = Math.round(median(videos.map((v) => v.views)));
  const medianCtrPct = Number(median(videos.map((v) => v.ctrPct)).toFixed(2));
  const medianRetentionPct = Number(median(videos.map((v) => v.avgPctViewed)).toFixed(1));

  // Format breakdown
  const formats: VideoFormat[] = ['Long-form', 'Short', 'Live'];
  const formatRows: FormatPerformanceRow[] = formats
    .map((format) => {
      const pool = videos.filter((v) => v.format === format);
      if (pool.length === 0) return null;
      const fViews = pool.reduce((s, v) => s + v.views, 0);
      const fRev = pool.reduce((s, v) => s + v.revenueUsd, 0);
      const weightedCtr = fViews > 0 ? pool.reduce((s, v) => s + v.ctrPct * v.views, 0) / fViews : 0;
      const weightedRet = fViews > 0 ? pool.reduce((s, v) => s + v.avgPctViewed * v.views, 0) / fViews : 0;
      const effRpm = fViews > 0 ? (fRev * 1000) / fViews : 0;

      let verdict = 'Core catalog format';
      if (format === 'Short') {
        verdict = effRpm < 0.5 ? 'Discovery funnel; low direct RPM' : 'High-velocity reach';
      } else if (format === 'Live') {
        verdict = 'Deepest returning-viewer loyalty';
      } else if (effRpm >= 10) {
        verdict = 'Primary revenue & sponsor engine';
      }

      return {
        format,
        count: pool.length,
        totalViews: fViews,
        viewsSharePct: safePct(fViews, totalViews),
        totalRevenueUsd: Number(fRev.toFixed(2)),
        revenueSharePct: safePct(fRev, totalRev),
        avgViewsPerVideo: Math.round(fViews / pool.length),
        avgCtrPct: Number(weightedCtr.toFixed(2)),
        avgRetentionPct: Number(weightedRet.toFixed(1)),
        effectiveRpmUsd: Number(effRpm.toFixed(2)),
        verdict,
      };
    })
    .filter((row): row is FormatPerformanceRow => row !== null);

  // Optimal duration band by average revenue * retention efficiency
  const bands = new Map<string, { scoreSum: number; count: number }>();
  for (const v of videos) {
    const band = durationBand(v.durationSec);
    const prev = bands.get(band) ?? { scoreSum: 0, count: 0 };
    bands.set(band, {
      scoreSum: prev.scoreSum + v.views * (v.avgPctViewed / 100) * Math.max(1, v.rpmUsd),
      count: prev.count + 1,
    });
  }
  let optimalDurationLabel = 'Core (10–18 min)';
  let bestBandAvg = -1;
  bands.forEach((val, key) => {
    const avg = val.scoreSum / val.count;
    if (avg > bestBandAvg) {
      bestBandAvg = avg;
      optimalDurationLabel = key;
    }
  });

  // Video outlier matrix
  const outliers: VideoOutlierItem[] = videos
    .map((video): VideoOutlierItem => {
      const viewsVsMedianPct =
        medianViews > 0 ? Number((((video.views - medianViews) / medianViews) * 100).toFixed(0)) : 0;

      if (video.views >= medianViews * 1.15 && (video.ctrPct >= medianCtrPct || video.avgPctViewed >= medianRetentionPct)) {
        return {
          video,
          bucket: 'Breakout',
          viewsVsMedianPct,
          reason: `Outperforms median views by ${viewsVsMedianPct >= 0 ? '+' : ''}${viewsVsMedianPct}% — replicate angle and series structure.`,
        };
      }
      if (video.avgPctViewed >= medianRetentionPct && video.ctrPct < medianCtrPct) {
        return {
          video,
          bucket: 'Packaging Fix',
          viewsVsMedianPct,
          reason: `Strong retention (${video.avgPctViewed.toFixed(1)}%) held back by lower CTR (${video.ctrPct.toFixed(1)}% vs ${medianCtrPct.toFixed(1)}% median).`,
        };
      }
      if (video.ctrPct >= medianCtrPct && video.avgPctViewed < medianRetentionPct) {
        return {
          video,
          bucket: 'Retention Fix',
          viewsVsMedianPct,
          reason: `Packaging wins clicks (${video.ctrPct.toFixed(1)}% CTR), but retention lags median (${video.avgPctViewed.toFixed(1)}% vs ${medianRetentionPct.toFixed(1)}%).`,
        };
      }
      return {
        video,
        bucket: 'Monitor',
        viewsVsMedianPct,
        reason: 'Near or below catalog median on CTR and retention; test updated title framing or reposition in playlists.',
      };
    })
    .sort((a, b) => b.video.views - a.video.views);

  // Monetization & dependency risk
  const proj = projectMonetization(channel.monetization);
  const adSenseSharePct = proj.revenueShares[0]?.sharePct ?? 100;
  const nonAdRevenueSharePct = Number(Math.max(0, 100 - adSenseSharePct).toFixed(1));
  const adSenseDependencyRisk: 'Low' | 'Moderate' | 'High' =
    nonAdRevenueSharePct >= 50 ? 'Low' : nonAdRevenueSharePct >= 30 ? 'Moderate' : 'High';

  // Quantified monthly upside opportunities
  const monthlyViews = Math.max(0, channel.monetization.monthlyViews);
  const adSenseRpm = Math.max(0, channel.monetization.adSenseRpmUsd);

  // 1) Packaging CTR lift (+1.0 pt relative to current CTR ≈ 12-18% impressions->views gain capped at 25%)
  const currentCtr = Math.max(2.5, summary.avgCtrPct || 5.2);
  const ctrLiftRatio = Math.min(0.25, 1.0 / currentCtr);
  const ctrMonthlyUpside = Math.round(((monthlyViews * ctrLiftRatio) / 1000) * adSenseRpm);

  // 2) Retention + mid-roll placement (+5% watch-time depth unlocks ~10% better RPM on long-form)
  const retentionMonthlyUpside = Math.round((monthlyViews / 1000) * adSenseRpm * 0.11);

  // 3) Sponsor / Direct monetization uplift (fill rate to 90% and CPM bump of $4 or adding 1 sponsor slot if <3)
  const targetSlots = Math.max(channel.monetization.sponsoredVideosPerMonth, 2);
  const targetFill = Math.max(channel.monetization.sponsorshipFillPct, 90);
  const targetCpm = Math.max(channel.monetization.sponsorshipCpmUsd, 28) + 3;
  const improvedSponsor = projectMonetization({
    ...channel.monetization,
    sponsoredVideosPerMonth: targetSlots,
    sponsorshipFillPct: targetFill,
    sponsorshipCpmUsd: targetCpm,
  }).sponsorshipMonthlyUsd;
  const sponsorUpside = Math.max(0, Math.round(improvedSponsor - proj.sponsorshipMonthlyUsd));

  const opportunities: RevenueOpportunityItem[] = [
    {
      id: 'opp-ctr',
      label: 'Thumbnail & Title Packaging (+1.0 pt CTR)',
      monthlyUpsideUsd: ctrMonthlyUpside,
      annualUpsideUsd: ctrMonthlyUpside * 12,
      assumption: `Applies +${(ctrLiftRatio * 100).toFixed(0)}% view lift on ${monthlyViews.toLocaleString('en-US')} monthly views at $${adSenseRpm.toFixed(2)} RPM.`,
    },
    {
      id: 'opp-retention',
      label: 'Hook Pacing & Mid-Roll Density (+5% Retention)',
      monthlyUpsideUsd: retentionMonthlyUpside,
      annualUpsideUsd: retentionMonthlyUpside * 12,
      assumption: 'Estimates +11% AdSense yield from deeper session watch time and clean 8+ min mid-rolls.',
    },
    {
      id: 'opp-sponsor',
      label: 'Direct Sponsorship Pricing & Fill Optimization',
      monthlyUpsideUsd: sponsorUpside,
      annualUpsideUsd: sponsorUpside * 12,
      assumption: `Models ${targetSlots} sponsor slots/mo at ${targetFill}% fill rate and $${targetCpm} CPM.`,
    },
  ];

  const totalMonthlyUpsideUsd = opportunities.reduce((s, o) => s + o.monthlyUpsideUsd, 0);

  const packagingFixes = outliers.filter((o) => o.bucket === 'Packaging Fix');
  const retentionFixes = outliers.filter((o) => o.bucket === 'Retention Fix');
  const fastestWin =
    packagingFixes.length > 0
      ? `Refresh thumbnails/titles on "${packagingFixes[0].video.title}" — strong ${packagingFixes[0].video.avgPctViewed.toFixed(1)}% retention is under-monetized at ${packagingFixes[0].video.ctrPct.toFixed(1)}% CTR.`
      : retentionFixes.length > 0
      ? `Tighten the first 45 seconds on "${retentionFixes[0].video.title}" — high ${retentionFixes[0].video.ctrPct.toFixed(1)}% CTR already brings viewers in.`
      : `Double down on ${optimalDurationLabel} episodes and expand direct sponsor packaging to push effective RPM higher.`;

  const primaryRisk =
    adSenseDependencyRisk === 'High'
      ? `High AdSense dependency (${adSenseSharePct.toFixed(0)}% of modeled revenue). Algorithm or CPM dips directly impact cash flow.`
      : `Bottleneck sits in ${evaluation.primaryBottleneck}. Lifting it gives the highest composite growth return over the next 90 days.`;

  const headline =
    evaluation.overallScore >= 80
      ? `${channel.name} is scaling efficiently with ${totalMonthlyUpsideUsd > 0 ? `$${totalMonthlyUpsideUsd.toLocaleString('en-US')}/mo` : 'steady'} upside available`
      : evaluation.overallScore >= 60
      ? `${channel.name} shows healthy fundamentals with clear packaging and RPM upside`
      : `${channel.name} requires focused retention and monetization restructuring`;

  const trendPhrase =
    summary.viewsDeltaPct >= 0
      ? `up ${summary.viewsDeltaPct.toFixed(1)}%`
      : `down ${Math.abs(summary.viewsDeltaPct).toFixed(1)}%`;

  const summaryText = `Over the last ${summary.rangeDays} days, ${channel.name} generated ${summary.views.toLocaleString('en-US')} views (${trendPhrase} vs prior period) at ${summary.avgCtrPct.toFixed(1)}% weighted CTR and ${summary.avgRetentionPct.toFixed(1)}% average percentage viewed. Effective blended revenue reaches $${proj.effectiveRpmUsd.toFixed(2)} RPM with ${nonAdRevenueSharePct.toFixed(1)}% coming from non-ad streams (${adSenseDependencyRisk.toLowerCase()} AdSense dependency). Best-performing duration band is ${optimalDurationLabel}.`;

  const dataConfidenceNote =
    channel.source === 'YouTube API'
      ? 'Note: Views, thumbnails, durations, and subscriber counts are live public YouTube Data API values. Import your private YouTube Studio CSV export to replace baseline CTR, retention, and RPM estimates with exact Studio figures.'
      : channel.source === 'YouTube Studio CSV'
      ? 'Calculated directly from your imported YouTube Studio CSV video performance table.'
      : 'Calculated from current connected workspace analytics and baseline monetization model.';

  return {
    generatedAt: new Date().toISOString().slice(0, 10),
    headline,
    summaryText,
    fastestWin,
    primaryRisk,
    medianViews,
    medianCtrPct,
    medianRetentionPct,
    optimalDurationLabel,
    formatRows,
    outliers,
    opportunities,
    totalMonthlyUpsideUsd,
    nonAdRevenueSharePct,
    adSenseDependencyRisk,
    dataConfidenceNote,
  };
}
