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

export type SceneTheme =
  | 'auto'
  | 'cat'
  | 'dog'
  | 'thunder'
  | 'food'
  | 'germs'
  | 'heart'
  | 'shield'
  | 'myth'
  | 'clock'
  | 'chart'
  | 'warning'
  | 'endcard';

export type ActVisualMode = 'animation' | 'pexels' | 'hybrid';

export interface PexelsClip {
  id: number;
  query: string;
  title?: string;
  duration: number;
  width: number;
  height: number;
  thumbnailUrl: string;
  proxyVideoUrl: string;
  author: string;
  pexelsUrl: string;
  matchScore?: number;
  matchQuality?: 'high' | 'medium' | 'fallback';
  matchedQuery?: string;
  matchedTokens?: string[];
}

export type VethinkAnimMotion =
  | 'float'
  | 'bounce'
  | 'sway'
  | 'spin'
  | 'pulse'
  | 'blink'
  | 'drift'
  | 'rise'
  | 'shake'
  | 'none';

export type VethinkAnimQuality = 'default' | 'complex';

export interface VethinkAnimShape {
  c?: [number, number, number, number];
  d?: string;
  fill?: string | null;
  stroke?: string | null;
  w?: number;
}

export interface VethinkAnimPart {
  anim: VethinkAnimMotion;
  pivot: [number, number];
  amp: number;
  speed: number;
  delay: number;
  shapes: VethinkAnimShape[];
}

export interface VethinkAnimScene {
  title: string;
  bg: [string, string];
  parts: VethinkAnimPart[];
}

const VETHINK_ALLOWED_MOTIONS = new Set<VethinkAnimMotion>([
  'float',
  'bounce',
  'sway',
  'spin',
  'pulse',
  'blink',
  'drift',
  'rise',
  'shake',
  'none',
]);

function isSafeCanvasColor(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const c = raw.trim();
  if (!c) return false;
  return (
    /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(c) ||
    /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*[\d.]+)?\s*\)$/i.test(c) ||
    /^[a-zA-Z]{3,20}$/.test(c)
  );
}

function clampFinite(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeVethinkAnimScene(
  raw: unknown,
  fallbackTitle = 'Animasi Vethink'
): VethinkAnimScene | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.parts) || obj.parts.length === 0) return null;

  const bgArr = Array.isArray(obj.bg) ? obj.bg : [];
  const bg0 = isSafeCanvasColor(bgArr[0]) ? bgArr[0].trim() : '#e9e1ff';
  const bg1 = isSafeCanvasColor(bgArr[1]) ? bgArr[1].trim() : '#b9a6ff';
  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim().slice(0, 80)
      : fallbackTitle.trim().slice(0, 80) || 'Animasi Vethink';

  let shapeBudget = 80;
  const parts: VethinkAnimPart[] = [];

  for (const rawPart of obj.parts.slice(0, 16)) {
    if (!rawPart || typeof rawPart !== 'object' || shapeBudget <= 0) continue;
    const p = rawPart as Record<string, unknown>;
    const rawShapes = Array.isArray(p.shapes) ? p.shapes : [];
    const shapes: VethinkAnimShape[] = [];

    for (const rawShape of rawShapes) {
      if (shapeBudget <= 0 || !rawShape || typeof rawShape !== 'object') continue;
      const s = rawShape as Record<string, unknown>;
      const clean: VethinkAnimShape = {};

      if (Array.isArray(s.c) && s.c.length >= 4) {
        const cx = Number(s.c[0]);
        const cy = Number(s.c[1]);
        const rx = Math.abs(Number(s.c[2]));
        const ry = Math.abs(Number(s.c[3]));
        if (
          Number.isFinite(cx) &&
          Number.isFinite(cy) &&
          Number.isFinite(rx) &&
          Number.isFinite(ry)
        ) {
          clean.c = [cx, cy, rx, ry];
        } else {
          continue;
        }
      } else if (typeof s.d === 'string' && s.d.trim().length > 0) {
        clean.d = s.d.trim().slice(0, 1500);
      } else {
        continue;
      }

      if (isSafeCanvasColor(s.fill)) clean.fill = s.fill.trim();
      else if (s.fill === null) clean.fill = null;

      if (isSafeCanvasColor(s.stroke)) clean.stroke = s.stroke.trim();
      else if (s.stroke === null) clean.stroke = null;

      if (s.w !== undefined) {
        clean.w = clampFinite(s.w, 3, 0.5, 24);
      }

      shapes.push(clean);
      shapeBudget -= 1;
    }

    if (shapes.length === 0) continue;
    const rawAnim = typeof p.anim === 'string' ? p.anim.trim() : 'none';
    const anim: VethinkAnimMotion = VETHINK_ALLOWED_MOTIONS.has(rawAnim as VethinkAnimMotion)
      ? (rawAnim as VethinkAnimMotion)
      : 'none';
    const rawPivot = Array.isArray(p.pivot) && p.pivot.length >= 2 ? p.pivot : [180, 300];
    const px = Number.isFinite(Number(rawPivot[0])) ? Number(rawPivot[0]) : 180;
    const py = Number.isFinite(Number(rawPivot[1])) ? Number(rawPivot[1]) : 300;

    parts.push({
      anim,
      pivot: [px, py],
      amp: clampFinite(p.amp, 1, 0, 4),
      speed: clampFinite(p.speed, 1, 0, 6),
      delay: clampFinite(p.delay, 0, -10, 10),
      shapes,
    });
  }

  return parts.length > 0 ? { title, bg: [bg0, bg1], parts } : null;
}

export interface VisualDirectorActPlan {
  key: ReelActKey;
  visualMode: ActVisualMode;
  sceneTheme: Exclude<SceneTheme, 'auto'>;
  pexelsQuery: string;
  pexelsBackupQuery: string;
  pexelsSubject: string;
  vethinkPrompt: string;
  visualRationale: string;
  chipText?: string;
}

export interface VisualDirectorPlan {
  source: 'gemini' | 'heuristic';
  summary: string;
  acts: VisualDirectorActPlan[];
}

export function suggestVethinkAnimationPrompt(
  ideaTitle: string,
  act: StoryboardAct
): string {
  const manual = act.vethinkPrompt?.trim();
  if (manual) return manual.slice(0, 200);

  const actText = `${act.voiceOverLine} ${act.visualPrompt} ${act.chipText}`.toLowerCase();
  const fullText = `${ideaTitle} ${actText}`.toLowerCase();
  const hasDog = /\b(anjing|dog|puppy|guk|gonggong)\b/.test(fullText);
  const hasCat = /\b(kucing|cat|meong|kitten|anabul)\b/.test(fullText);
  const isPetTopic = hasDog || hasCat;
  const pet = hasDog && !hasCat ? 'anjing' : 'kucing';

  if (isPetTopic) {
    if (/petir|gluduk|guntur|badai/.test(actText)) {
      return `${pet} oranye meringkuk ketakutan menutup telinga saat kilat petir menyambar`;
    }
    if (/kembang api|firework/.test(actText)) {
      return `${pet} panik melihat kembang api warna-warni meledak di jendela malam`;
    }
    if (/telinga|frekuensi|suara|dengar/.test(actText)) {
      return `kepala ${pet} menoleh tajam dengan gelombang suara bergetar di dekat telinganya`;
    }
    if (/sembunyi|ngumpet|selimut|kotak|kolong/.test(actText)) {
      return `${pet} mengintip cemas dari bawah selimut lembut`;
    }
    if (/tidur|sleep|ngantuk|rebah/.test(actText)) {
      return `${pet} tidur nyenyak melingkar di bantal hangat dengan gelembung zzz`;
    }
    if (/dokter hewan|klinik|vaksin|suntik/.test(actText)) {
      return `stetoskop dan ${pet} duduk tenang di meja pemeriksaan klinik hewan`;
    }
    if (/obat|pil|kapsul|sirup|parasetamol|racun/.test(actText)) {
      return `botol obat merah dengan tanda silang peringatan di dekat ${pet} cemas`;
    }
    if (/bakteri|virus|kuman|mikroskop|parasit|cacing|kutu/.test(actText)) {
      return `kaca pembesar menyorot kuman hijau berenang di sebelah ${pet}`;
    }
    if (/cokelat|chocolate/.test(actText)) {
      return `batang cokelat dengan tanda peringatan merah berkedip di dekat ${pet}`;
    }
    if (/minum|air|dehidrasi/.test(actText)) {
      return `${pet} minum air segar dari mangkuk keramik biru`;
    }
    if (/makan|mangkuk|pakan|snack|tulang/.test(actText)) {
      return `mangkuk makanan ${pet} mengepul hangat dengan uap lembut`;
    }
    if (/jantung|hati|peluk|sayang|manja|cinta|tenang|aman/.test(actText)) {
      return `${pet} tersenyum nyaman dikelilingi hati pastel mengambang`;
    }
    if (/panik|takut|stres|cemas|gemetar/.test(actText)) {
      return `${pet} kaget bergetar dengan mata bulat dan tetes keringat biru`;
    }
    if (/sakit|muntah|lemas|diare/.test(actText)) {
      return `${pet} lemas berbaring di bantal dengan bintang pusing di atas kepala`;
    }
    if (/senang|sehat|aktif|main|lompat/.test(actText)) {
      return `${pet} melompat ceria mengejar bola mainan warna pastel`;
    }
    return `${pet} lucu berekspresi penasaran dengan tanda tanya mengambang`;
  }

  // Non-pet domain concrete visual prompts
  if (/kopi|coffee|kafein/.test(actText)) return 'cangkir kopi hangat mengepul dengan uap berputar';
  if (/masak|dapur|resep|wajan|goreng/.test(actText)) return 'wajan hangat mengepul dengan bahan makanan melompat';
  if (/uang|rupiah|gaji|investasi|finansial|tabung|rpm|pendapatan|cuan/.test(actText)) {
    return 'koin emas berputar masuk ke celengan dengan grafik naik';
  }
  if (/ctr|retensi|grafik|statistik|views|penonton|persen|data|analitik/.test(actText)) {
    return 'grafik batang naik tinggi dengan panah hijau menyala';
  }
  if (/kamera|studio|rekam|syuting|lampu|konten|video/.test(actText)) {
    return 'kamera video studio berkedip lampu merah merekam';
  }
  if (/mikrofon|audio|suara|podcast|voice/.test(actText)) {
    return 'mikrofon kondensor studio dengan gelombang suara berwarna';
  }
  if (/laptop|edit|komputer|coding|aplikasi|software/.test(actText)) {
    return 'laptop terbuka menampilkan timeline video bergerak';
  }
  if (/jam|detik|menit|waktu|timer|cepat|lambat|durasi/.test(actText)) {
    return 'jam stopwatch merah berdetak kencang dengan percikan energi';
  }
  if (/bakteri|virus|kuman|mikroskop|lab|sains|sel/.test(actText)) {
    return 'mikroskop laboratorium menyorot partikel bercahaya';
  }
  if (/bahaya|awas|peringatan|darurat|kesalahan|gagal|drop|turun/.test(actText)) {
    return 'segitiga peringatan kuning bergetar dengan tanda seru merah';
  }
  if (/mitos|fakta|salah|benar|banding|versus|\bvs\b/.test(actText)) {
    return 'tanda silang merah bersebelahan dengan centang hijau memantul';
  }
  if (/jantung|hati|emosi|sayang|cerita|penonton|share/.test(actText)) {
    return 'hati pastel berdenyut hangat memancarkan cahaya lembut';
  }
  if (/lampu|ide|solusi|tips|rahasia|kunci/.test(actText)) {
    return 'lampu bohlam kuning menyala terang dengan kilau bintang';
  }

  const rawPhrase = `${act.visualPrompt || ''} ${act.chipText || ''}`
    .replace(/^\d+\.\s*/, '')
    .replace(/["'“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (rawPhrase.length >= 6) {
    return rawPhrase.slice(0, 120);
  }
  return (act.voiceOverLine || ideaTitle).replace(/\s+/g, ' ').trim().slice(0, 120) || 'ikon edukasi bergerak halus';
}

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
  sceneTheme?: SceneTheme;
  visualMode?: ActVisualMode;
  pexelsQuery?: string;
  pexelsBackupQuery?: string;
  pexelsSubject?: string;
  pexelsClip?: PexelsClip | null;
  vethinkPrompt?: string;
  vethinkScene?: VethinkAnimScene | null;
  visualRationale?: string;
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

export interface TransferredVoAudio {
  url: string;
  dataUrl: string;
  mimeType: string;
  name: string;
  durationSec: number | null;
  voiceName: string;
}

export interface DerivedActVisuals {
  hookBadge: string;
  hookSub: string;
  compareLeftLabel: string;
  compareLeftText: string;
  compareRightLabel: string;
  compareRightText: string;
  beats: [string, string, string];
  metricLeftLabel: string;
  metricRightLabel: string;
  metricValueText: string;
  twistText: string;
  ctaText: string;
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

function countWordsSimple(text: string): number {
  return text
    .replace(/<[^>]+>/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * Proportionally stretches or compresses storyboard act durations so their
 * total matches the exact voice-over audio duration based on each act's script word count.
 */
export function syncActsToVoDuration(
  acts: StoryboardAct[],
  targetTotalSec: number
): StoryboardAct[] {
  if (acts.length === 0) return acts;
  if (!Number.isFinite(targetTotalSec) || targetTotalSec <= 0) {
    return recalcActStarts(acts);
  }

  const safeTotal = Number(Math.max(acts.length * 1.5, targetTotalSec).toFixed(1));
  const weights = acts.map((act, idx) => {
    const words = countWordsSimple(act.voiceOverLine);
    // Keep slight breathing room for hook (idx 0) and CTA/end card (last)
    const bonus = idx === 0 ? 1.5 : idx === acts.length - 1 ? 2.5 : 0;
    return Math.max(3, words + bonus);
  });
  const totalWeight = weights.reduce((s, w) => s + w, 0);

  let remaining = safeTotal;
  const rawDurations = acts.map((_, idx) => {
    if (idx === acts.length - 1) {
      return Number(Math.max(1.5, remaining).toFixed(1));
    }
    const share = (weights[idx] / totalWeight) * safeTotal;
    const minLeft = (acts.length - 1 - idx) * 1.5;
    const clamped = Math.min(safeTotal - minLeft, Math.max(1.5, share));
    const rounded = Number(clamped.toFixed(1));
    remaining = Number((remaining - rounded).toFixed(1));
    return rounded;
  });

  // Correct tiny rounding drift on the longest act so sum matches targetTotalSec
  const sum = Number(rawDurations.reduce((s, d) => s + d, 0).toFixed(1));
  const drift = Number((safeTotal - sum).toFixed(1));
  if (drift !== 0) {
    const longestIdx = rawDurations.reduce(
      (best, cur, i, arr) => (cur > arr[best] ? i : best),
      0
    );
    rawDurations[longestIdx] = Number(Math.max(1.5, rawDurations[longestIdx] + drift).toFixed(1));
  }

  let cursor = 0;
  return acts.map((act, idx) => {
    const startSec = Number(cursor.toFixed(1));
    const durationSec = rawDurations[idx];
    cursor += durationSec;
    return { ...act, startSec, durationSec };
  });
}

function splitLineIntoThreeBeats(text: string): [string, string, string] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return ['Poin 1: Pembuka', 'Poin 2: Mekanisme', 'Poin 3: Dampak nyata'];
  }
  const byDelim = clean
    .split(/[.;:!?•\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);

  if (byDelim.length >= 3) {
    return [
      truncateAtWord(byDelim[0], 34),
      truncateAtWord(byDelim[1], 34),
      truncateAtWord(byDelim[2], 34),
    ];
  }

  const words = clean.split(' ').filter(Boolean);
  if (words.length >= 6) {
    const chunk = Math.ceil(words.length / 3);
    return [
      truncateAtWord(words.slice(0, chunk).join(' '), 34),
      truncateAtWord(words.slice(chunk, chunk * 2).join(' '), 34),
      truncateAtWord(words.slice(chunk * 2).join(' '), 34),
    ];
  }

  return [
    truncateAtWord(clean, 34),
    'Tempo visual tiap 3 detik',
    'Fakta & bukti utama',
  ];
}

export function extractScriptVisuals(
  idea: ContentIdea,
  act: StoryboardAct
): DerivedActVisuals {
  const vo = act.voiceOverLine.replace(/\s+/g, ' ').trim();
  const prompt = act.visualPrompt.replace(/\s+/g, ' ').trim();
  const numMatch = vo.match(/(\d+(?:[.,]\d+)?\s*(?:%|detik|dtk|s|x|kali|juta|ribu)?)/i);
  const clauses = vo
    .split(/[,;—–]|\b(?:tapi|namun|sedangkan|bukan|melainkan|padahal)\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);

  return {
    hookBadge: truncateAtWord(act.chipText || idea.strategyType, 26),
    hookSub: truncateAtWord(prompt || idea.title, 44),
    compareLeftLabel: 'SEBELUM',
    compareLeftText: truncateAtWord(clauses[0] || 'Asumsi awal', 18),
    compareRightLabel: 'SESUDAH',
    compareRightText: truncateAtWord(clauses[1] || act.chipText || 'Fakta inti', 18),
    beats: splitLineIntoThreeBeats(vo || prompt),
    metricLeftLabel: 'Awal',
    metricRightLabel: truncateAtWord(act.chipText || 'Inti VO', 18),
    metricValueText: numMatch ? numMatch[1] : `${act.durationSec.toFixed(1)}s`,
    twistText: truncateAtWord(vo || prompt || 'Fakta penting terungkap', 42),
    ctaText: truncateAtWord(vo || 'Follow dan serap semua ilmunya!', 42),
  };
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
