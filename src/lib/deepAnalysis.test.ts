import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_CHANNELS } from '../data/channels';
import { computeChannelSummary, evaluateChannelHealth } from './analytics';
import { analyzeChannelDeep } from './deepAnalysis';

test('analyzeChannelDeep computes format mix, outliers, and revenue upside for partner channel', () => {
  const ch = INITIAL_CHANNELS[0];
  const summary = computeChannelSummary(ch, 90);
  const evaluation = evaluateChannelHealth(ch);
  const report = analyzeChannelDeep(ch, evaluation, summary);

  assert.ok(report.headline.includes('Circuit & Craft'));
  assert.ok(report.formatRows.length >= 2);
  const shareSum = report.formatRows.reduce((s, r) => s + r.viewsSharePct, 0);
  assert.ok(shareSum >= 99 && shareSum <= 101);
  assert.equal(report.outliers.length, ch.videos.length);
  assert.equal(report.opportunities.length, 3);
  assert.ok(report.totalMonthlyUpsideUsd > 0);
  assert.ok(report.medianViews > 0);
});

test('analyzeChannelDeep handles channels with zero videos safely without NaN', () => {
  const emptyCh = { ...INITIAL_CHANNELS[0], id: 'empty', videos: [], source: 'YouTube API' as const };
  const summary = computeChannelSummary(emptyCh, 30);
  const evaluation = evaluateChannelHealth(emptyCh);
  const report = analyzeChannelDeep(emptyCh, evaluation, summary);

  assert.equal(report.formatRows.length, 0);
  assert.equal(report.outliers.length, 0);
  assert.equal(report.medianViews, 0);
  assert.ok(Number.isFinite(report.totalMonthlyUpsideUsd));
  assert.ok(report.dataConfidenceNote.includes('YouTube Studio CSV'));
});
