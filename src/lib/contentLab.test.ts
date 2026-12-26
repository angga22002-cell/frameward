import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_CHANNELS } from '../data/channels';
import { computeChannelSummary, evaluateChannelHealth } from './analytics';
import { analyzeChannelDeep } from './deepAnalysis';
import {
  exportScriptTxt,
  exportStoryboardMarkdown,
  generateIdeasFromAnalysis,
  recalcActStarts,
  sanitizeVethinkAnimScene,
  suggestVethinkAnimationPrompt,
} from './contentLab';

test('generateIdeasFromAnalysis creates 6-act storyboards from channel outliers', () => {
  const ch = INITIAL_CHANNELS[0];
  const summary = computeChannelSummary(ch, 90);
  const evaluation = evaluateChannelHealth(ch);
  const deep = analyzeChannelDeep(ch, evaluation, summary);

  const ideas = generateIdeasFromAnalysis(ch, deep);
  assert.ok(ideas.length >= 1);
  assert.equal(ideas[0].acts.length, 6);
  assert.equal(ideas[0].acts[0].key, 'hook');
  assert.equal(ideas[0].acts[5].key, 'payoff');
  assert.equal(ideas[0].upgrades.length, 4);
  assert.ok(ideas[0].acts[5].voiceOverLine.toLowerCase().includes('follow'));
});

test('recalcActStarts computes contiguous timeline offsets', () => {
  const ch = INITIAL_CHANNELS[1];
  const ideas = generateIdeasFromAnalysis(
    ch,
    analyzeChannelDeep(ch, evaluateChannelHealth(ch), computeChannelSummary(ch, 90))
  );
  const updated = ideas[0].acts.map((a, idx) => (idx === 0 ? { ...a, durationSec: 10 } : a));
  const recalculated = recalcActStarts(updated);
  assert.equal(recalculated[0].startSec, 0);
  assert.equal(recalculated[1].startSec, 10);
});

test('exportStoryboardMarkdown and exportScriptTxt output clean formatted artifacts', () => {
  const ch = INITIAL_CHANNELS[0];
  const idea = generateIdeasFromAnalysis(
    ch,
    analyzeChannelDeep(ch, evaluateChannelHealth(ch), computeChannelSummary(ch, 90))
  )[0];
  const md = exportStoryboardMarkdown(idea, '@vethink.id');
  assert.ok(md.includes('@vethink.id'));
  assert.ok(md.includes('QA Checklist'));
  assert.ok(md.includes('confidence]'));

  const script = exportScriptTxt(idea);
  assert.equal(script.split('\n').length, 6);
});

test('sanitizeVethinkAnimScene validates colors, clamps ranges, and rejects invalid parts', () => {
  assert.equal(sanitizeVethinkAnimScene(null), null);
  assert.equal(sanitizeVethinkAnimScene({ title: 'kosong', parts: [] }), null);

  const scene = sanitizeVethinkAnimScene({
    title: 'ikan mas',
    bg: ['url(javascript:alert(1))', '#7fcdf0'],
    parts: [
      {
        anim: 'sway',
        pivot: [105, 300],
        amp: 99,
        speed: -4,
        shapes: [
          { c: [190, 300, 95, 70], fill: '#ff8c2e', stroke: 'expression(alert(1))', w: 50 },
          { d: 'M10 10 L20 20', fill: null, stroke: '#142834', w: 2 },
        ],
      },
      {
        anim: 'evil-motion',
        pivot: [180, 300],
        shapes: [{ d: 'M0 0 L5 5', fill: '#fff' }],
      },
    ],
  });

  assert.ok(scene);
  assert.equal(scene.bg[0], '#e9e1ff');
  assert.equal(scene.bg[1], '#7fcdf0');
  assert.equal(scene.parts.length, 2);
  assert.equal(scene.parts[0].amp, 4);
  assert.equal(scene.parts[0].speed, 0);
  assert.equal(scene.parts[0].shapes[0].stroke, undefined);
  assert.equal(scene.parts[0].shapes[0].w, 24);
  assert.equal(scene.parts[1].anim, 'none');
});

test('suggestVethinkAnimationPrompt generates vivid Indonesian prompts and never forces pets on non-pet scripts', () => {
  const petPrompt = suggestVethinkAnimationPrompt('Kenapa kucing takut petir?', {
    key: 'hook',
    label: '1. Hook',
    startSec: 0,
    durationSec: 4,
    visualPrompt: 'Close-up kucing panik saat suara petir',
    voiceOverLine: 'Jangan paksa kucing keluar saat petir menggelegar!',
    chipText: 'TAKUT PETIR',
    claimConfidence: 'High',
  });
  assert.ok(petPrompt.includes('kucing'));
  assert.ok(petPrompt.includes('petir'));
  assert.ok(petPrompt.length <= 200);

  const financePrompt = suggestVethinkAnimationPrompt('Cara naikkan RPM YouTube dan pendapatan kreator', {
    key: 'mechanism',
    label: '3. Mekanisme',
    startSec: 12,
    durationSec: 8,
    visualPrompt: 'Perbandingan grafik kenaikan RPM dan retensi penonton',
    voiceOverLine: 'Semakin tinggi retensi, semakin besar pendapatan RPM yang masuk.',
    chipText: 'RPM NAIK',
    claimConfidence: 'Medium',
  });
  assert.ok(!/\b(kucing|anjing|cat|dog)\b/i.test(financePrompt));
  assert.ok(/koin|grafik|rpm|uang|retensi/i.test(financePrompt));

  const cookingPrompt = suggestVethinkAnimationPrompt('Tips memasak di dapur agar wajan tidak lengket', {
    key: 'hook',
    label: '1. Hook',
    startSec: 0,
    durationSec: 4,
    visualPrompt: 'Wajan panas sebelum menumis',
    voiceOverLine: 'Jangan langsung masukkan bahan ke wajan sebelum suhunya pas.',
    chipText: 'TIPS MASAK',
    claimConfidence: 'High',
  });
  assert.ok(!/\b(kucing|anjing|cat|dog)\b/i.test(cookingPrompt));
  assert.ok(/wajan|dapur|masak/i.test(cookingPrompt));
});
