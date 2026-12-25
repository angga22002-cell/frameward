import { useMemo, useState } from 'react';
import { ArrowRight, Check, Plus, Trash2 } from 'lucide-react';
import type {
  ActionPriority,
  ActionStatus,
  AuditActionItem,
  ChannelEvaluation,
  ChannelSummary,
  CreatorChannel,
  VideoMetric,
} from '../types/studio';
import { formatCompactNumber, formatCurrency } from '../lib/analytics';
import { analyzeChannelDeep } from '../lib/deepAnalysis';

interface EvaluationViewProps {
  channel: CreatorChannel;
  summary: ChannelSummary;
  evaluation: ChannelEvaluation;
  onUpdateActionStatus: (actionId: string, status: ActionStatus) => void;
  onAddAction: (action: AuditActionItem) => void;
  onDeleteAction: (actionId: string) => void;
  onSelectVideo: (video: VideoMetric) => void;
  onOpenContentLab?: () => void;
  onOpenRedaksi?: (seedTopic: string) => void;
}

const NEXT_STATUS: Record<ActionStatus, ActionStatus> = {
  Open: 'In Progress',
  'In Progress': 'Done',
  Done: 'Open',
};

export function EvaluationView({
  channel,
  summary,
  evaluation,
  onUpdateActionStatus,
  onAddAction,
  onDeleteAction,
  onSelectVideo,
  onOpenContentLab,
  onOpenRedaksi,
}: EvaluationViewProps) {
  const [subView, setSubView] = useState<'analysis' | 'rubric'>('analysis');
  const [statusFilter, setStatusFilter] = useState<'All' | ActionStatus>('All');
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [pillarId, setPillarId] = useState('packaging');
  const [priority, setPriority] = useState<ActionPriority>('High');
  const [expectedImpact, setExpectedImpact] = useState('');
  const [rationale, setRationale] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const deepReport = useMemo(
    () => analyzeChannelDeep(channel, evaluation, summary),
    [channel, evaluation, summary]
  );

  const visibleActions = channel.auditActions.filter(
    (item) => statusFilter === 'All' || item.status === statusFilter
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4) {
      setFormError('Describe the action item in at least 4 characters.');
      return;
    }
    onAddAction({
      id: `custom-${Date.now()}`,
      pillarId,
      title: title.trim(),
      rationale: rationale.trim() || 'Logged directly during creator growth review.',
      expectedImpact: expectedImpact.trim() || 'Tracked next upload cycle',
      priority,
      status: 'Open',
      createdAt: new Date().toISOString().slice(0, 10),
      isCustom: true,
    });
    setTitle('');
    setExpectedImpact('');
    setRationale('');
    setFormError(null);
    setShowAdd(false);
  };

  const handleSyncOutlierActions = () => {
    const actionable = deepReport.outliers.filter(
      (o) => o.bucket === 'Packaging Fix' || o.bucket === 'Retention Fix'
    );
    const existingIds = new Set(channel.auditActions.map((a) => a.id));
    let added = 0;

    for (const item of actionable) {
      const actionId = `analysis-${channel.id}-${item.video.id}`;
      if (existingIds.has(actionId)) continue;
      added += 1;
      onAddAction({
        id: actionId,
        pillarId: item.bucket === 'Packaging Fix' ? 'packaging' : 'retention',
        title:
          item.bucket === 'Packaging Fix'
            ? `Retest thumbnail & title on "${item.video.title}"`
            : `Tighten opening 45s pacing on "${item.video.title}"`,
        rationale: item.reason,
        expectedImpact:
          item.bucket === 'Packaging Fix' ? '+1.0 pt CTR upside' : '+4–6% retention lift',
        priority: 'High',
        status: 'Open',
        createdAt: deepReport.generatedAt,
      });
    }

    if (added > 0) {
      setSyncNotice(`Added ${added} data-backed action item(s) to the Audit Backlog.`);
      setSubView('rubric');
    } else {
      setSyncNotice('All detected video outlier actions are already in your Audit Backlog.');
    }
  };

  const maxUpside = Math.max(100, ...deepReport.opportunities.map((o) => o.monthlyUpsideUsd));

  return (
    <div className="space-y-6">
      {/* Composite Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#E4E7EC] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#101828]">
            Channel Growth Evaluation
          </h1>
          <p className="text-sm text-[#475467]">
            Actionable analytics report, outlier video diagnostics, and weighted six-pillar audit rubric.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <div
            className="inline-flex items-center rounded-md bg-[#ECEEF2] p-0.5"
            role="tablist"
            aria-label="Evaluation view"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'analysis'}
              onClick={() => setSubView('analysis')}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'analysis'
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#475467] hover:text-[#101828]'
              }`}
            >
              Analysis Report
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'rubric'}
              onClick={() => setSubView('rubric')}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'rubric'
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#475467] hover:text-[#101828]'
              }`}
            >
              Rubric & Backlog ({channel.auditActions.length})
            </button>
          </div>

          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold text-[#101828] tabular-nums">
              {evaluation.overallScore}
              <span className="text-sm font-normal text-[#667085]">/100</span>
            </span>
            <span
              className={`text-xs font-medium ${
                evaluation.overallStatus === 'Strong'
                  ? 'text-[#166534]'
                  : evaluation.overallStatus === 'Developing'
                  ? 'text-[#92400E]'
                  : 'text-[#991B1B]'
              }`}
            >
              {evaluation.overallStatus}
            </span>
          </div>
        </div>
      </div>

      {syncNotice && (
        <div
          role="status"
          className="rounded-md border border-[#E4E7EC] bg-white px-4 py-2.5 text-xs font-medium text-[#101828] flex items-center justify-between gap-2"
        >
          <span>{syncNotice}</span>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            className="text-[#667085] hover:text-[#101828] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {subView === 'analysis' ? (
        <div className="space-y-6">
          {/* Executive Summary */}
          <section className="rounded-lg border border-[#E4E7EC] bg-white p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="max-w-3xl">
                <p className="text-xs font-medium text-[#C42B27] mb-1">
                  Executive Analysis · Generated {deepReport.generatedAt}
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#101828] [text-wrap:balance]">
                  {deepReport.headline}
                </h2>
                <p className="mt-2 text-sm text-[#475467] leading-relaxed">
                  {deepReport.summaryText}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                {onOpenRedaksi && (
                  <button
                    type="button"
                    onClick={() => {
                      const focus =
                        deepReport.outliers.find((o) => o.bucket === 'Breakout') ??
                        deepReport.outliers[0];
                      const prompt = focus
                        ? `${focus.bucket === 'Breakout' ? 'Sekuel tajam dari' : 'Perbaikan konten dari'} "${focus.video.title}" agar retensi dan alasan share naik`
                        : `Edukasi 38 detik khas ${channel.name} tentang ${channel.niche}`;
                      onOpenRedaksi(prompt);
                    }}
                    className="rounded-md bg-[#C42B27] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#A8231F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Kirim ke Tim Redaksi
                  </button>
                )}
                {onOpenContentLab && (
                  <button
                    type="button"
                    onClick={onOpenContentLab}
                    className="rounded-md border border-[#D0D5DD] bg-white px-3.5 py-2 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Generate Reel Ideas
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSyncOutlierActions}
                  className="rounded-md bg-[#101828] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D2939] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Push Actions to Backlog
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-[#ECEEF2] text-sm">
              <div>
                <p className="text-xs font-medium text-[#667085] mb-1">Fastest Growth Win</p>
                <p className="text-[#101828] leading-relaxed text-xs sm:text-sm">
                  {deepReport.fastestWin}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[#667085] mb-1">Primary Risk Factor</p>
                <p className="text-[#101828] leading-relaxed text-xs sm:text-sm">
                  {deepReport.primaryRisk}
                </p>
              </div>
              <div className="font-mono tabular-nums space-y-1">
                <p className="font-sans text-xs font-medium text-[#667085] mb-1">
                  Catalog Medians & Risk
                </p>
                <p className="text-xs text-[#101828]">
                  Views: <span className="font-semibold">{formatCompactNumber(deepReport.medianViews)}</span>
                  {' · '}CTR: <span className="font-semibold">{deepReport.medianCtrPct.toFixed(1)}%</span>
                </p>
                <p className="text-xs text-[#101828]">
                  Retention: <span className="font-semibold">{deepReport.medianRetentionPct.toFixed(1)}%</span>
                  {' · '}Optimal: <span className="font-sans font-medium">{deepReport.optimalDurationLabel}</span>
                </p>
                <p className="text-xs text-[#475467]">
                  AdSense dependency:{' '}
                  <span
                    className={
                      deepReport.adSenseDependencyRisk === 'High'
                        ? 'text-[#991B1B] font-semibold'
                        : deepReport.adSenseDependencyRisk === 'Moderate'
                        ? 'text-[#92400E] font-semibold'
                        : 'text-[#166534] font-semibold'
                    }
                  >
                    {deepReport.adSenseDependencyRisk}
                  </span>{' '}
                  ({deepReport.nonAdRevenueSharePct.toFixed(1)}% non-ad)
                </p>
              </div>
            </div>

            <p className="text-[11px] text-[#667085] pt-3 border-t border-[#ECEEF2]">
              {deepReport.dataConfidenceNote}
            </p>
          </section>

          {/* Revenue Opportunity + Format Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <section className="lg:col-span-5 rounded-lg border border-[#E4E7EC] bg-white p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-4">
                  <h2 className="font-display text-lg font-semibold text-[#101828]">
                    Quantified Revenue Upside
                  </h2>
                  <span className="font-mono text-sm font-semibold text-[#166534] tabular-nums">
                    +{formatCurrency(deepReport.totalMonthlyUpsideUsd)}/mo
                  </span>
                </div>

                <div className="space-y-4">
                  {deepReport.opportunities.map((opp) => (
                    <div key={opp.id}>
                      <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                        <span className="font-medium text-[#101828]">{opp.label}</span>
                        <span className="font-mono font-semibold text-[#101828] tabular-nums shrink-0">
                          +{formatCurrency(opp.monthlyUpsideUsd)}/mo
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#ECEEF2] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#C42B27]"
                          style={{ width: `${Math.min(100, Math.max(4, (opp.monthlyUpsideUsd / maxUpside) * 100))}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-[#667085]">{opp.assumption}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[#ECEEF2] flex items-baseline justify-between text-xs font-mono tabular-nums">
                <span className="font-sans text-[#475467]">Annualized upside potential</span>
                <span className="font-semibold text-[#101828]">
                  +{formatCurrency(deepReport.totalMonthlyUpsideUsd * 12)} / yr
                </span>
              </div>
            </section>

            <section className="lg:col-span-7 rounded-lg border border-[#E4E7EC] bg-white p-5">
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold text-[#101828]">
                  Format Performance Breakdown
                </h2>
                <p className="text-xs text-[#667085]">
                  Compare reach vs revenue contribution across Long-form, Shorts, and Live streams.
                </p>
              </div>

              {deepReport.formatRows.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#667085]">
                  Add or import videos to compare format efficiency across your catalog.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] text-xs">
                    <thead>
                      <tr className="border-b border-[#E4E7EC] text-[#667085]">
                        <th className="py-2 text-left font-medium">Format</th>
                        <th className="py-2 text-right font-medium">Uploads</th>
                        <th className="py-2 text-right font-medium">Views %</th>
                        <th className="py-2 text-right font-medium">Rev %</th>
                        <th className="py-2 text-right font-medium">Avg CTR</th>
                        <th className="py-2 text-right font-medium">Ret.</th>
                        <th className="py-2 text-right font-medium">RPM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEF2] font-mono tabular-nums">
                      {deepReport.formatRows.map((row) => (
                        <tr key={row.format}>
                          <td className="py-3 text-left font-sans">
                            <p className="font-medium text-[#101828]">{row.format}</p>
                            <p className="text-[11px] text-[#667085]">{row.verdict}</p>
                          </td>
                          <td className="py-3 text-right text-[#475467]">{row.count}</td>
                          <td className="py-3 text-right text-[#101828]">{row.viewsSharePct.toFixed(1)}%</td>
                          <td className="py-3 text-right font-semibold text-[#101828]">
                            {row.revenueSharePct.toFixed(1)}%
                          </td>
                          <td className="py-3 text-right text-[#475467]">{row.avgCtrPct.toFixed(1)}%</td>
                          <td className="py-3 text-right text-[#475467]">{row.avgRetentionPct.toFixed(1)}%</td>
                          <td className="py-3 text-right font-semibold text-[#101828]">
                            ${row.effectiveRpmUsd.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Video Outlier Diagnostic Matrix */}
          <section className="rounded-lg border border-[#E4E7EC] bg-white p-5">
            <div className="mb-4">
              <h2 className="font-display text-lg font-semibold text-[#101828]">
                Video Outlier Matrix
              </h2>
              <p className="text-xs text-[#667085]">
                Every release classified against catalog median CTR ({deepReport.medianCtrPct.toFixed(1)}%) and retention ({deepReport.medianRetentionPct.toFixed(1)}%). Click any row to inspect retention pacing.
              </p>
            </div>

            {deepReport.outliers.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#667085]">
                No videos available yet for outlier classification.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEEF2]">
                {deepReport.outliers.map((item) => {
                  const bucketColor =
                    item.bucket === 'Breakout'
                      ? 'text-[#166534]'
                      : item.bucket === 'Packaging Fix'
                      ? 'text-[#92400E]'
                      : item.bucket === 'Retention Fix'
                      ? 'text-[#991B1B]'
                      : 'text-[#475467]';
                  return (
                    <button
                      key={item.video.id}
                      type="button"
                      onClick={() => onSelectVideo(item.video)}
                      className="w-full py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-[#F9FAFB] -mx-2 px-2 rounded transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#101828] truncate">
                          {item.video.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#475467] flex flex-wrap items-center gap-x-2">
                          <span className={`font-medium ${bucketColor}`}>{item.bucket}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.reason}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                        <span className="text-[#101828] font-semibold">
                          {formatCompactNumber(item.video.views)}
                        </span>
                        <span className={item.viewsVsMedianPct >= 0 ? 'text-[#166534]' : 'text-[#667085]'}>
                          {item.viewsVsMedianPct >= 0 ? '+' : ''}
                          {item.viewsVsMedianPct}% med
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#98A2B3]" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Six-Pillar Rubric Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {evaluation.pillars.map((pillar) => {
              const barClass =
                pillar.status === 'Strong'
                  ? 'bg-[#166534]'
                  : pillar.status === 'Developing'
                  ? 'bg-[#B45309]'
                  : 'bg-[#C42B27]';
              const statusClass =
                pillar.status === 'Strong'
                  ? 'text-[#166534]'
                  : pillar.status === 'Developing'
                  ? 'text-[#92400E]'
                  : 'text-[#991B1B]';

              return (
                <article
                  key={pillar.id}
                  className="rounded-lg border border-[#E4E7EC] bg-white p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-base font-semibold text-[#101828]">
                        {pillar.label}
                      </h2>
                      <span className="font-mono text-lg font-semibold text-[#101828] tabular-nums">
                        {pillar.score}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#667085]">
                      Weight {pillar.weightPct}% ·{' '}
                      <span className={statusClass}>{pillar.status}</span>
                    </p>

                    <div className="mt-3 h-1.5 w-full rounded-full bg-[#ECEEF2] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barClass}`}
                        style={{ width: `${Math.min(100, Math.max(4, pillar.score))}%` }}
                      />
                    </div>

                    <p className="mt-3 font-mono text-xs font-medium text-[#101828] tabular-nums">
                      {pillar.metricSummary}
                    </p>
                    <p className="mt-0.5 text-xs text-[#667085]">{pillar.benchmarkSummary}</p>
                  </div>

                  <p className="mt-4 pt-3 border-t border-[#ECEEF2] text-xs leading-relaxed text-[#475467]">
                    {pillar.diagnosis}
                  </p>
                </article>
              );
            })}
          </div>

          {/* Action Backlog */}
          <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#101828]">
                  Prioritized Audit Backlog
                </h2>
                <p className="text-xs text-[#667085]">
                  Track creator execution across thumbnail tests, pacing edits, and sponsor rate cards.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-md bg-[#ECEEF2] p-0.5" role="tablist" aria-label="Filter action items by status">
                  {(['All', 'Open', 'In Progress', 'Done'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === status}
                      onClick={() => setStatusFilter(status)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 cursor-pointer ${
                        statusFilter === status
                          ? 'bg-white text-[#101828] shadow-xs'
                          : 'text-[#475467] hover:text-[#101828]'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAdd((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#101828] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D2939] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Action
                </button>
              </div>
            </div>

            {showAdd && (
              <form onSubmit={handleSubmit} className="border-y border-[#ECEEF2] py-4 space-y-3" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="audit-title" className="block text-xs font-medium text-[#344054] mb-1">
                      Action Item
                    </label>
                    <input
                      id="audit-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Simplify thumbnail text to 3 words"
                      className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                    />
                  </div>

                  <div>
                    <label htmlFor="audit-pillar" className="block text-xs font-medium text-[#344054] mb-1">
                      Evaluation Pillar
                    </label>
                    <select
                      id="audit-pillar"
                      value={pillarId}
                      onChange={(e) => setPillarId(e.target.value)}
                      className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] bg-white focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                    >
                      {evaluation.pillars.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="audit-priority" className="block text-xs font-medium text-[#344054] mb-1">
                      Priority
                    </label>
                    <select
                      id="audit-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as ActionPriority)}
                      className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] bg-white focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                    >
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="audit-rationale" className="block text-xs font-medium text-[#344054] mb-1">
                      Evidence / Rationale
                    </label>
                    <input
                      id="audit-rationale"
                      type="text"
                      value={rationale}
                      onChange={(e) => setRationale(e.target.value)}
                      placeholder="Observation from YouTube Studio retention or CTR data"
                      className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="audit-impact" className="block text-xs font-medium text-[#344054] mb-1">
                      Expected Impact
                    </label>
                    <input
                      id="audit-impact"
                      type="text"
                      value={expectedImpact}
                      onChange={(e) => setExpectedImpact(e.target.value)}
                      placeholder="e.g. +0.8 pts CTR or +$1,400/mo"
                      className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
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
                      setShowAdd(false);
                      setFormError(null);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-[#475467] hover:text-[#101828] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-md bg-[#C42B27] text-xs font-medium text-white hover:bg-[#A8231F] cursor-pointer"
                  >
                    Save Action
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-[#ECEEF2]">
              {visibleActions.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#667085]">
                  No audit items in the &ldquo;{statusFilter}&rdquo; view.
                </p>
              ) : (
                visibleActions.map((item) => {
                  const pillarName =
                    evaluation.pillars.find((p) => p.id === item.pillarId)?.label ?? 'General';
                  const isDone = item.status === 'Done';
                  return (
                    <div
                      key={item.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onUpdateActionStatus(item.id, NEXT_STATUS[item.status])}
                          aria-label={`Change status for '${item.title}', currently ${item.status}`}
                          className={`mt-0.5 h-5 w-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            isDone
                              ? 'bg-[#166534] border-[#166534] text-white'
                              : item.status === 'In Progress'
                              ? 'border-[#B45309] bg-[#FEF3C7] text-[#92400E]'
                              : 'border-[#D0D5DD] bg-white hover:border-[#101828]'
                          }`}
                        >
                          {isDone && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>

                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              isDone ? 'line-through text-[#667085]' : 'text-[#101828]'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[#667085] flex flex-wrap items-center gap-x-2">
                            <span>{pillarName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.priority} priority</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.status}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#101828]">{item.expectedImpact}</span>
                          </p>
                          <p className="mt-1 text-xs text-[#475467]">{item.rationale}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                        <select
                          aria-label={`Status for ${item.title}`}
                          value={item.status}
                          onChange={(e) =>
                            onUpdateActionStatus(item.id, e.target.value as ActionStatus)
                          }
                          className="rounded border border-[#D0D5DD] bg-white px-2.5 py-1 text-xs text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25"
                        >
                          <option value="Open">Open</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Done">Done</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => onDeleteAction(item.id)}
                          aria-label={`Delete action '${item.title}'`}
                          className="p-1.5 rounded text-[#667085] hover:bg-[#FEE4E2] hover:text-[#991B1B] transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
