import type {
  AuditActionItem,
  ChannelEvaluation,
  ChannelSummary,
  CreatorChannel,
  DailyMetric,
  DateRangeDays,
  EvaluationPillar,
  MonetizationBaseline,
  MonetizationProjection,
  PillarStatus,
  VideoFormat,
  VideoMetric,
  VideoRetentionPoint,
} from '../types/studio';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function safeDivide(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return numerator / denominator;
}

function percentDelta(current: number, previous: number): number {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export function statusFromScore(score: number): PillarStatus {
  if (score >= 78) return 'Strong';
  if (score >= 58) return 'Developing';
  return 'Needs Focus';
}

export function computeChannelSummary(
  channel: CreatorChannel,
  rangeDays: DateRangeDays
): ChannelSummary {
  const sorted = [...channel.dailyMetrics].sort((a, b) => a.date.localeCompare(b.date));
  const currentSlice = sorted.slice(-rangeDays);
  const prevSlice = sorted.slice(Math.max(0, sorted.length - rangeDays * 2), Math.max(0, sorted.length - rangeDays));

  const aggregate = (rows: DailyMetric[]) => {
    const views = rows.reduce((sum, r) => sum + r.views, 0);
    const watchHours = rows.reduce((sum, r) => sum + r.watchHours, 0);
    const subscribersGained = rows.reduce((sum, r) => sum + r.subscribersGained, 0);
    const revenueUsd = rows.reduce((sum, r) => sum + r.revenueUsd, 0);
    const impressions = rows.reduce((sum, r) => sum + r.impressions, 0);
    const weightedCtr = impressions > 0
      ? rows.reduce((sum, r) => sum + r.ctrPct * r.impressions, 0) / impressions
      : 0;
    const rpmUsd = safeDivide(revenueUsd * 1000, views);
    return { views, watchHours, subscribersGained, revenueUsd, impressions, weightedCtr, rpmUsd };
  };

  const cur = aggregate(currentSlice);
  const prev = aggregate(prevSlice.length > 0 ? prevSlice : currentSlice);

  const totalVideoViews = channel.videos.reduce((sum, v) => sum + v.views, 0);
  const avgRetentionPct = totalVideoViews > 0
    ? Number(
        (
          channel.videos.reduce((sum, v) => sum + v.avgPctViewed * v.views, 0) /
          totalVideoViews
        ).toFixed(1)
      )
    : 0;

  return {
    rangeDays,
    views: Math.round(cur.views),
    viewsDeltaPct: prevSlice.length > 0 ? percentDelta(cur.views, prev.views) : 0,
    watchHours: Math.round(cur.watchHours),
    watchHoursDeltaPct: prevSlice.length > 0 ? percentDelta(cur.watchHours, prev.watchHours) : 0,
    subscribersGained: Math.round(cur.subscribersGained),
    subscribersDeltaPct:
      prevSlice.length > 0 ? percentDelta(cur.subscribersGained, prev.subscribersGained) : 0,
    revenueUsd: Number(cur.revenueUsd.toFixed(2)),
    revenueDeltaPct: prevSlice.length > 0 ? percentDelta(cur.revenueUsd, prev.revenueUsd) : 0,
    rpmUsd: Number(cur.rpmUsd.toFixed(2)),
    rpmDeltaPct: prevSlice.length > 0 ? percentDelta(cur.rpmUsd, prev.rpmUsd) : 0,
    avgCtrPct: Number(cur.weightedCtr.toFixed(2)),
    ctrDeltaPts:
      prevSlice.length > 0 ? Number((cur.weightedCtr - prev.weightedCtr).toFixed(2)) : 0,
    avgRetentionPct,
    impressions: Math.round(cur.impressions),
    filteredSeries: currentSlice,
  };
}

export function evaluateChannelHealth(channel: CreatorChannel): ChannelEvaluation {
  const summary90 = computeChannelSummary(channel, 90);
  const longFormVideos = channel.videos.filter((v) => v.format === 'Long-form');
  const pool = longFormVideos.length > 0 ? longFormVideos : channel.videos;
  const totalViews = pool.reduce((sum, v) => sum + v.views, 0);

  const weightedCtr =
    summary90.avgCtrPct ||
    (totalViews > 0 ? pool.reduce((sum, v) => sum + v.ctrPct * v.views, 0) / totalViews : 0);

  const weightedRetention =
    totalViews > 0
      ? pool.reduce((sum, v) => sum + v.avgPctViewed * v.views, 0) / totalViews
      : 0;

  const avgDurationSec =
    pool.length > 0 ? pool.reduce((sum, v) => sum + v.durationSec, 0) / pool.length : 0;

  // Packaging & CTR (benchmark: 6.5% strong)
  const packagingScore = Math.round(clamp((weightedCtr / 7.5) * 100, 15, 100));

  // Retention & Pacing (long-form 55%+ is strong; adjusted modestly for longer videos)
  const retentionBenchmark = avgDurationSec > 900 ? 48 : avgDurationSec > 480 ? 52 : 62;
  const retentionScore = Math.round(clamp((weightedRetention / retentionBenchmark) * 88, 15, 100));

  // Distribution Mix (balanced Browse + Suggested + Search outperforms over-reliance on External/one channel)
  const maxSourceShare = channel.trafficMix.reduce((m, t) => Math.max(m, t.sharePct), 0);
  const organicBrowseSuggested = channel.trafficMix
    .filter((t) => t.source === 'Browse' || t.source === 'Suggested' || t.source === 'Search')
    .reduce((sum, t) => sum + t.sharePct, 0);
  const concentrationPenalty = maxSourceShare > 65 ? (maxSourceShare - 65) * 1.1 : 0;
  const distributionScore = Math.round(clamp(organicBrowseSuggested - concentrationPenalty + 12, 20, 100));

  // Upload Consistency (target 4+ long-form/core uploads/month)
  const consistencyScore = Math.round(clamp((channel.avgUploadCadencePerMonth / 5.5) * 95, 20, 100));

  // Audience Return (benchmark 50%+ returning viewers)
  const audienceReturnScore = Math.round(clamp((channel.returningViewersPct / 58) * 94, 18, 100));

  // Monetization Efficiency (effective RPM compared to $12 multi-stream benchmark)
  const proj = projectMonetization(channel.monetization);
  const monetizationScore = Math.round(clamp((proj.effectiveRpmUsd / 16) * 92, 18, 100));

  const pillars: EvaluationPillar[] = [
    {
      id: 'packaging',
      label: 'Packaging & CTR',
      weightPct: 20,
      score: packagingScore,
      status: statusFromScore(packagingScore),
      metricSummary: `${weightedCtr.toFixed(1)}% weighted CTR`,
      benchmarkSummary: 'Target 6.0%–7.5% on Browse traffic',
      diagnosis:
        packagingScore >= 78
          ? 'Titles and thumbnails consistently earn high click intent from home-feed impressions.'
          : packagingScore >= 58
          ? 'Solid click baseline, though outlier packaging tests can lift Browse reach.'
          : 'Impressions under-convert. Simplify thumbnail focal points and tighten title curiosity.',
    },
    {
      id: 'retention',
      label: 'Retention & Pacing',
      weightPct: 25,
      score: retentionScore,
      status: statusFromScore(retentionScore),
      metricSummary: `${weightedRetention.toFixed(1)}% avg viewed`,
      benchmarkSummary: `Target ${retentionBenchmark}%+ for ${Math.round(avgDurationSec / 60)}m avg length`,
      diagnosis:
        retentionScore >= 78
          ? 'Hook execution and mid-video chapter pacing keep viewers well past average drop points.'
          : retentionScore >= 58
          ? 'Viewers stay through core segments; tightening the first 45 seconds yields the fastest lift.'
          : 'Steep early drop-off suggests intro promises and visual pacing lag the thumbnail hook.',
    },
    {
      id: 'distribution',
      label: 'Traffic Diversification',
      weightPct: 15,
      score: distributionScore,
      status: statusFromScore(distributionScore),
      metricSummary: `${organicBrowseSuggested.toFixed(0)}% organic discovery`,
      benchmarkSummary: 'Balanced Browse, Suggested & Search (<65% max)',
      diagnosis:
        distributionScore >= 78
          ? 'Healthy balance across Browse, Suggested, and evergreen Search stabilizes weekly views.'
          : 'Discovery leans heavily on one traffic source; add search-indexed follow-ups and end-screen loops.',
    },
    {
      id: 'consistency',
      label: 'Publishing Cadence',
      weightPct: 10,
      score: consistencyScore,
      status: statusFromScore(consistencyScore),
      metricSummary: `${channel.avgUploadCadencePerMonth.toFixed(1)} uploads / mo`,
      benchmarkSummary: 'Target 4.0–6.0 core uploads / month',
      diagnosis:
        consistencyScore >= 78
          ? 'Consistent upload rhythm sustains session frequency and sponsor inventory predictability.'
          : 'Irregular release cadence creates viewer cooling periods between flagship uploads.',
    },
    {
      id: 'audience',
      label: 'Audience Return',
      weightPct: 10,
      score: audienceReturnScore,
      status: statusFromScore(audienceReturnScore),
      metricSummary: `${channel.returningViewersPct.toFixed(0)}% returning viewers`,
      benchmarkSummary: 'Target 48%–58% returning share',
      diagnosis:
        audienceReturnScore >= 78
          ? 'Repeat viewers anchor launch-day velocity and improve sponsorship retention rates.'
          : 'New-viewer acquisition is strong, but series formats and community prompts should raise return share.',
    },
    {
      id: 'monetization',
      label: 'Monetization Yield',
      weightPct: 20,
      score: monetizationScore,
      status: statusFromScore(monetizationScore),
      metricSummary: `$${proj.effectiveRpmUsd.toFixed(2)} effective RPM`,
      benchmarkSummary: 'Target $14–$18 blended RPM (all streams)',
      diagnosis:
        monetizationScore >= 78
          ? 'Diversified revenue across AdSense, brand deals, and direct offers outperforms ad-only peers.'
          : 'Over-reliance on AdSense leaves high-intent viewer revenue uncaptured. Expand direct sponsorships.',
    },
  ];

  const overallScore = Math.round(
    pillars.reduce((sum, p) => sum + (p.score * p.weightPct) / 100, 0)
  );

  const sortedByScore = [...pillars].sort((a, b) => b.score - a.score);

  return {
    overallScore,
    overallStatus: statusFromScore(overallScore),
    pillars,
    topStrength: sortedByScore[0]?.label ?? 'Packaging & CTR',
    primaryBottleneck: sortedByScore[sortedByScore.length - 1]?.label ?? 'Monetization Yield',
  };
}

export function generateDefaultAuditActions(channel: CreatorChannel): AuditActionItem[] {
  const evalResult = evaluateChannelHealth(channel);
  const weakPillars = [...evalResult.pillars].sort((a, b) => a.score - b.score).slice(0, 3);
  const today = new Date().toISOString().slice(0, 10);

  return weakPillars.map((pillar, idx) => ({
    id: `auto-${channel.id}-${pillar.id}`,
    pillarId: pillar.id,
    title: `Improve ${pillar.label}`,
    rationale: pillar.diagnosis,
    expectedImpact: idx === 0 ? '+12% to +18% composite lift' : '+6% to +10% pillar lift',
    priority: pillar.score < 60 ? 'High' : idx === 0 ? 'High' : 'Medium',
    status: 'Open',
    createdAt: today,
  }));
}

export function projectMonetization(inputs: MonetizationBaseline): MonetizationProjection {
  const views = Math.max(0, inputs.monthlyViews);
  const adSenseMonthlyUsd = (views / 1000) * Math.max(0, inputs.adSenseRpmUsd);

  // Average sponsor read views conservatively estimated at 45% of monthly catalog views split across active sponsor slots
  const avgViewsPerSponsorSlot =
    inputs.sponsoredVideosPerMonth > 0 ? (views * 0.45) / Math.max(1, inputs.sponsoredVideosPerMonth) : 0;
  const sponsorFillRatio = clamp(inputs.sponsorshipFillPct, 0, 100) / 100;
  const sponsorshipMonthlyUsd =
    Math.max(0, inputs.sponsoredVideosPerMonth) *
    sponsorFillRatio *
    (avgViewsPerSponsorSlot / 1000) *
    Math.max(0, inputs.sponsorshipCpmUsd);

  const membershipMonthlyUsd =
    Math.max(0, inputs.activeMembers) * Math.max(0, inputs.avgMembershipUsd);

  const affiliateMonthlyUsd = Math.max(0, inputs.affiliateMonthlyUsd);

  const digitalProductMonthlyUsd =
    Math.max(0, inputs.monthlyLeads) *
    (clamp(inputs.digitalProductConversionPct, 0, 100) / 100) *
    Math.max(0, inputs.digitalProductPriceUsd);

  const totalMonthlyUsd =
    adSenseMonthlyUsd +
    sponsorshipMonthlyUsd +
    membershipMonthlyUsd +
    affiliateMonthlyUsd +
    digitalProductMonthlyUsd;

  const totalAnnualUsd = totalMonthlyUsd * 12;
  const effectiveRpmUsd = safeDivide(totalMonthlyUsd * 1000, views);

  const rawShares = [
    { key: 'adsense', label: 'AdSense', monthlyUsd: adSenseMonthlyUsd, color: '#101828' },
    { key: 'sponsorships', label: 'Sponsorships', monthlyUsd: sponsorshipMonthlyUsd, color: '#C42B27' },
    { key: 'memberships', label: 'Memberships', monthlyUsd: membershipMonthlyUsd, color: '#334155' },
    { key: 'affiliate', label: 'Affiliates', monthlyUsd: affiliateMonthlyUsd, color: '#64748B' },
    { key: 'products', label: 'Direct Products', monthlyUsd: digitalProductMonthlyUsd, color: '#94A3B8' },
  ];

  return {
    adSenseMonthlyUsd: Number(adSenseMonthlyUsd.toFixed(2)),
    sponsorshipMonthlyUsd: Number(sponsorshipMonthlyUsd.toFixed(2)),
    membershipMonthlyUsd: Number(membershipMonthlyUsd.toFixed(2)),
    affiliateMonthlyUsd: Number(affiliateMonthlyUsd.toFixed(2)),
    digitalProductMonthlyUsd: Number(digitalProductMonthlyUsd.toFixed(2)),
    totalMonthlyUsd: Number(totalMonthlyUsd.toFixed(2)),
    totalAnnualUsd: Number(totalAnnualUsd.toFixed(2)),
    effectiveRpmUsd: Number(effectiveRpmUsd.toFixed(2)),
    revenueShares: rawShares.map((item) => ({
      ...item,
      monthlyUsd: Number(item.monthlyUsd.toFixed(2)),
      sharePct: totalMonthlyUsd > 0 ? Number(((item.monthlyUsd / totalMonthlyUsd) * 100).toFixed(1)) : 0,
    })),
  };
}

export function buildRetentionCurve(avgPctViewed: number, format: VideoFormat): VideoRetentionPoint[] {
  const base = clamp(avgPctViewed, 12, 95);
  if (format === 'Short') {
    return [
      { pct: 0, retainedPct: 100 },
      { pct: 10, retainedPct: Math.round(clamp(base + 22, 40, 99)) },
      { pct: 25, retainedPct: Math.round(clamp(base + 14, 30, 96)) },
      { pct: 50, retainedPct: Math.round(clamp(base + 2, 20, 92)) },
      { pct: 75, retainedPct: Math.round(clamp(base - 8, 12, 86)) },
      { pct: 100, retainedPct: Math.round(clamp(base - 15, 8, 80)) },
    ];
  }
  return [
    { pct: 0, retainedPct: 100 },
    { pct: 5, retainedPct: Math.round(clamp(base + 29, 52, 94)) },
    { pct: 15, retainedPct: Math.round(clamp(base + 18, 40, 86)) },
    { pct: 30, retainedPct: Math.round(clamp(base + 9, 30, 78)) },
    { pct: 50, retainedPct: Math.round(clamp(base, 22, 72)) },
    { pct: 70, retainedPct: Math.round(clamp(base - 7, 16, 65)) },
    { pct: 85, retainedPct: Math.round(clamp(base - 13, 12, 58)) },
    { pct: 100, retainedPct: Math.round(clamp(base - 19, 8, 50)) },
  ];
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseNumeric(value: string | undefined): number {
  if (!value) return 0;
  const cleaned = value.replace(/[$,%\s,]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseDurationToSeconds(value: string | undefined): number {
  if (!value) return 0;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.round(Number(trimmed));
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

export interface CsvParseResult {
  videos: VideoMetric[];
  warnings: string[];
}

export function parseYouTubeStudioCsv(csvText: string): CsvParseResult {
  const warnings: string[] = [];
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return { videos: [], warnings: ['CSV file must contain a header row and at least one data row.'] };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.findIndex((h) => h.includes(c));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const titleIdx = findCol(['video title', 'title', 'content']);
  const dateIdx = findCol(['publish', 'date', 'time']);
  const durationIdx = findCol(['duration', 'length']);
  const viewsIdx = findCol(['views']);
  const watchHoursIdx = findCol(['watch time', 'watch hours']);
  const subsIdx = findCol(['subscribers']);
  const revIdx = findCol(['estimated revenue', 'revenue']);
  const impIdx = findCol(['impressions']);
  const ctrIdx = findCol(['click-through rate', 'ctr']);
  const avdIdx = findCol(['average view duration', 'avd']);
  const apvIdx = findCol(['average percentage viewed', 'retention', 'percentage viewed']);
  const rpmIdx = findCol(['rpm']);

  if (titleIdx === -1) {
    warnings.push('No "Video title" column found; defaulting to row index titles.');
  }
  if (viewsIdx === -1) {
    return {
      videos: [],
      warnings: ['Required "Views" column not found in YouTube Studio CSV header.'],
    };
  }

  const videos: VideoMetric[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = splitCsvLine(lines[i]);
    const rawTitle = titleIdx >= 0 ? row[titleIdx] : `Imported Video ${i}`;
    if (!rawTitle || rawTitle.toLowerCase() === 'total') continue;

    const views = Math.max(0, Math.round(parseNumeric(row[viewsIdx])));
    const impressions =
      impIdx >= 0 ? Math.max(0, Math.round(parseNumeric(row[impIdx]))) : Math.round(views * 11);
    const ctrPct = ctrIdx >= 0 ? clamp(parseNumeric(row[ctrIdx]), 0, 100) : 4.8;
    const durationSec = durationIdx >= 0 ? parseDurationToSeconds(row[durationIdx]) || 540 : 540;
    const avgViewDurationSec =
      avdIdx >= 0 ? parseDurationToSeconds(row[avdIdx]) || Math.round(durationSec * 0.45) : Math.round(durationSec * 0.45);
    const avgPctViewed =
      apvIdx >= 0
        ? clamp(parseNumeric(row[apvIdx]), 0, 100)
        : durationSec > 0
        ? clamp((avgViewDurationSec / durationSec) * 100, 0, 100)
        : 45;
    const watchHours =
      watchHoursIdx >= 0
        ? Math.max(0, parseNumeric(row[watchHoursIdx]))
        : Number(((views * avgViewDurationSec) / 3600).toFixed(1));
    const revenueUsd = revIdx >= 0 ? Math.max(0, parseNumeric(row[revIdx])) : 0;
    const rpmUsd =
      rpmIdx >= 0 && parseNumeric(row[rpmIdx]) > 0
        ? parseNumeric(row[rpmIdx])
        : Number(safeDivide(revenueUsd * 1000, views).toFixed(2));
    const subscribersGained = subsIdx >= 0 ? Math.round(parseNumeric(row[subsIdx])) : Math.round(views * 0.008);
    const format: VideoFormat = durationSec > 0 && durationSec <= 65 ? 'Short' : 'Long-form';
    const rawDate = dateIdx >= 0 ? row[dateIdx] : '';
    const parsedDate = rawDate && !Number.isNaN(Date.parse(rawDate))
      ? new Date(rawDate).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    videos.push({
      id: `csv-${Date.now()}-${i}`,
      title: rawTitle,
      publishedAt: parsedDate,
      format,
      durationSec,
      views,
      impressions,
      ctrPct: Number(ctrPct.toFixed(2)),
      avgViewDurationSec,
      avgPctViewed: Number(avgPctViewed.toFixed(1)),
      watchHours: Number(watchHours.toFixed(1)),
      subscribersGained,
      revenueUsd: Number(revenueUsd.toFixed(2)),
      rpmUsd: Number(rpmUsd.toFixed(2)),
      returningViewerPct: 44,
      trafficSource: format === 'Short' ? 'Shorts Feed' : 'Browse',
      retentionCurve: buildRetentionCurve(avgPctViewed, format),
    });
  }

  if (videos.length === 0) {
    warnings.push('No video rows could be parsed from the provided CSV.');
  }

  return { videos, warnings };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportChannelReportCsv(channel: CreatorChannel, evaluation: ChannelEvaluation): string {
  const lines: string[] = [
    ['Section', 'Metric', 'Value', 'Benchmark / Status'].map(escapeCsvCell).join(','),
    ['Channel', 'Name', channel.name, channel.handle].map(escapeCsvCell).join(','),
    ['Channel', 'Subscribers', channel.subscribers, channel.source].map(escapeCsvCell).join(','),
    ['Evaluation', 'Composite Score', evaluation.overallScore, evaluation.overallStatus]
      .map(escapeCsvCell)
      .join(','),
  ];

  for (const pillar of evaluation.pillars) {
    lines.push(
      ['Pillar', pillar.label, `${pillar.score}/100`, `${pillar.metricSummary} (${pillar.status})`]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  lines.push('');
  lines.push(
    ['Video Title', 'Published', 'Format', 'Views', 'Impressions', 'CTR (%)', 'Avg Viewed (%)', 'Revenue (USD)', 'RPM (USD)']
      .map(escapeCsvCell)
      .join(',')
  );

  for (const v of channel.videos) {
    lines.push(
      [
        v.title,
        v.publishedAt,
        v.format,
        v.views,
        v.impressions,
        v.ctrPct,
        v.avgPctViewed,
        v.revenueUsd,
        v.rpmUsd,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\n');
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return Math.round(value).toLocaleString('en-US');
}

export function formatCurrency(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}
