import type { DeepChannelAnalysis } from './deepAnalysis';
import type { CreatorChannel, VideoMetric } from '../types/studio';

export type ClaimConfidence = 'High' | 'Medium' | 'Low';

export type ReelActKey =
  | 'hook'
  | 'analogy'
  | 'mechanism'
  | 'climax'
  | 'twist'
  | 'payoff';

export interface StoryboardAct {
  key: ReelActKey;
  label: string;
  startSec: number;
  durationSec: number;
  visualPrompt: string;
  voiceOverLine: string;
  chipText: string;
  claimConfidence: ClaimConfidence;
  claimNote?: string;
}

export interface ContentIdea {
  id: string;
  sourceVideoId?: string;
  sourceVideoTitle: string;
  strategyType: 'Breakout Sequel' | 'Packaging Upgrade' | 'Retention Re-cut' | 'Monetization Lead';
  title: string;
  hookLine: string;
  targetFormat: 'Reel / Short 9:16 (35–42s)' | 'Reel / Short 9:16 (60–70s)' | 'Long-form (10–14 min)';
  rationale: string;
  expectedLift: string;
  upgrades: string[];
  acts: StoryboardAct[];
  createdAt: string;
}

export const UPGRADE_BACKLOG_ITEMS = [
  'Siklus jalan tokoh & ekspresi wajah per emosi (senang/panik/sakit)',
  'Kamera pan/dolly mengikuti objek & zoom-in pada angka penting',
  'Bayangan dinamis & sumber cahaya (lampu/matahari) yang bergerak',
  'Tekstur sederhana (serat kayu, ubin, rumput berlapis) & objek latar hidup',
  'Transisi bertema (wipe daun, tetes air, lonceng sesuai topik)',
  'Angka berhitung naik (count-up) & bar terisi sinkron ucapan',
  'Efek ucapan sederhana pada hewan/karakter bercerita',
  'Ikon infografis animasi konsisten (checklist, centang, tanda silang)',
] as const;

export const QA_CHECKLIST_ITEMS = [
  { id: 'edge-safe', group: 'Visual', text: 'Tidak ada chip/teks terpotong di tepi (konten penting di x 14–346).' },
  { id: 'subtitle-safe', group: 'Visual', text: 'Tokoh/objek penting tidak tertutup subtitle (area y ≥ 470).' },
  { id: 'always-moving', group: 'Visual', text: 'Setiap babak memiliki gerak (napas, kedip, partikel, parallax).' },
  { id: 'transform-safe', group: 'Visual', text: 'Tidak ada konflik atribut transform vs animasi CSS.' },
  { id: 'watermark', group: 'Visual', text: 'Watermark @handle di kiri atas tanpa ikon; end card berlogo.' },
  { id: 'number-match', group: 'Visual', text: 'Angka di layar sama persis dengan yang diucapkan di voice-over.' },
  { id: 'timing-sync', group: 'Waktu', text: 'Pergantian babak pas dengan kalimat dan kalimat akhir ada di end card.' },
  { id: 'claims-labeled', group: 'Isi', text: 'Klaim angka/fakta diberi label [High/Medium/Low confidence].' },
  { id: 'tech-spec', group: 'Teknis', text: 'Target 360×640 → 1080×1920, 30 fps, durasi sama dengan audio.' },
] as const;

function pickUpgrades(seed: number): string[] {
  const result: string[] = [];
  for (let i = 0; i < 4; i++) {
    result.push(UPGRADE_BACKLOG_ITEMS[(seed + i * 2) % UPGRADE_BACKLOG_ITEMS.length]);
  }
  return result;
}

export function recalcActStarts(acts: StoryboardAct[]): StoryboardAct[] {
  let cursor = 0;
  return acts.map((act) => {
    const startSec = Number(cursor.toFixed(1));
    const durationSec = Math.max(3, Number(act.durationSec) || 6);
    cursor += durationSec;
    return { ...act, startSec, durationSec };
  });
}

function truncateAtWord(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > Math.floor(maxChars * 0.5) ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.replace(/[\s,;:–-]+$/, '')}…`;
}

function buildActsFromVideo(
  video: VideoMetric,
  channel: CreatorChannel,
  strategyType: ContentIdea['strategyType'],
  hookLine: string
): StoryboardAct[] {
  const cleanTitle = truncateAtWord(video.title, 58);
  const viewText = video.views.toLocaleString('en-US');
  const ctrText = `${video.ctrPct.toFixed(1)}%`;
  const retText = `${video.avgPctViewed.toFixed(1)}%`;

  const acts: StoryboardAct[] = [
    {
      key: 'hook',
      label: '1. Hook',
      startSec: 0,
      durationSec: 8,
      visualPrompt: `Close-up dinamis objek utama "${cleanTitle}" dengan zoom halus 1.05x dan partikel latar.`,
      voiceOverLine: hookLine,
      chipText: strategyType === 'Breakout Sequel' ? 'PART 2 LEBIH TAJAM' : 'JANGAN SALAH LANGKAH',
      claimConfidence: 'High',
      claimNote: `Data performa dasar berasal dari video ${viewText} views.`,
    },
    {
      key: 'analogy',
      label: '2. Analogi',
      startSec: 8,
      durationSec: 10,
      visualPrompt: 'Perumpamaan sehari-hari di sebelah kiri-kanan (split compare) dengan parallax latar.',
      voiceOverLine: `Bayangkan proses di balik "${cleanTitle}" seperti sistem harian yang sering kita abaikan.`,
      chipText: 'ANALOGI SEDERHANA',
      claimConfidence: 'High',
    },
    {
      key: 'mechanism',
      label: '3. Mekanisme Inti',
      startSec: 18,
      durationSec: 18,
      visualPrompt: 'Tiga langkah bernomor muncul bertahap di y=100/134/168 dengan ikon centang animasi.',
      voiceOverLine: 'Ada tiga titik penentu: pembuka 3 detik pertama, tempo visual di tengah, dan bukti nyata sebelum penutup.',
      chipText: '3 TITIK PENENTU',
      claimConfidence: 'High',
    },
    {
      key: 'climax',
      label: '4. Klimaks',
      startSec: 36,
      durationSec: 12,
      visualPrompt: `Grafik bar naik (count-up) menampilkan CTR ${ctrText} dan retensi ${retText} sebagai pembanding.`,
      voiceOverLine:
        strategyType === 'Packaging Upgrade'
          ? `Video aslinya bertahan di ${retText} retensi, namun CTR ${ctrText} masih bisa didorong lebih tinggi.`
          : `Dengan pola baru ini, target CTR naik di atas ${ctrText} dan durasi tonton melampaui ${retText}.`,
      chipText: `CTR ${ctrText} · RET ${retText}`,
      claimConfidence: channel.source === 'YouTube API' ? 'Low' : 'High',
      claimNote:
        channel.source === 'YouTube API'
          ? 'Perlu verifikasi lewat ekspor CSV YouTube Studio (API publik hanya menyediakan views).'
          : 'Mengacu langsung ke metrik video yang terhubung.',
    },
    {
      key: 'twist',
      label: '5. Twist',
      startSec: 48,
      durationSec: 10,
      visualPrompt: 'Transisi cepat ke tanda peringatan kecil (tanpa memotong y≥470) menyoroti kesalahan umum.',
      voiceOverLine: 'Kesalahan paling sering bukan di kualitas produksi, tapi intro terlalu panjang sebelum janji judul terjawab.',
      chipText: 'KESALAHAN UMUM',
      claimConfidence: 'Medium',
      claimNote: 'Observasi pola umum retensi video pendek; perlu diuji di audiens spesifik channel.',
    },
    {
      key: 'payoff',
      label: '6. Payoff + End Card',
      startSec: 58,
      durationSec: 10,
      visualPrompt: `Ringkasan praktis 1 kalimat, loop kembali ke hook, lalu end card dengan logo ${channel.handle}.`,
      voiceOverLine: 'Follow dan serap semua ilmunya!',
      chipText: channel.handle,
      claimConfidence: 'High',
    },
  ];

  return recalcActStarts(acts);
}

export function generateIdeasFromAnalysis(
  channel: CreatorChannel,
  analysis: DeepChannelAnalysis
): ContentIdea[] {
  const today = new Date().toISOString().slice(0, 10);
  const ideas: ContentIdea[] = [];

  const breakouts = analysis.outliers.filter((o) => o.bucket === 'Breakout').slice(0, 2);
  const packaging = analysis.outliers.filter((o) => o.bucket === 'Packaging Fix').slice(0, 2);
  const retention = analysis.outliers.filter((o) => o.bucket === 'Retention Fix').slice(0, 1);

  breakouts.forEach((item, idx) => {
    const shortTitle = truncateAtWord(item.video.title, 46);
    const hookLine = `Kenapa "${shortTitle}" tembus ${item.video.views.toLocaleString('en-US')} views? Ini versi ringkas 60 detiknya.`;
    ideas.push({
      id: `idea-breakout-${item.video.id}`,
      sourceVideoId: item.video.id,
      sourceVideoTitle: item.video.title,
      strategyType: 'Breakout Sequel',
      title: `Reel Ringkas: Intisari "${truncateAtWord(item.video.title, 42)}"`,
      hookLine,
      targetFormat: 'Reel / Short 9:16 (60–70s)',
      rationale: `Video ini unggul ${item.viewsVsMedianPct >= 0 ? '+' : ''}${item.viewsVsMedianPct}% dari median channel. Turunkan jadi format vertikal 6 babak untuk menjangkau audiens baru.`,
      expectedLift: '+20%–35% jangkauan audiens baru',
      upgrades: pickUpgrades(idx),
      acts: buildActsFromVideo(item.video, channel, 'Breakout Sequel', hookLine),
      createdAt: today,
    });
  });

  packaging.forEach((item, idx) => {
    const hookLine = `Mayoritas penonton melewatkan video ini di beranda — padahal retensinya tembus ${item.video.avgPctViewed.toFixed(1)}%.`;
    ideas.push({
      id: `idea-pack-${item.video.id}`,
      sourceVideoId: item.video.id,
      sourceVideoTitle: item.video.title,
      strategyType: 'Packaging Upgrade',
      title: `Hook Ulang & Re-cut: "${truncateAtWord(item.video.title, 40)}"`,
      hookLine,
      targetFormat: 'Reel / Short 9:16 (60–70s)',
      rationale: `Retensi kuat (${item.video.avgPctViewed.toFixed(1)}%) tapi CTR masih ${item.video.ctrPct.toFixed(1)}% (di bawah median ${analysis.medianCtrPct.toFixed(1)}%). Buat ulang pembuka visual yang jauh lebih kontras.`,
      expectedLift: '+1.0–1.5 pts CTR pada distribusi baru',
      upgrades: pickUpgrades(idx + 2),
      acts: buildActsFromVideo(item.video, channel, 'Packaging Upgrade', hookLine),
      createdAt: today,
    });
  });

  retention.forEach((item, idx) => {
    const hookLine = `Langsung ke inti dalam 3 detik: rahasia cepat dari "${truncateAtWord(item.video.title, 40)}".`;
    ideas.push({
      id: `idea-ret-${item.video.id}`,
      sourceVideoId: item.video.id,
      sourceVideoTitle: item.video.title,
      strategyType: 'Retention Re-cut',
      title: `Versi Tanpa Basa-Basi: "${truncateAtWord(item.video.title, 38)}"`,
      hookLine,
      targetFormat: 'Reel / Short 9:16 (60–70s)',
      rationale: `CTR sudah menarik (${item.video.ctrPct.toFixed(1)}%), namun retensi tertahan di ${item.video.avgPctViewed.toFixed(1)}%. Pangkas intro dan perkuat ritme visual tiap 4–6 detik.`,
      expectedLift: '+5%–8% retensi rata-rata',
      upgrades: pickUpgrades(idx + 4),
      acts: buildActsFromVideo(item.video, channel, 'Retention Re-cut', hookLine),
      createdAt: today,
    });
  });

  if (ideas.length === 0) {
    const fallbackVideo: VideoMetric = channel.videos[0] ?? {
      id: 'default-seed',
      title: `Panduan Cepat ${channel.name}`,
      publishedAt: today,
      format: 'Long-form',
      durationSec: 600,
      views: Math.max(10_000, analysis.medianViews),
      impressions: 120_000,
      ctrPct: analysis.medianCtrPct || 5.4,
      avgViewDurationSec: 300,
      avgPctViewed: analysis.medianRetentionPct || 50,
      watchHours: 800,
      subscribersGained: 120,
      revenueUsd: 120,
      rpmUsd: 6.5,
      returningViewerPct: 48,
      trafficSource: 'Browse',
      retentionCurve: [],
    };
    const hookLine = `Tiga hal paling penting tentang ${channel.niche} yang jarang dijelaskan dengan jujur.`;
    ideas.push({
      id: `idea-growth-${channel.id}`,
      sourceVideoTitle: fallbackVideo.title,
      strategyType: 'Monetization Lead',
      title: `Edukasi 6 Babak: Seri Utama ${channel.name}`,
      hookLine,
      targetFormat: 'Reel / Short 9:16 (60–70s)',
      rationale: `Gunakan durasi optimal (${analysis.optimalDurationLabel}) sebagai video panjang, lalu potong jadi Reel 6 babak sebagai pintu masuk penonton baru.`,
      expectedLift: '+15% konversi ke video panjang',
      upgrades: pickUpgrades(1),
      acts: buildActsFromVideo(fallbackVideo, channel, 'Monetization Lead', hookLine),
      createdAt: today,
    });
  }

  return ideas;
}

export function exportStoryboardMarkdown(idea: ContentIdea, watermarkHandle: string): string {
  const totalSec = idea.acts.reduce((s, a) => s + a.durationSec, 0);
  const rows = idea.acts
    .map(
      (a) =>
        `| ${a.label} (${a.startSec}–${a.startSec + a.durationSec} dtk) | ${a.visualPrompt.replace(/\|/g, '/')} | ${a.chipText.replace(/\|/g, '/')} | [${a.claimConfidence} confidence] |`
    )
    .join('\n');

  const upgradeList = idea.upgrades.map((u) => `- ${u}`).join('\n');
  const scriptLines = idea.acts.map((a) => a.voiceOverLine).join('\n');

  return `# Storyboard: ${idea.title}

**Watermark:** ${watermarkHandle} (kiri atas, tanpa ikon)
**Format:** ${idea.targetFormat} · Total ${totalSec} detik (${totalSec * 30} frame @ 30 fps)
**Sumber Ide:** ${idea.sourceVideoTitle} (${idea.strategyType})

| Babak | Visual + Pesan | Chip di Layar | Verifikasi Klaim |
|---|---|---|---|
${rows}

## Naskah Voice-Over (1 kalimat per baris)
${scriptLines}

## Upgrade Animasi Terpilih
${upgradeList}

## QA Checklist
${QA_CHECKLIST_ITEMS.map((item) => `- [ ] (${item.group}) ${item.text}`).join('\n')}
`;
}

export function exportScriptTxt(idea: ContentIdea): string {
  return idea.acts.map((a) => a.voiceOverLine.trim()).filter(Boolean).join('\n');
}
