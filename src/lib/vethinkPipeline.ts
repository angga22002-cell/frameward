export type DurationVetoStatus = 'OPTIMAL' | 'SAFE' | 'TOO_SHORT_VETO' | 'TOO_LONG_VETO';

export type ScaleDecision = 'SCALE' | 'ITERATE' | 'PIVOT';

export interface StoryboardBlock {
  actNumber: number;
  timeRange: string;
  stage: 'Hook' | 'Jembatan' | 'Eskalasi' | 'Analogi & Twist' | 'Payoff & Share' | 'CTA & Loop';
  title: string;
  visualDirection: string;
  audioNotes: string;
  keyLine: string;
}

export interface RedaksiDraft {
  id: string;
  topic: string;
  sourceChannelId?: string;
  sourceVideoTitle?: string;
  createdAt: string;
  producerNote: string;
  yppOriginalityNote: string;
  partSplitAdvice: string | null;
  estimatedDurationSec: number;
  kajian: {
    uniqueAngle: string;
    scienceFact: string;
    emotionalStake: string;
    shareTarget: string;
    visualAnalogy: string;
    shareTriggerPassed: boolean;
  };
  penulisan: {
    hookVo: string;
    hookOnScreen: string;
    hookVisualInterrupt: string;
    altHooks: string[];
    discussionQuestion: string;
    loopBridge: string;
    voScriptElevenLabs: string;
    storyboardActs: StoryboardBlock[];
  };
}

export interface DistributionPackage {
  exactDurationSec: number;
  durationAuditNote: string;
  coverTitles: Array<{
    title: string;
    angleNote: string;
  }>;
  thumbnailBrief: string;
  captionFinal: string;
  visualBriefs: Array<{
    timeRange: string;
    prompt: string;
    note: string;
  }>;
}

export interface RawPostReleaseMetrics {
  id: string;
  draftId?: string;
  title: string;
  recordedAt: string;
  durationSec: number | null;
  views24h: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  newSubscribers: number | null;
  stayedToWatchPct: number | null;
  ctrPct: number | null;
  avgWatchSec: number | null;
  notes?: string;
}

export interface ProcessedMetrics {
  engagementRatePct: number | null;
  likeToViewPct: number | null;
  commentToViewPct: number | null;
  shareToViewPct: number | null;
  subConversionPct: number | null;
  retentionScorePct: number | null;
  missingFields: string[];
  deltasVsBaseline: {
    viewsPct: number | null;
    retentionPts: number | null;
    likeRatioPts: number | null;
    subConvPts: number | null;
    ctrPts: number | null;
  };
}

export interface AnalystFinding {
  area: 'Durasi' | 'Hook & Cover' | 'Retensi 10–22s' | 'Emosi & Share' | 'Konversi Subscribe' | 'Orisinalitas';
  severity: 'Critical' | 'Warning' | 'Healthy';
  diagnosis: string;
  action: string;
}

export interface PerformanceDiagnosis {
  decision: ScaleDecision;
  headline: string;
  findings: AnalystFinding[];
  handoffPrompt: string;
}

export interface ScriptComplianceReport {
  wordCount: number;
  estimatedSec: number;
  durationStatus: DurationVetoStatus;
  vetoReason: string | null;
  hookWordCount: number;
  hookHasBannedPhrase: string | null;
  onScreenHookWordCount: number;
  hasBreakTags: boolean;
  hasRawDigits: boolean;
  ctaBeforeLoop: boolean;
  hasCta: boolean;
}

export const BANNED_WARMUP_PHRASES = [
  'pernah nggak sih',
  'pernah gak sih',
  'tahukah kamu',
  'kenapa ya',
  'hari ini kita bahas',
  'di video kali ini',
  'halo guys',
] as const;

export const ELEVENLABS_SETTINGS_LINE =
  'Setelan ElevenLabs: Multilingual v2, stability 0,45, speed 1,08-1,10.';

export const SUARAREELS_STUDIO_URL = 'https://suarareels-studio.ai.studio/';

export interface SuaraReelsVoicePreset {
  id: string;
  name: string;
  voiceId: 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';
  character: string;
  defaultStyle: string;
}

export const SUARAREELS_VOICES: readonly SuaraReelsVoicePreset[] = [
  {
    id: 'bima-doc',
    name: 'Bima',
    voiceId: 'Charon',
    character: 'Dalam, berwibawa & tenang (Dokumenter)',
    defaultStyle: 'Suara berat berwibawa, tempo terukur seperti narator dokumenter',
  },
  {
    id: 'arif-news',
    name: 'Arif',
    voiceId: 'Charon',
    character: 'Kredibel, rapi & informatif (Edukasi)',
    defaultStyle: 'Jelas, profesional, tempo stabil seperti pembawa berita modern',
  },
  {
    id: 'nadia-lifestyle',
    name: 'Nadia',
    voiceId: 'Kore',
    character: 'Jernih, hangat & ramah (Lifestyle)',
    defaultStyle: 'Ramah, natural, artikulasi jelas seperti kreator lifestyle Indonesia',
  },
  {
    id: 'raka-hook',
    name: 'Raka',
    voiceId: 'Puck',
    character: 'Enerjik, cepat & ceria (Hook FYP)',
    defaultStyle: 'Antusias, tempo lincah, penuh energi seperti host video pendek',
  },
  {
    id: 'laras-story',
    name: 'Laras',
    voiceId: 'Zephyr',
    character: 'Lembut, tenang & empatik (Storytelling)',
    defaultStyle: 'Lembut, hangat, ritme tenang dan menyentuh untuk storytelling',
  },
  {
    id: 'damar-tech',
    name: 'Damar',
    voiceId: 'Fenrir',
    character: 'Tegas, lugas & modern (Review)',
    defaultStyle: 'Tegas, langsung ke inti, percaya diri seperti reviewer teknologi',
  },
  {
    id: 'reno-cinema',
    name: 'Reno',
    voiceId: 'Fenrir',
    character: 'Dramatis, intens & sinematik (Plot Twist)',
    defaultStyle: 'Dramatis, penuh ketegangan, jeda terukur untuk narasi sinematik',
  },
] as const;

export const CTA_TEXT = 'Follow dan serap semua ilmunya!';

export const FINISHING_EDITOR_CHECKLIST = [
  { id: 'dur-range', text: 'Durasi akhir berada di rentang 30–42 detik (optimal 35–42s, maks. 45s, tidak <25s).' },
  { id: 'lead-silence', text: 'Potong leading silence VO tepat di 0,00 detik.' },
  { id: 'sfx-open', text: 'Tambahkan 1 SFX tajam (pop/whoosh/impact) di 00:00–00:01.' },
  { id: 'hook-safe', text: 'Teks layar hook (2–4 kata) tampil sejak frame 1 di safe zone atas-tengah.' },
  { id: 'shift-3s', text: 'Ada pergeseran visual/gerakan baru minimal tiap 3 detik, terutama detik 10–22.' },
  { id: 'cover-match', text: 'Judul cover Open-Loop & thumbnail 100% nyambung dengan hook tanpa spoiler.' },
  { id: 'discussion-clear', text: 'Pemicu diskusi emosional terlihat/terdengar jelas menjelang akhir.' },
  { id: 'mute-test', text: 'Lulus uji mute selama 3 detik pertama.' },
] as const;

export const TARGETS = {
  minSafeSec: 30,
  optimalMinSec: 35,
  optimalMaxSec: 42,
  maxAllowedSec: 45,
  vetoShortSec: 25,
  maxWords: 112,
  optimalMinWords: 85,
  optimalMaxWords: 105,
  likeToViewPct: 1.5,
  subConversionPct: 0.4,
  retentionScorePct: 70,
} as const;

export function stripSsmlTags(script: string): string {
  return script
    .replace(/<break[^>]*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countSpokenWords(text: string): number {
  const clean = stripSsmlTags(text);
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export function evaluateDurationVeto(durationSec: number): {
  status: DurationVetoStatus;
  reason: string | null;
} {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return { status: 'TOO_SHORT_VETO', reason: 'Durasi belum valid.' };
  }
  if (durationSec < TARGETS.vetoShortSec) {
    return {
      status: 'TOO_SHORT_VETO',
      reason: `Veto Durasi (<25 detik): ${durationSec.toFixed(1)}s berisiko 77% swipe away, 0 like, dan 0 sub. Kembangkan menjadi 35–42 detik.`,
    };
  }
  if (durationSec > TARGETS.maxAllowedSec) {
    return {
      status: 'TOO_LONG_VETO',
      reason: `Veto Durasi (>45 detik): ${durationSec.toFixed(1)}s melewati batas ~112 kata. Pangkas 1 sub-poin atau pecah jadi Part 1 & Part 2.`,
    };
  }
  if (durationSec >= TARGETS.optimalMinSec && durationSec <= TARGETS.optimalMaxSec) {
    return { status: 'OPTIMAL', reason: null };
  }
  return { status: 'SAFE', reason: null };
}

export function auditScriptCompliance(
  voScript: string,
  hookVo: string,
  hookOnScreen: string
): ScriptComplianceReport {
  const cleanScript = stripSsmlTags(voScript);
  const wordCount = countSpokenWords(voScript);
  // Speed 1.08–1.10 on ElevenLabs Multilingual v2 averages ~2.55 spoken words/sec in Indonesian
  const estimatedSec = Number((wordCount / 2.55).toFixed(1));
  const durationEval = evaluateDurationVeto(estimatedSec);

  const hookWordCount = countSpokenWords(hookVo);
  const hookLower = stripSsmlTags(hookVo).toLowerCase();
  const hookHasBannedPhrase =
    BANNED_WARMUP_PHRASES.find((phrase) => hookLower.startsWith(phrase) || hookLower.includes(phrase)) ?? null;

  const onScreenHookWordCount = countSpokenWords(hookOnScreen);
  const hasBreakTags = /<break\s+time=["']?0\.15s["']?\s*\/?>/i.test(voScript);
  const hasRawDigits = /\d/.test(cleanScript);

  const lowerClean = cleanScript.toLowerCase();
  const ctaIndex = lowerClean.indexOf('follow dan serap');
  const hasCta = ctaIndex !== -1;
  // CTA must appear before the final loop bridge sentence (i.e., not be the very last 2–3 words only)
  const trailingAfterCta = hasCta ? cleanScript.slice(ctaIndex + CTA_TEXT.length).trim() : '';
  const ctaBeforeLoop = hasCta && trailingAfterCta.length >= 12;

  return {
    wordCount,
    estimatedSec,
    durationStatus: durationEval.status,
    vetoReason: durationEval.reason,
    hookWordCount,
    hookHasBannedPhrase,
    onScreenHookWordCount,
    hasBreakTags,
    hasRawDigits,
    ctaBeforeLoop,
    hasCta,
  };
}

export function formatStoryboardBlocksAsText(draft: RedaksiDraft): string {
  return draft.penulisan.storyboardActs
    .map(
      (act) =>
        `${act.actNumber}. [${act.timeRange}] ${act.stage} — ${act.title}\n` +
        `   Visual: ${act.visualDirection}\n` +
        `   Audio/VO: ${act.keyLine}\n` +
        `   Catatan SFX/Tempo: ${act.audioNotes}`
    )
    .join('\n\n');
}

export function processPostReleaseMetrics(
  raw: RawPostReleaseMetrics,
  baseline?: {
    views24h?: number | null;
    retentionScorePct?: number | null;
    likeToViewPct?: number | null;
    subConversionPct?: number | null;
    ctrPct?: number | null;
  }
): ProcessedMetrics {
  const missingFields: string[] = [];
  if (raw.views24h === null) missingFields.push('Views 24 jam');
  if (raw.likes === null) missingFields.push('Like');
  if (raw.comments === null) missingFields.push('Komentar');
  if (raw.shares === null) missingFields.push('Share');
  if (raw.newSubscribers === null) missingFields.push('Subscribe baru');
  if (raw.stayedToWatchPct === null) missingFields.push('Stayed to watch');
  if (raw.ctrPct === null) missingFields.push('CTR');
  if (raw.avgWatchSec === null || raw.durationSec === null) missingFields.push('Retensi (AVD/Durasi)');

  const hasViews = raw.views24h !== null && raw.views24h > 0;
  const views = hasViews ? (raw.views24h as number) : 0;

  const likeToViewPct = hasViews && raw.likes !== null ? Number(((raw.likes / views) * 100).toFixed(2)) : null;
  const commentToViewPct =
    hasViews && raw.comments !== null ? Number(((raw.comments / views) * 100).toFixed(2)) : null;
  const shareToViewPct =
    hasViews && raw.shares !== null ? Number(((raw.shares / views) * 100).toFixed(2)) : null;
  const subConversionPct =
    hasViews && raw.newSubscribers !== null
      ? Number(((raw.newSubscribers / views) * 100).toFixed(2))
      : null;

  const engagementTotal =
    raw.likes !== null || raw.comments !== null || raw.shares !== null
      ? (raw.likes ?? 0) + (raw.comments ?? 0) + (raw.shares ?? 0)
      : null;
  const engagementRatePct =
    hasViews && engagementTotal !== null
      ? Number(((engagementTotal / views) * 100).toFixed(2))
      : null;

  const retentionScorePct =
    raw.avgWatchSec !== null && raw.durationSec !== null && raw.durationSec > 0
      ? Number(((raw.avgWatchSec / raw.durationSec) * 100).toFixed(1))
      : null;

  const deltaPct = (cur: number | null, base?: number | null): number | null => {
    if (cur === null || base === undefined || base === null || base <= 0) return null;
    return Number((((cur - base) / base) * 100).toFixed(1));
  };
  const deltaPts = (cur: number | null, base?: number | null): number | null => {
    if (cur === null || base === undefined || base === null) return null;
    return Number((cur - base).toFixed(2));
  };

  return {
    engagementRatePct,
    likeToViewPct,
    commentToViewPct,
    shareToViewPct,
    subConversionPct,
    retentionScorePct,
    missingFields,
    deltasVsBaseline: {
      viewsPct: deltaPct(raw.views24h, baseline?.views24h),
      retentionPts: deltaPts(retentionScorePct, baseline?.retentionScorePct),
      likeRatioPts: deltaPts(likeToViewPct, baseline?.likeToViewPct),
      subConvPts: deltaPts(subConversionPct, baseline?.subConversionPct),
      ctrPts: deltaPts(raw.ctrPct, baseline?.ctrPct),
    },
  };
}

export function diagnosePostRelease(
  raw: RawPostReleaseMetrics,
  processed: ProcessedMetrics,
  baselineViews?: number | null
): PerformanceDiagnosis {
  const findings: AnalystFinding[] = [];

  if (raw.durationSec !== null) {
    const durCheck = evaluateDurationVeto(raw.durationSec);
    if (durCheck.status === 'TOO_SHORT_VETO' || durCheck.status === 'TOO_LONG_VETO') {
      findings.push({
        area: 'Durasi',
        severity: 'Critical',
        diagnosis: durCheck.reason || 'Durasi berada di luar rentang aman.',
        action:
          durCheck.status === 'TOO_SHORT_VETO'
            ? 'Ganti format ke edukasi naratif 35–42 detik dengan 1 analogi visual.'
            : 'Pangkas 1 sub-poin atau pecah jadi seri Part 1 & Part 2.',
      });
    } else {
      findings.push({
        area: 'Durasi',
        severity: 'Healthy',
        diagnosis: `Durasi ${raw.durationSec.toFixed(1)}s berada di zona ${durCheck.status === 'OPTIMAL' ? 'optimal (35–42s)' : 'aman (30–45s)'}.`,
        action: 'Pertahankan rentang durasi ini di episode berikutnya.',
      });
    }
  }

  if (raw.ctrPct !== null && raw.ctrPct < 5.0) {
    findings.push({
      area: 'Hook & Cover',
      severity: 'Critical',
      diagnosis: `CTR rendah (${raw.ctrPct.toFixed(1)}%) — judul cover kemungkinan membocorkan jawaban (spoiler) atau terlalu literal datar.`,
      action: 'Ubah judul cover ke pola Open-Loop (Anti-Spoiler, 3–5 kata) yang nyambung dengan frame 00:00.',
    });
  }

  if (raw.stayedToWatchPct !== null && raw.stayedToWatchPct < 60) {
    findings.push({
      area: 'Hook & Cover',
      severity: 'Critical',
      diagnosis: `Stayed to Watch rendah (${raw.stayedToWatchPct.toFixed(1)}%) — penonton menggeser di 3 detik pertama.`,
      action: 'Ulangi hook dengan pola pematah asumsi 7–10 kata + teks layar 2–4 kata lulus uji mute.',
    });
  } else if (raw.views24h !== null && raw.views24h <= 1100 && raw.stayedToWatchPct === null) {
    findings.push({
      area: 'Hook & Cover',
      severity: 'Warning',
      diagnosis: `Views 24 jam mentok di ${raw.views24h.toLocaleString('en-US')} (zona uji awal ~1.000 views).`,
      action: 'Cek Stayed to Watch begitu data tersedia di Studio dan uji ulang hook pematah asumsi.',
    });
  }

  if (processed.retentionScorePct !== null && processed.retentionScorePct < TARGETS.retentionScorePct) {
    findings.push({
      area: 'Retensi 10–22s',
      severity: 'Critical',
      diagnosis: `Retensi isi ${processed.retentionScorePct.toFixed(1)}% masih di bawah target ≥70%. Kemungkinan terjadi kebocoran di detik 10–22.`,
      action: 'Jangan bocorkan payoff di 10s pertama. Suntikkan taruhan emosional di detik 8–18, tahan payoff hingga detik 28–34, dan ganti visual tiap 3 detik.',
    });
  } else if (processed.retentionScorePct !== null) {
    findings.push({
      area: 'Retensi 10–22s',
      severity: 'Healthy',
      diagnosis: `Retensi isi kuat (${processed.retentionScorePct.toFixed(1)}% ≥ 70%).`,
      action: 'Pertahankan ritme open loop bertingkat & pergeseran visual 3 detik.',
    });
  }

  if (processed.likeToViewPct !== null && processed.likeToViewPct < TARGETS.likeToViewPct) {
    findings.push({
      area: 'Emosi & Share',
      severity: 'Warning',
      diagnosis: `Like-to-View (${processed.likeToViewPct.toFixed(2)}%) masih di bawah target ≥1,50%. Cerita berpotensi terasa terlalu ensiklopedis.`,
      action: 'Perkuat Hybrid Formula "Fakta Sains + Taruhan Emosional", pertegas 1 analogi visual utama, dan tambah pemicu share implisit di detik 28–35.',
    });
  }

  if (processed.subConversionPct !== null && processed.subConversionPct < TARGETS.subConversionPct) {
    findings.push({
      area: 'Konversi Subscribe',
      severity: 'Warning',
      diagnosis: `Konversi subscribe (${processed.subConversionPct.toFixed(2)}%) masih di bawah target ≥0,40%.`,
      action: 'Pertegas manfaat follow @vethink dan tutup dengan dampak nyata ke kehidupan/anabul penonton sebelum seamless loop.',
    });
  }

  findings.push({
    area: 'Orisinalitas',
    severity: 'Healthy',
    diagnosis: 'Gunakan metrik channel sendiri sebagai patokan (abaikan mitos jam upload, frekuensi harian, atau jumlah tagar).',
    action: 'Pastikan ciri khas suara hangat @vethink terjaga untuk kesiapan YPP 1 Februari 2027.',
  });

  const criticalCount = findings.filter((f) => f.severity === 'Critical').length;
  const viewsBeatsBaseline =
    baselineViews && raw.views24h !== null && raw.views24h >= baselineViews * 1.4;
  const strongMetrics =
    (processed.retentionScorePct === null || processed.retentionScorePct >= TARGETS.retentionScorePct) &&
    (processed.likeToViewPct === null || processed.likeToViewPct >= TARGETS.likeToViewPct) &&
    criticalCount === 0;

  let decision: ScaleDecision = 'ITERATE';
  let headline = 'Iterasi terarah pada titik lemah sebelum mengganti topik inti.';
  let handoffPrompt = `Iterasi dari "${raw.title}" dengan hook pematah asumsi baru dan taruhan emosional lebih tajam`;

  if (viewsBeatsBaseline || (strongMetrics && (raw.views24h ?? 0) >= 2000)) {
    decision = 'SCALE';
    headline = `Performa unggul — buat sekuel sudut pandang baru dari "${raw.title}".`;
    handoffPrompt = `Sekuel sudut pandang baru dari video pemenang: "${raw.title}"`;
  } else if (criticalCount >= 2 || (raw.views24h !== null && raw.views24h < 700 && (processed.retentionScorePct ?? 100) < 55)) {
    decision = 'PIVOT';
    headline = `Data menunjukkan format/sudut cerita perlu diganti tegas (Pivot).`;
    handoffPrompt = `Pivot angle baru & lebih emosional untuk topik terkait "${raw.title}" (hindari struktur lama)`;
  }

  return { decision, headline, findings, handoffPrompt };
}

export function exportPostReleaseRow(
  raw: RawPostReleaseMetrics,
  processed: ProcessedMetrics,
  decision: ScaleDecision
): string {
  const f = (v: number | null, suffix = '') => (v === null ? '-' : `${v}${suffix}`);
  return [
    raw.recordedAt,
    raw.title.replace(/\t/g, ' '),
    f(raw.durationSec, 's'),
    f(raw.views24h),
    f(raw.likes),
    f(raw.comments),
    f(raw.shares),
    f(raw.newSubscribers),
    f(raw.stayedToWatchPct, '%'),
    f(raw.ctrPct, '%'),
    f(processed.engagementRatePct, '%'),
    f(processed.likeToViewPct, '%'),
    f(processed.subConversionPct, '%'),
    f(processed.retentionScorePct, '%'),
    decision,
  ].join('\t');
}
