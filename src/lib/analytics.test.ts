import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeChannelSummary,
  evaluateChannelHealth,
  exportChannelReportCsv,
  formatCompactNumber,
  formatDuration,
  parseYouTubeStudioCsv,
  projectMonetization,
} from './analytics';
import type { CreatorChannel, MonetizationBaseline } from '../types/studio';

const baseMonetization: MonetizationBaseline = {
  monthlyViews: 500_000,
  adSenseRpmUsd: 6,
  sponsoredVideosPerMonth: 2,
  sponsorshipCpmUsd: 25,
  sponsorshipFillPct: 80,
  activeMembers: 400,
  avgMembershipUsd: 5,
  affiliateMonthlyUsd: 1200,
  digitalProductConversionPct: 2,
  digitalProductPriceUsd: 50,
  monthlyLeads: 1000,
};

function makeChannel(): CreatorChannel {
  const dailyMetrics = Array.from({ length: 60 }, (_, idx) => {
    const day = new Date(Date.UTC(2026, 9, 1 + idx));
    const isSecondHalf = idx >= 30;
    return {
      date: day.toISOString().slice(0, 10),
      views: isSecondHalf ? 2000 : 1000,
      watchHours: isSecondHalf ? 200 : 100,
      subscribersGained: isSecondHalf ? 20 : 10,
      revenueUsd: isSecondHalf ? 20 : 10,
      impressions: isSecondHalf ? 20000 : 10000,
      ctrPct: isSecondHalf ? 6 : 4,
    };
  });

  return {
    id: 'test-channel',
    name: 'Test Studio',
    handle: '@teststudio',
    creatorName: 'Alex Rivera',
    niche: 'Technology',
    avatarInitials: 'AR',
    source: 'Managed Partner',
    connectedAt: '2026-01-01',
    lastSyncedAt: '2026-12-01',
    subscribers: 50_000,
    totalViewsLifetime: 1_200_000,
    avgUploadCadencePerMonth: 4.5,
    returningViewersPct: 52,
    dailyMetrics,
    videos: [
      {
        id: 'v1',
        title: 'Bench, Tests & Results',
        publishedAt: '2026-11-20',
        format: 'Long-form',
        durationSec: 600,
        views: 100_000,
        impressions: 1_400_000,
        ctrPct: 6.4,
        avgViewDurationSec: 320,
        avgPctViewed: 53.3,
        watchHours: 8889,
        subscribersGained: 1400,
        revenueUsd: 820,
        rpmUsd: 8.2,
        returningViewerPct: 51,
        trafficSource: 'Browse',
        retentionCurve: [
          { pct: 0, retainedPct: 100 },
          { pct: 50, retainedPct: 54 },
          { pct: 100, retainedPct: 35 },
        ],
      },
    ],
    trafficMix: [
      { source: 'Browse', sharePct: 45, avgCtrPct: 6.8, avgRetentionPct: 54 },
      { source: 'Suggested', sharePct: 28, avgCtrPct: 5.2, avgRetentionPct: 49 },
      { source: 'Search', sharePct: 20, avgCtrPct: 7.1, avgRetentionPct: 58 },
      { source: 'External', sharePct: 7, avgCtrPct: 3.1, avgRetentionPct: 41 },
    ],
    monetization: baseMonetization,
    auditActions: [],
    savedStrategies: [],
  };
}

test('computeChannelSummary computes period aggregates and deltas accurately', () => {
  const ch = makeChannel();
  const summary30 = computeChannelSummary(ch, 30);

  assert.equal(summary30.views, 60_000);
  assert.equal(summary30.viewsDeltaPct, 100);
  assert.equal(summary30.watchHours, 6_000);
  assert.equal(summary30.revenueUsd, 600);
  assert.equal(summary30.rpmUsd, 10);
  assert.equal(summary30.avgCtrPct, 6);
  assert.equal(summary30.ctrDeltaPts, 2);
});

test('evaluateChannelHealth returns bounded weighted scores across six pillars', () => {
  const ch = makeChannel();
  const result = evaluateChannelHealth(ch);

  assert.equal(result.pillars.length, 6);
  assert.ok(result.overallScore >= 0 && result.overallScore <= 100);
  const weightSum = result.pillars.reduce((acc, p) => acc + p.weightPct, 0);
  assert.equal(weightSum, 100);
});

test('projectMonetization calculates stream revenues and shares safely', () => {
  const proj = projectMonetization(baseMonetization);
  assert.equal(proj.adSenseMonthlyUsd, 3000);
  // 2 * 0.8 * ((500000 * 0.45 / 2) / 1000) * 25 = 4500
  assert.equal(proj.sponsorshipMonthlyUsd, 4500);
  assert.equal(proj.membershipMonthlyUsd, 2000);
  assert.equal(proj.affiliateMonthlyUsd, 1200);
  assert.equal(proj.digitalProductMonthlyUsd, 1000);
  assert.equal(proj.totalMonthlyUsd, 11700);
  assert.equal(proj.totalAnnualUsd, 140400);
  assert.equal(proj.effectiveRpmUsd, 23.4);

  const zero = projectMonetization({ ...baseMonetization, monthlyViews: 0, activeMembers: 0, affiliateMonthlyUsd: 0, monthlyLeads: 0 });
  assert.equal(zero.effectiveRpmUsd, 0);
  assert.equal(zero.totalMonthlyUsd, 0);
});

test('parseYouTubeStudioCsv parses quoted titles, totals skipping, and durations', () => {
  const csv = [
    'Content,Video title,Video publish time,Duration,Views,Watch time (hours),Subscribers,Estimated revenue (USD),Impressions,Impressions click-through rate (%),Average view duration,Average percentage viewed (%)',
    'Total,,,,150000,12000,2000,1400,1800000,6.2,05:10,49.5',
    'abc,"Camera Test, Part 1",2026-11-12,10:00,100000,8200.5,1400,980.25,1200000,6.8,05:24,54.0',
    'def,Short Hook Tip,2026-11-14,00:48,50000,450.2,600,12.50,400000,5.0,00:41,85.4',
  ].join('\n');

  const { videos, warnings } = parseYouTubeStudioCsv(csv);
  assert.equal(warnings.length, 0);
  assert.equal(videos.length, 2);
  assert.equal(videos[0].title, 'Camera Test, Part 1');
  assert.equal(videos[0].format, 'Long-form');
  assert.equal(videos[0].views, 100_000);
  assert.equal(videos[0].ctrPct, 6.8);
  assert.equal(videos[1].format, 'Short');
  assert.equal(videos[1].avgViewDurationSec, 41);
});

test('exportChannelReportCsv escapes commas properly', () => {
  const ch = makeChannel();
  const evaluation = evaluateChannelHealth(ch);
  const csv = exportChannelReportCsv(ch, evaluation);
  assert.ok(csv.includes('"Bench, Tests & Results"'));
  assert.ok(csv.includes('Composite Score'));
});

test('formatting helpers format numbers and durations cleanly', () => {
  assert.equal(formatCompactNumber(1_250_000), '1.3M');
  assert.equal(formatCompactNumber(42_600), '42.6K');
  assert.equal(formatDuration(3665), '1:01:05');
  assert.equal(formatDuration(324), '5:24');
});
