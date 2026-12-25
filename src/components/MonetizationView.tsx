import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Save, Trash2 } from 'lucide-react';
import type {
  ActionStatus,
  CreatorChannel,
  MonetizationBaseline,
  SavedStrategy,
} from '../types/studio';
import { formatCompactNumber, formatCurrency, projectMonetization } from '../lib/analytics';
import { RevenueComparisonBars } from './Charts';

interface MonetizationViewProps {
  channel: CreatorChannel;
  onSaveStrategy: (strategy: SavedStrategy) => void;
  onDeleteStrategy: (strategyId: string) => void;
  onUpdateStrategyStatus: (strategyId: string, status: ActionStatus) => void;
}

interface SliderFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  onChange: (next: number) => void;
}

function SliderField({
  id,
  label,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
}: SliderFieldProps) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <label htmlFor={id} className="text-xs font-medium text-[#344054]">
          {label}
        </label>
        <span className="font-mono text-xs font-semibold text-[#101828] tabular-nums">
          {displayValue}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-[#E4E7EC] rounded-lg appearance-none cursor-pointer accent-[#C42B27]"
      />
    </div>
  );
}

export function MonetizationView({
  channel,
  onSaveStrategy,
  onDeleteStrategy,
  onUpdateStrategyStatus,
}: MonetizationViewProps) {
  const [inputs, setInputs] = useState<MonetizationBaseline>(channel.monetization);
  const [strategyName, setStrategyName] = useState('');
  const [strategyNotes, setStrategyNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setInputs(channel.monetization);
    setStrategyName('');
    setStrategyNotes('');
    setFormError(null);
  }, [channel.id, channel.monetization]);

  const baselineProj = useMemo(() => projectMonetization(channel.monetization), [channel.monetization]);
  const scenarioProj = useMemo(() => projectMonetization(inputs), [inputs]);

  const monthlyDelta = scenarioProj.totalMonthlyUsd - baselineProj.totalMonthlyUsd;
  const upliftPct =
    baselineProj.totalAnnualUsd > 0
      ? ((scenarioProj.totalAnnualUsd - baselineProj.totalAnnualUsd) / baselineProj.totalAnnualUsd) * 100
      : 0;

  const updateField = <K extends keyof MonetizationBaseline>(
    key: K,
    value: MonetizationBaseline[K]
  ) => {
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (strategyName.trim().length < 3) {
      setFormError('Give your monetization scenario a name (3+ characters).');
      return;
    }
    onSaveStrategy({
      id: `strat-${Date.now()}`,
      name: strategyName.trim(),
      notes: strategyNotes.trim() || 'Modeled revenue uplift plan across YouTube and direct streams.',
      createdAt: new Date().toISOString().slice(0, 10),
      status: 'Open',
      projectedAnnualUsd: scenarioProj.totalAnnualUsd,
      upliftPct: Number(upliftPct.toFixed(1)),
      inputs: { ...inputs },
    });
    setStrategyName('');
    setStrategyNotes('');
    setFormError(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E4E7EC] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#101828]">
            Monetization Lab
          </h1>
          <p className="text-sm text-[#475467]">
            Evaluate AdSense, sponsor inventory, memberships, affiliates, and direct product yield.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setInputs(channel.monetization)}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset to Baseline
        </button>
      </div>

      {/* Modeled Run-Rate Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-[#E4E7EC] rounded-lg bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#475467]">Modeled Monthly Revenue</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {formatCurrency(scenarioProj.totalMonthlyUsd)}
          </p>
          <p
            className={`mt-1 font-mono text-xs tabular-nums ${
              monthlyDelta >= 0 ? 'text-[#166534]' : 'text-[#991B1B]'
            }`}
          >
            {monthlyDelta >= 0 ? '+' : ''}
            {formatCurrency(monthlyDelta)} vs baseline
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#475467]">Annualized Run Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {formatCurrency(scenarioProj.totalAnnualUsd)}
          </p>
          <p className="mt-1 font-mono text-xs text-[#667085] tabular-nums">
            {upliftPct >= 0 ? '+' : ''}
            {upliftPct.toFixed(1)}% annual uplift
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#475467]">Effective Blended RPM</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            ${scenarioProj.effectiveRpmUsd.toFixed(2)}
          </p>
          <p className="mt-1 font-mono text-xs text-[#667085] tabular-nums">
            vs ${inputs.adSenseRpmUsd.toFixed(2)} AdSense-only RPM
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#475467]">Non-Ad Revenue Share</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {(100 - (scenarioProj.revenueShares[0]?.sharePct ?? 0)).toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-[#667085]">
            Diversification reduces algorithm risk
          </p>
        </div>
      </div>

      {/* Main Split: Interactive Modeler + Revenue Mix Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-6">
          <h2 className="font-display text-lg font-semibold text-[#101828]">
            Scenario Levers
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
            <SliderField
              id="sim-views"
              label="Monthly Catalog Views"
              value={inputs.monthlyViews}
              min={50_000}
              max={3_000_000}
              step={10_000}
              displayValue={formatCompactNumber(inputs.monthlyViews)}
              onChange={(v) => updateField('monthlyViews', v)}
            />
            <SliderField
              id="sim-rpm"
              label="AdSense RPM (USD)"
              value={inputs.adSenseRpmUsd}
              min={1}
              max={30}
              step={0.1}
              displayValue={`$${inputs.adSenseRpmUsd.toFixed(2)}`}
              onChange={(v) => updateField('adSenseRpmUsd', v)}
            />
            <SliderField
              id="sim-sponsor-slots"
              label="Sponsored Videos / Month"
              value={inputs.sponsoredVideosPerMonth}
              min={0}
              max={8}
              step={1}
              displayValue={`${inputs.sponsoredVideosPerMonth} ${inputs.sponsoredVideosPerMonth === 1 ? 'slot' : 'slots'}`}
              onChange={(v) => updateField('sponsoredVideosPerMonth', v)}
            />
            <SliderField
              id="sim-sponsor-cpm"
              label="Sponsor Integration CPM"
              value={inputs.sponsorshipCpmUsd}
              min={10}
              max={75}
              step={1}
              displayValue={`$${inputs.sponsorshipCpmUsd}`}
              onChange={(v) => updateField('sponsorshipCpmUsd', v)}
            />
            <SliderField
              id="sim-sponsor-fill"
              label="Sponsor Fill Rate"
              value={inputs.sponsorshipFillPct}
              min={0}
              max={100}
              step={5}
              displayValue={`${inputs.sponsorshipFillPct}%`}
              onChange={(v) => updateField('sponsorshipFillPct', v)}
            />
            <SliderField
              id="sim-members"
              label="Channel Members"
              value={inputs.activeMembers}
              min={0}
              max={5_000}
              step={20}
              displayValue={inputs.activeMembers.toLocaleString('en-US')}
              onChange={(v) => updateField('activeMembers', v)}
            />
            <SliderField
              id="sim-member-price"
              label="Avg Membership Price"
              value={inputs.avgMembershipUsd}
              min={2}
              max={25}
              step={0.5}
              displayValue={`$${inputs.avgMembershipUsd.toFixed(2)}`}
              onChange={(v) => updateField('avgMembershipUsd', v)}
            />
            <SliderField
              id="sim-affiliate"
              label="Monthly Affiliate Revenue"
              value={inputs.affiliateMonthlyUsd}
              min={0}
              max={20_000}
              step={100}
              displayValue={formatCurrency(inputs.affiliateMonthlyUsd)}
              onChange={(v) => updateField('affiliateMonthlyUsd', v)}
            />
            <SliderField
              id="sim-leads"
              label="Monthly Product Clicks / Leads"
              value={inputs.monthlyLeads}
              min={0}
              max={15_000}
              step={100}
              displayValue={inputs.monthlyLeads.toLocaleString('en-US')}
              onChange={(v) => updateField('monthlyLeads', v)}
            />
            <SliderField
              id="sim-conv"
              label="Product Conversion Rate"
              value={inputs.digitalProductConversionPct}
              min={0}
              max={8}
              step={0.1}
              displayValue={`${inputs.digitalProductConversionPct.toFixed(1)}%`}
              onChange={(v) => updateField('digitalProductConversionPct', v)}
            />
            <SliderField
              id="sim-price"
              label="Digital Product Price"
              value={inputs.digitalProductPriceUsd}
              min={15}
              max={299}
              step={1}
              displayValue={`$${inputs.digitalProductPriceUsd}`}
              onChange={(v) => updateField('digitalProductPriceUsd', v)}
            />
          </div>

          <form onSubmit={handleSave} className="pt-5 border-t border-[#ECEEF2] space-y-3" noValidate>
            <h3 className="font-display text-sm font-semibold text-[#101828]">
              Save Scenario as Strategy
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="strat-name" className="block text-xs font-medium text-[#344054] mb-1">
                  Strategy Name
                </label>
                <input
                  id="strat-name"
                  type="text"
                  value={strategyName}
                  onChange={(e) => setStrategyName(e.target.value)}
                  placeholder="e.g. Q2 Sponsor Rate Increase"
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
              </div>
              <div>
                <label htmlFor="strat-notes" className="block text-xs font-medium text-[#344054] mb-1">
                  Execution Notes
                </label>
                <input
                  id="strat-notes"
                  type="text"
                  value={strategyNotes}
                  onChange={(e) => setStrategyNotes(e.target.value)}
                  placeholder="Target sponsor tier or product launch date"
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
              </div>
            </div>
            {formError && (
              <p className="text-xs font-medium text-[#991B1B]" role="alert">
                {formError}
              </p>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#C42B27] px-4 py-2 text-xs font-medium text-white hover:bg-[#A8231F] transition-colors cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save Strategy
            </button>
          </form>
        </section>

        <section className="lg:col-span-5 rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#101828] mb-4">
              Revenue Mix Breakdown
            </h2>

            {/* Stacked Horizontal Bar */}
            <div className="h-4 w-full rounded overflow-hidden flex bg-[#ECEEF2]" aria-label="Revenue mix stacked bar">
              {scenarioProj.revenueShares.map((s) =>
                s.sharePct > 0 ? (
                  <div
                    key={s.key}
                    style={{ width: `${s.sharePct}%`, backgroundColor: s.color }}
                    title={`${s.label}: ${s.sharePct}%`}
                  />
                ) : null
              )}
            </div>

            <div className="mt-4 divide-y divide-[#ECEEF2] text-sm">
              {scenarioProj.revenueShares.map((s) => (
                <div key={s.key} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: s.color }}
                      aria-hidden="true"
                    />
                    <span className="text-[#101828] font-medium">{s.label}</span>
                  </div>
                  <div className="font-mono text-xs tabular-nums text-right">
                    <span className="font-semibold text-[#101828]">
                      {formatCurrency(s.monthlyUsd)}
                    </span>
                    <span className="text-[#667085] ml-2">{s.sharePct.toFixed(1)}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-5 border-t border-[#ECEEF2]">
            <h3 className="font-display text-sm font-semibold text-[#101828] mb-3">
              Baseline vs Modeled Scenario
            </h3>
            <RevenueComparisonBars
              baselineMonthly={baselineProj.totalMonthlyUsd}
              projectedMonthly={scenarioProj.totalMonthlyUsd}
            />
          </div>
        </section>
      </div>

      {/* Saved Strategies */}
      <section className="rounded-lg border border-[#E4E7EC] bg-white p-5">
        <h2 className="font-display text-lg font-semibold text-[#101828] mb-1">
          Saved Monetization Strategies
        </h2>
        <p className="text-xs text-[#667085] mb-4">
          Click Load to apply any saved scenario back into the interactive modeler.
        </p>

        {channel.savedStrategies.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#667085]">
            No strategies saved yet. Adjust the sliders above and click Save Strategy.
          </p>
        ) : (
          <div className="divide-y divide-[#ECEEF2]">
            {channel.savedStrategies.map((strat) => (
              <div
                key={strat.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#101828]">{strat.name}</p>
                  <p className="mt-0.5 text-xs text-[#667085] flex flex-wrap items-center gap-x-2">
                    <span className="font-mono font-medium text-[#101828] tabular-nums">
                      {formatCurrency(strat.projectedAnnualUsd)} / yr
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-mono tabular-nums ${
                        strat.upliftPct >= 0 ? 'text-[#166534]' : 'text-[#991B1B]'
                      }`}
                    >
                      {strat.upliftPct >= 0 ? '+' : ''}
                      {strat.upliftPct.toFixed(1)}% vs baseline
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Saved {strat.createdAt}</span>
                  </p>
                  <p className="mt-1 text-xs text-[#475467]">{strat.notes}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setInputs(strat.inputs)}
                    className="rounded border border-[#D0D5DD] bg-white px-2.5 py-1 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    Load
                  </button>
                  <select
                    aria-label={`Status for strategy ${strat.name}`}
                    value={strat.status}
                    onChange={(e) =>
                      onUpdateStrategyStatus(strat.id, e.target.value as ActionStatus)
                    }
                    className="rounded border border-[#D0D5DD] bg-white px-2 py-1 text-xs text-[#101828]"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Done">Done</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => onDeleteStrategy(strat.id)}
                    aria-label={`Delete strategy '${strat.name}'`}
                    className="p-1.5 rounded text-[#667085] hover:bg-[#FEE4E2] hover:text-[#991B1B] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
