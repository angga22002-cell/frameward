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
