import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditScriptCompliance,
  diagnosePostRelease,
  evaluateDurationVeto,
  exportPostReleaseRow,
  processPostReleaseMetrics,
} from './vethinkPipeline.ts';

test('evaluateDurationVeto enforces strict <25s and >45s vetoes and 35-42s optimal zone', () => {
  assert.equal(evaluateDurationVeto(20).status, 'TOO_SHORT_VETO');
  assert.equal(evaluateDurationVeto(38).status, 'OPTIMAL');
  assert.equal(evaluateDurationVeto(31).status, 'SAFE');
  assert.equal(evaluateDurationVeto(49).status, 'TOO_LONG_VETO');
});

test('auditScriptCompliance catches banned warm-ups, raw digits, missing breaks, and CTA placement', () => {
  const badScript =
    'Pernah nggak sih kucingmu takut suara 100 desibel? Ini jawabannya. Follow dan serap semua ilmunya!';
  const badAudit = auditScriptCompliance(badScript, 'Pernah nggak sih kucingmu takut suara?', 'SUARA KUCING');
  assert.equal(badAudit.durationStatus, 'TOO_SHORT_VETO');
  assert.equal(badAudit.hookHasBannedPhrase, 'pernah nggak sih');
  assert.equal(badAudit.hasRawDigits, true);
  assert.equal(badAudit.hasBreakTags, false);
  assert.equal(badAudit.ctaBeforeLoop, false);

  const goodScript =
    'Yang bikin kucing panik ternyata bukan suara petirnya. <break time="0.15s" /> ' +
    'Banyak pemilik langsung menggendong erat saat petir menyambar. <break time="0.15s" /> ' +
    'Padahal pelukan mendadak bisa mengunci rasa terancam di tubuh anabul. <break time="0.15s" /> ' +
    'Bayangkan kamu dikurung di ruang sempit tepat ketika alarm kebakaran berbunyi keras. <break time="0.15s" /> ' +
    'Itulah kenapa sebagian kucing justru makin mencakar dan stres berat. <break time="0.15s" /> ' +
    'Mulai malam ini, siapkan kotak tenang yang terbuka agar ia bebas bersembunyi. <break time="0.15s" /> ' +
    'Kirim ke temanmu yang sering salah menenangkan kucing saat hujan deras. <break time="0.15s" /> ' +
    'Jujur, kucingmu tim ngumpet di kolong atau tim nempel terus? <break time="0.15s" /> ' +
    'Follow dan serap semua ilmunya! <break time="0.15s" /> ' +
    'Karena di balik rasa panik itu, ada satu pemicu utama yang sering terlupa.';
  const goodAudit = auditScriptCompliance(
    goodScript,
    'Yang bikin kucing panik ternyata bukan suara petirnya.',
    'BUKAN PETIRNYA'
  );
  assert.equal(goodAudit.hookHasBannedPhrase, null);
  assert.equal(goodAudit.hasRawDigits, false);
  assert.equal(goodAudit.hasBreakTags, true);
  assert.equal(goodAudit.ctaBeforeLoop, true);
  assert.equal(goodAudit.durationStatus, 'OPTIMAL');
});

test('processPostReleaseMetrics computes ratios, missing fields, and deltas cleanly', () => {
  const processed = processPostReleaseMetrics(
    {
      id: 'm1',
      title: 'Telur Vaksin',
      recordedAt: '2026-12-25',
      durationSec: 40,
      views24h: 10000,
      likes: 220,
      comments: 35,
      shares: 45,
      newSubscribers: 60,
      stayedToWatchPct: 71,
      ctrPct: 12.5,
      avgWatchSec: 30,
    },
    { views24h: 5000, retentionScorePct: 65, likeToViewPct: 1.4, subConversionPct: 0.35, ctrPct: 8 }
  );

  assert.equal(processed.engagementRatePct, 3);
  assert.equal(processed.likeToViewPct, 2.2);
  assert.equal(processed.commentToViewPct, 0.35);
  assert.equal(processed.shareToViewPct, 0.45);
  assert.equal(processed.subConversionPct, 0.6);
  assert.equal(processed.retentionScorePct, 75);
  assert.equal(processed.missingFields.length, 0);
  assert.equal(processed.deltasVsBaseline.viewsPct, 100);

  const diag = diagnosePostRelease(
    {
      id: 'm1',
      title: 'Telur Vaksin',
      recordedAt: '2026-12-25',
      durationSec: 40,
      views24h: 10000,
      likes: 220,
      comments: 35,
      shares: 45,
      newSubscribers: 60,
      stayedToWatchPct: 71,
      ctrPct: 12.5,
      avgWatchSec: 30,
    },
    processed,
    5000
  );
  assert.equal(diag.decision, 'SCALE');

  const row = exportPostReleaseRow(
    {
      id: 'm1',
      title: 'Telur Vaksin',
      recordedAt: '2026-12-25',
      durationSec: 40,
      views24h: 10000,
      likes: 220,
      comments: 35,
      shares: 45,
      newSubscribers: 60,
      stayedToWatchPct: 71,
      ctrPct: 12.5,
      avgWatchSec: 30,
    },
    processed,
    diag.decision
  );
  assert.match(row, /Telur Vaksin/);
  assert.match(row, /SCALE$/);
});
