export type DateRangeDays = 30 | 90 | 365;

export type VideoFormat = 'Long-form' | 'Short' | 'Live';

export type NavSection =
  | 'overview'
  | 'videos'
  | 'evaluation'
  | 'redaksi'
  | 'content'
  | 'monetization'
  | 'connect';

export type ActionStatus = 'Open' | 'In Progress' | 'Done';

export type ActionPriority = 'High' | 'Medium' | 'Low';

export type PillarStatus = 'Strong' | 'Developing' | 'Needs Focus';

export interface DailyMetric {
  date: string; // YYYY-MM-DD
  views: number;
  watchHours: number;
  subscribersGained: number;
  revenueUsd: number;
  impressions: number;
  ctrPct: number;
}

export interface VideoRetentionPoint {
  pct: number; // 0 to 100
  retainedPct: number; // 0 to 100
}

export interface VideoMetric {
  id: string;
  title: string;
  publishedAt: string; // YYYY-MM-DD
  format: VideoFormat;
  durationSec: number;
  views: number;
  impressions: number;
  ctrPct: number;
  avgViewDurationSec: number;
  avgPctViewed: number;
  watchHours: number;
  subscribersGained: number;
  revenueUsd: number;
  rpmUsd: number;
  returningViewerPct: number;
  thumbnailUrl?: string;
  accentHex?: string;
  trafficSource: 'Browse' | 'Search' | 'Suggested' | 'Shorts Feed' | 'External';
  retentionCurve: VideoRetentionPoint[];
}

export interface TrafficMixItem {
  source: 'Browse' | 'Search' | 'Suggested' | 'Shorts Feed' | 'External';
  sharePct: number;
  avgCtrPct: number;
  avgRetentionPct: number;
}

export interface AuditActionItem {
  id: string;
  pillarId: string;
  title: string;
  rationale: string;
  expectedImpact: string;
  priority: ActionPriority;
  status: ActionStatus;
  createdAt: string;
  isCustom?: boolean;
}

export interface MonetizationBaseline {
  monthlyViews: number;
  adSenseRpmUsd: number;
  sponsoredVideosPerMonth: number;
  sponsorshipCpmUsd: number;
  sponsorshipFillPct: number;
  activeMembers: number;
  avgMembershipUsd: number;
  affiliateMonthlyUsd: number;
  digitalProductConversionPct: number;
  digitalProductPriceUsd: number;
  monthlyLeads: number;
}

export interface SavedStrategy {
  id: string;
  name: string;
  notes: string;
  createdAt: string;
  status: ActionStatus;
  projectedAnnualUsd: number;
  upliftPct: number;
  inputs: MonetizationBaseline;
}

export interface CreatorChannel {
  id: string;
  name: string;
  handle: string;
  creatorName: string;
  niche: string;
  avatarUrl?: string;
  avatarInitials: string;
  source: 'Managed Partner' | 'YouTube Studio CSV' | 'Manual Entry' | 'YouTube API';
  connectedAt: string;
  lastSyncedAt: string;
  subscribers: number;
  totalViewsLifetime: number;
  avgUploadCadencePerMonth: number;
  returningViewersPct: number;
  dailyMetrics: DailyMetric[];
  videos: VideoMetric[];
  trafficMix: TrafficMixItem[];
  monetization: MonetizationBaseline;
  auditActions: AuditActionItem[];
  savedStrategies: SavedStrategy[];
}

export interface ChannelSummary {
  rangeDays: DateRangeDays;
  views: number;
  viewsDeltaPct: number;
  watchHours: number;
  watchHoursDeltaPct: number;
  subscribersGained: number;
  subscribersDeltaPct: number;
  revenueUsd: number;
  revenueDeltaPct: number;
  rpmUsd: number;
  rpmDeltaPct: number;
  avgCtrPct: number;
  ctrDeltaPts: number;
  avgRetentionPct: number;
  impressions: number;
  filteredSeries: DailyMetric[];
}

export interface EvaluationPillar {
  id: string;
  label: string;
  weightPct: number;
  score: number; // 0-100
  status: PillarStatus;
  metricSummary: string;
  benchmarkSummary: string;
  diagnosis: string;
}

export interface ChannelEvaluation {
  overallScore: number;
  overallStatus: PillarStatus;
  pillars: EvaluationPillar[];
  topStrength: string;
  primaryBottleneck: string;
}

export interface MonetizationProjection {
  adSenseMonthlyUsd: number;
  sponsorshipMonthlyUsd: number;
  membershipMonthlyUsd: number;
  affiliateMonthlyUsd: number;
  digitalProductMonthlyUsd: number;
  totalMonthlyUsd: number;
  totalAnnualUsd: number;
  effectiveRpmUsd: number;
  revenueShares: Array<{
    key: string;
    label: string;
    monthlyUsd: number;
    sharePct: number;
    color: string;
  }>;
}
