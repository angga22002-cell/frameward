import {
  extractScriptVisuals,
  type ActVisualMode,
  type ContentIdea,
  type SceneTheme,
  type StoryboardAct,
} from './contentLab';
import { drawVethinkAnimScene } from './vethinkAnimRenderer';

export const DEFAULT_VETHINK_NAME = '@Vethink.id';
export const DEFAULT_VETHINK_LOGO_URL = '/assets/aistudio/vethink-logo_d22952f4.png';

export const ACT_VISUAL_MODE_OPTIONS: ReadonlyArray<{ value: ActVisualMode; label: string }> = [
  { value: 'hybrid', label: 'Gabungan (Pexels + Animasi)' },
  { value: 'pexels', label: 'Video Pexels Penuh' },
  { value: 'animation', label: 'Animasi 2D Saja' },
];

export const SCENE_THEME_OPTIONS: ReadonlyArray<{ value: SceneTheme; label: string }> = [
  { value: 'auto', label: 'Otomatis dari Script' },
  { value: 'cat', label: 'Animasi Kucing' },
  { value: 'dog', label: 'Animasi Anjing' },
  { value: 'thunder', label: 'Petir / Suara Keras' },
  { value: 'food', label: 'Makanan / Racun' },
  { value: 'germs', label: 'Kuman / Mikroskop' },
  { value: 'heart', label: 'Emosi / Kasih Sayang' },
  { value: 'shield', label: 'Medis / Pencegahan' },
  { value: 'myth', label: 'Mitos vs Fakta' },
  { value: 'clock', label: 'Waktu / Timer' },
  { value: 'chart', label: 'Grafik / Angka' },
  { value: 'warning', label: 'Peringatan / Bahaya' },
  { value: 'endcard', label: 'End Card Logo' },
];

export type PetMood = 'calm' | 'happy' | 'panic' | 'sick';

export function suggestPexelsQuery(
  ideaTitle: string,
  act: StoryboardAct,
  resolvedTheme: Exclude<SceneTheme, 'auto'>
): string {
  const manual = act.pexelsQuery?.trim();
  if (manual) return manual;

  const actText = `${act.voiceOverLine} ${act.visualPrompt} ${act.chipText}`.toLowerCase();
  const fullText = `${ideaTitle} ${actText}`.toLowerCase();
  const isDog = /anjing|dog|puppy|guk|gonggong/.test(fullText) && !/kucing|cat|meong/.test(fullText);
  const isCat = /kucing|cat|meong|kitten/.test(fullText);

  // Act-specific visual phrase matches first (creates unique footage per act!)
  if (/kembang api|firework/.test(actText)) return 'fireworks night sky';
  if (/petir|gluduk|guntur|badai|storm/.test(actText)) return 'thunderstorm rain window';
  if (/hujan|rain/.test(actText)) return 'rain droplets window';
  if (/telinga|ear/.test(actText) && isCat) return 'cat ears close up';
  if (/telinga|ear/.test(actText) && isDog) return 'dog ears close up';
  if (/sembunyi|ngumpet|kolong|kotak|blanket|selimut/.test(actText) && isCat) return 'cat hiding blanket';
  if (/tidur|sleep|ngantuk|rebah/.test(actText) && isCat) return 'cat sleeping cozy';
  if (/tidur|sleep/.test(actText) && isDog) return 'dog sleeping cozy';
  if (/lari|kabur|lompat|play|main/.test(actText) && isDog) return 'dog running park';
  if (/lari|kabur|lompat|main/.test(actText) && isCat) return 'cat playing indoors';
  if (/vaksin|suntik|dokter hewan|klinik|vet/.test(actText)) return 'veterinarian examining pet';
  if (/obat|pil|kapsul|sirup|medis/.test(actText)) return 'medicine bottle doctor';
  if (/mikroskop|bakteri|virus|kuman|parasit|lab/.test(actText)) return 'microscope bacteria lab';
  if (/cokelat|chocolate/.test(actText)) return 'dark chocolate close up';
  if (/minum|air|dehidrasi/.test(actText) && (isCat || isDog)) return 'pet drinking water';
  if (/makan|mangkuk|pakan|kibble|snack/.test(actText) && isDog) return 'dog eating bowl';
  if (/makan|mangkuk|pakan|kibble|snack/.test(actText) && isCat) return 'cat eating food';
  if (/elus|belai|peluk|sayang|manja/.test(actText) && isCat) return 'person petting cat';
  if (/elus|belai|peluk|sayang|manja/.test(actText) && isDog) return 'happy dog owner hug';
  if (/dapur|masak|cook|kitchen/.test(actText)) return 'cooking kitchen chef';
  if (/kamera|studio|rekam|record|mic|mikrofon/.test(actText)) return 'creator microphone studio';
  if (/uang|rupiah|investasi|finance|budget|tabung/.test(actText)) return 'finance money desk';
  if (/laptop|edit|komputer|kerja|desk/.test(actText)) return 'working laptop desk';
  if (/grafik|statistik|ctr|retensi|persen|data/.test(actText)) return 'analytics chart screen';
  if (/kopi|coffee/.test(actText)) return 'pouring coffee morning';

  // Theme-based fallback with subtle variation per act key so consecutive acts differ
  if (resolvedTheme === 'thunder') return 'lightning dark clouds';
  if (resolvedTheme === 'food') return isDog ? 'dog treat snack' : isCat ? 'cat food bowl' : 'healthy food table';
  if (resolvedTheme === 'germs') return 'laboratory science microscope';
  if (resolvedTheme === 'shield') return isDog || isCat ? 'pet care vet clinic' : 'doctor healthcare clinic';
  if (resolvedTheme === 'heart') return isDog ? 'golden retriever owner love' : isCat ? 'cute cat cuddling' : 'warm sunlight love';
  if (resolvedTheme === 'cat') {
    if (/panik|takut|stres|gemetar|cemas/.test(actText)) return 'scared cat indoors';
    if (act.key === 'hook') return 'cat staring camera';
    if (act.key === 'analogy') return 'cat looking window';
    return 'cute cat portrait';
  }
  if (resolvedTheme === 'dog') {
    if (/panik|takut|stres|gemetar|cemas/.test(actText)) return 'sad dog indoors';
    if (act.key === 'hook') return 'dog staring camera';
    if (act.key === 'analogy') return 'dog looking window';
    return 'cute dog portrait';
  }
  if (resolvedTheme === 'myth') return 'person thinking home';
  if (resolvedTheme === 'clock') return 'clock ticking close up';
  if (resolvedTheme === 'chart') return 'business graph laptop';
  if (resolvedTheme === 'warning') {
    if (isDog) return 'dog worried close up';
    if (isCat) return 'cat wide eyes close up';
    return 'red warning light dark';
  }
  return 'minimalist dark studio';
}

export interface RenderReelOptions {
  idea: ContentIdea;
  watermark: string;
  logoUrl?: string | null;
  audioUrl?: string | null;
  onProgress?: (pct: number, currentSec: number, totalSec: number) => void;
  signal?: AbortSignal;
}

export interface RenderReelResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  ext: 'mp4' | 'webm';
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(x: number): number {
  const t = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function wrapTokens(
  text: string,
  progress: number,
  maxChars = 32
): Array<Array<{ word: string; active: boolean; current: boolean }>> {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const activeIdx = Math.floor(Math.min(0.999, Math.max(0, progress)) * words.length);
  const lines: Array<Array<{ word: string; active: boolean; current: boolean }>> = [];
  let cur: Array<{ word: string; active: boolean; current: boolean }> = [];
  let len = 0;

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    if (len + word.length + 1 > maxChars && cur.length > 0) {
      lines.push(cur);
      cur = [];
      len = 0;
    }
    cur.push({ word, active: i <= activeIdx, current: i === activeIdx });
    len += word.length + 1;
  }
  if (cur.length > 0) lines.push(cur);
  return lines.slice(0, 4);
}

function detectPetType(text: string): 'cat' | 'dog' | null {
  const lower = text.toLowerCase();
  const hasDog = /\b(anjing|dog|puppy|guk|gonggong)\b/.test(lower);
  const hasCat = /\b(kucing|cat|meong|kitten|anabul)\b/.test(lower);
  if (hasDog && !hasCat) return 'dog';
  if (hasCat) return 'cat';
  return null;
}

function detectPetMood(text: string): PetMood {
  const lower = text.toLowerCase();
  if (/panik|takut|stres|gemetar|lari|kaget|kabur|petir|kembang api|cemas|bahaya|darurat|jerit/.test(lower)) {
    return 'panic';
  }
  if (/sakit|muntah|diare|lemas|demam|infeksi|racun|bakteri|virus|luka|keracunan|gatal|cacing|kutu/.test(lower)) {
    return 'sick';
  }
  if (/sayang|nyaman|tenang|sehat|aman|peluk|senang|percaya|bahagia|manja|elus|sembuh/.test(lower)) {
    return 'happy';
  }
  return 'calm';
}

export function resolveSceneTheme(
  act: StoryboardAct,
  actIdx: number,
  totalActs: number,
  ideaTitle: string
): Exclude<SceneTheme, 'auto'> {
  if (act.sceneTheme && act.sceneTheme !== 'auto') {
    return act.sceneTheme;
  }
  if (actIdx === totalActs - 1) return 'endcard';

  const actText = `${act.voiceOverLine} ${act.visualPrompt} ${act.chipText}`.toLowerCase();
  const fullText = `${ideaTitle} ${actText}`.toLowerCase();
  const pet = detectPetType(fullText);

  if (/petir|gluduk|guntur|kembang api|suara keras|bising|gelombang suara|frekuensi/.test(actText)) {
    return 'thunder';
  }
  if (/bakteri|virus|kuman|mikroskop|parasit|jamur|kutu|cacing|infeksi|lepto|sel /.test(actText)) {
    return 'germs';
  }
  if (/makan|makanan|daging|tulang|cokelat|susu|minum|mangkuk|snack|diet|puasa|kibble|pakan|bawang|anggur|kopi|masak|dapur|resep/.test(actText)) {
    return 'food';
  }
  if (/vaksin|steril|obat|dokter|klinik|perisai|lindungi|cegah|pencegahan|imun|aman|tips|solusi|lakukan/.test(actText)) {
    return 'shield';
  }
  if (/mitos|fakta|bukan |salah kaprah|kebalik|sebenarnya|padahal|banding|versus|\bvs\b|asumsi/.test(actText)) {
    return 'myth';
  }
  if (/detik|menit|jam|hari|minggu|bulan|tahun|timer|waktu|tunggu|segera|lambat|cepat|durasi/.test(actText) && actIdx !== 0) {
    return 'clock';
  }
  if (/%|\bctr\b|retensi|statistik|grafik|persen|naik|turun|lonjak|rasio|kali lipat|views|pendapatan|uang|rupiah|rpm/.test(actText)) {
    return 'chart';
  }
  if (/sayang|nyawa|emosi|hati|perasaan|panik|trauma|peluk|percaya|sendiri|bersama|kangen|setia|tenang/.test(actText) && actIdx >= 1) {
    return 'heart';
  }
  if (/bahaya|awas|jangan|fatal|darurat|peringatan|waspada|kesalahan|risiko|mati/.test(actText)) {
    return 'warning';
  }
  if (pet === 'dog') return 'dog';
  if (pet === 'cat') return 'cat';

  // Non-pet editorial fallback rotation — never draw a random cartoon cat on finance/tech/cooking scripts!
  const nonPetFallbacks: Array<Exclude<SceneTheme, 'auto'>> = ['chart', 'myth', 'clock', 'shield', 'warning'];
  return nonPetFallbacks[actIdx % nonPetFallbacks.length];
}

// ---------- Procedural Vector Character & Prop Library ----------

function drawLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  rot: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.bezierCurveTo(12, -6, 12, 8, 0, 14);
  ctx.bezierCurveTo(-12, 8, -12, -6, 0, -14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(247,245,238,0.6)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(0, 10);
  ctx.stroke();
  ctx.restore();
}

function drawPaw(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, color: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 8, 12, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  const toes: Array<[number, number]> = [
    [-12, -6],
    [-4, -12],
    [5, -12],
    [13, -5],
  ];
  for (const [tx, ty] of toes) {
    ctx.beginPath();
    ctx.ellipse(tx, ty, 4.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.bezierCurveTo(-18, -2, -20, -18, -9, -18);
  ctx.bezierCurveTo(-3, -18, 0, -12, 0, -10);
  ctx.bezierCurveTo(0, -12, 3, -18, 9, -18);
  ctx.bezierCurveTo(20, -18, 18, -2, 0, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawAnimatedCat(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  t: number,
  mood: PetMood
) {
  const shakeX = mood === 'panic' ? Math.sin(t * 36) * 2.5 : 0;
  const breath = 1 + Math.sin(t * (mood === 'panic' ? 7 : 3)) * 0.035;
  const tailWag = Math.sin(t * (mood === 'panic' ? 9 : 3.2)) * (mood === 'panic' ? 0.45 : 0.25);
  const blinking = mood !== 'panic' && (t % 3.6 > 3.44);
  const earTwitch = mood === 'panic' ? -0.25 : Math.sin(t * 2.4) * 0.08;

  ctx.save();
  ctx.translate(cx + shakeX, cy);
  ctx.scale(scale, scale);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(20,40,52,0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 74, 52, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tail
  ctx.save();
  ctx.translate(32, 42);
  ctx.rotate(tailWag);
  ctx.strokeStyle = '#D97736';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(28, -4, 42, -32, 26, -54);
  ctx.stroke();
  ctx.restore();

  // Body
  ctx.save();
  ctx.translate(0, 32);
  ctx.scale(1, breath);
  // Soft linear fur gradient
  const bodyGrad = ctx.createLinearGradient(-42, -40, 42, 40);
  if (mood === 'sick') {
    bodyGrad.addColorStop(0, '#D4955F');
    bodyGrad.addColorStop(1, '#A96E3D');
  } else {
    bodyGrad.addColorStop(0, '#F59F56');
    bodyGrad.addColorStop(1, '#D37230');
  }
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 42, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Cream belly
  ctx.fillStyle = '#FFF5E8';
  ctx.beginPath();
  ctx.ellipse(0, 8, 24, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Paws
  ctx.fillStyle = '#FFF5E8';
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(-18, 66, 12, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(18, 66, 12, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Collar
  ctx.strokeStyle = '#C42B27';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-26, -2);
  ctx.quadraticCurveTo(0, 10, 26, -2);
  ctx.stroke();
  ctx.fillStyle = '#F59E0B';
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 8, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.save();
  ctx.translate(0, -30 + Math.sin(t * 2.8) * 2);

  // Ears with crisp ink outline
  ctx.save();
  ctx.translate(-26, -26);
  ctx.rotate(-0.2 + earTwitch);
  ctx.fillStyle = mood === 'sick' ? '#C98A55' : '#EA904B';
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, 16);
  ctx.lineTo(-4, -22);
  ctx.lineTo(18, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FBCFE8';
  ctx.beginPath();
  ctx.moveTo(-8, 10);
  ctx.lineTo(-2, -11);
  ctx.lineTo(10, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(26, -26);
  ctx.rotate(0.2 - earTwitch);
  ctx.fillStyle = mood === 'sick' ? '#C98A55' : '#EA904B';
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(14, 16);
  ctx.lineTo(4, -22);
  ctx.lineTo(-18, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FBCFE8';
  ctx.beginPath();
  ctx.moveTo(8, 10);
  ctx.lineTo(2, -11);
  ctx.lineTo(-10, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Face oval with warm gradient & editorial outline
  const headGrad = ctx.createLinearGradient(-42, -34, 42, 34);
  if (mood === 'sick') {
    headGrad.addColorStop(0, '#D4955F');
    headGrad.addColorStop(1, '#B37846');
  } else {
    headGrad.addColorStop(0, '#F8A964');
    headGrad.addColorStop(1, '#DC7935');
  }
  ctx.fillStyle = headGrad;
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 42, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft top-left rim highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.ellipse(-18, -19, 13, 5, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Forehead stripes
  ctx.strokeStyle = '#9C4D1E';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -28);
  ctx.lineTo(-6, -18);
  ctx.moveTo(0, -30);
  ctx.lineTo(0, -17);
  ctx.moveTo(10, -28);
  ctx.lineTo(6, -18);
  ctx.stroke();

  // Rosy cheek blush
  ctx.fillStyle = 'rgba(244, 114, 182, 0.32)';
  ctx.beginPath();
  ctx.ellipse(-26, 8, 8, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(26, 8, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cheeks / muzzle pads
  ctx.fillStyle = '#FFF5E8';
  ctx.beginPath();
  ctx.ellipse(-10, 12, 12, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(10, 12, 12, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  if (blinking || mood === 'happy') {
    ctx.strokeStyle = '#142834';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (mood === 'happy') {
      ctx.arc(-16, -2, 6, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(16, -2, 6, Math.PI * 1.1, Math.PI * 1.9);
    } else {
      ctx.moveTo(-22, -4);
      ctx.lineTo(-10, -4);
      ctx.moveTo(10, -4);
      ctx.lineTo(22, -4);
    }
    ctx.stroke();
  } else if (mood === 'sick') {
    ctx.strokeStyle = '#142834';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-21, -9);
    ctx.lineTo(-11, 1);
    ctx.moveTo(-11, -9);
    ctx.lineTo(-21, 1);
    ctx.moveTo(11, -9);
    ctx.lineTo(21, 1);
    ctx.moveTo(21, -9);
    ctx.lineTo(11, 1);
    ctx.stroke();
  } else {
    const pupilR = mood === 'panic' ? 6.5 : 4.5;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-16, -4, 9, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(16, -4, 9, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#142834';
    ctx.beginPath();
    ctx.arc(-16, -4, pupilR, 0, Math.PI * 2);
    ctx.arc(16, -4, pupilR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-14, -6, 2, 0, Math.PI * 2);
    ctx.arc(18, -6, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose
  ctx.fillStyle = '#E11D48';
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.lineTo(-5, 4);
  ctx.lineTo(5, 4);
  ctx.closePath();
  ctx.fill();

  // Mouth
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  if (mood === 'panic') {
    ctx.ellipse(0, 18, 7, 5, 0, 0, Math.PI * 2);
  } else if (mood === 'sick') {
    ctx.moveTo(-8, 17);
    ctx.quadraticCurveTo(0, 12, 8, 17);
  } else {
    ctx.moveTo(-10, 14);
    ctx.quadraticCurveTo(-5, 20, 0, 13);
    ctx.quadraticCurveTo(5, 20, 10, 14);
  }
  ctx.stroke();

  // Whiskers
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-26, 6);
  ctx.lineTo(-48, 2);
  ctx.moveTo(-26, 12);
  ctx.lineTo(-48, 14);
  ctx.moveTo(26, 6);
  ctx.lineTo(48, 2);
  ctx.moveTo(26, 12);
  ctx.lineTo(48, 14);
  ctx.stroke();

  // Panic sweat drop
  if (mood === 'panic') {
    const dropY = -18 + ((t * 28) % 18);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(46, dropY - 8);
    ctx.quadraticCurveTo(53, dropY + 2, 46, dropY + 6);
    ctx.quadraticCurveTo(39, dropY + 2, 46, dropY - 8);
    ctx.fill();
  }

  // Sick dizzy stars
  if (mood === 'sick') {
    for (let i = 0; i < 3; i += 1) {
      const ang = t * 2.5 + (i * Math.PI * 2) / 3;
      drawSparkle(ctx, Math.cos(ang) * 34, -46 + Math.sin(ang) * 8, 6, '#F59E0B');
    }
  }

  ctx.restore();
  ctx.restore();
}

function drawAnimatedDog(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  t: number,
  mood: PetMood
) {
  const shakeX = mood === 'panic' ? Math.sin(t * 34) * 2.5 : 0;
  const breath = 1 + Math.sin(t * (mood === 'panic' ? 6.5 : 3)) * 0.035;
  const tailWag = Math.sin(t * 7.5) * 0.45;
  const earFlop = Math.sin(t * 3.5) * 0.1;

  ctx.save();
  ctx.translate(cx + shakeX, cy);
  ctx.scale(scale, scale);

  // Shadow
  ctx.fillStyle = 'rgba(20,40,52,0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 74, 54, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tail
  ctx.save();
  ctx.translate(34, 42);
  ctx.rotate(tailWag);
  ctx.strokeStyle = '#9A6338';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(22, -24, 30, -40);
  ctx.stroke();
  ctx.restore();

  // Body
  ctx.save();
  ctx.translate(0, 32);
  ctx.scale(1, breath);
  ctx.fillStyle = '#B87A4B';
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F7EFE2';
  ctx.beginPath();
  ctx.ellipse(0, 10, 24, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Paws
  ctx.fillStyle = '#F7EFE2';
  ctx.beginPath();
  ctx.ellipse(-18, 66, 13, 8, 0, 0, Math.PI * 2);
  ctx.ellipse(18, 66, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Collar
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-26, -2);
  ctx.quadraticCurveTo(0, 12, 26, -2);
  ctx.stroke();
  ctx.fillStyle = '#C42B27';
  ctx.beginPath();
  ctx.arc(0, 10, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.save();
  ctx.translate(0, -32 + Math.sin(t * 2.6) * 2);

  // Floppy ears
  ctx.save();
  ctx.translate(-34, -8);
  ctx.rotate(0.28 + earFlop);
  ctx.fillStyle = '#7C4A26';
  ctx.beginPath();
  ctx.ellipse(-6, 18, 13, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(34, -8);
  ctx.rotate(-0.28 - earFlop);
  ctx.fillStyle = '#7C4A26';
  ctx.beginPath();
  ctx.ellipse(6, 18, 13, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Face
  ctx.fillStyle = '#B87A4B';
  ctx.beginPath();
  ctx.ellipse(0, 0, 40, 36, 0, 0, Math.PI * 2);
  ctx.fill();

  // Snout
  ctx.fillStyle = '#F7EFE2';
  ctx.beginPath();
  ctx.ellipse(0, 12, 20, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  const blinking = mood !== 'panic' && (t % 3.8 > 3.64);
  if (blinking) {
    ctx.strokeStyle = '#142834';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-22, -6);
    ctx.lineTo(-10, -6);
    ctx.moveTo(10, -6);
    ctx.lineTo(22, -6);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#142834';
    ctx.beginPath();
    ctx.arc(-15, -6, mood === 'panic' ? 6.5 : 5, 0, Math.PI * 2);
    ctx.arc(15, -6, mood === 'panic' ? 6.5 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-13.5, -8, 2, 0, Math.PI * 2);
    ctx.arc(16.5, -8, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose
  ctx.fillStyle = '#142834';
  ctx.beginPath();
  ctx.ellipse(0, 5, 8.5, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Panting tongue when happy/calm
  if (mood === 'happy' || mood === 'calm') {
    const tongueY = 18 + Math.sin(t * 9) * 2;
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.ellipse(0, tongueY, 6, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#142834';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-10, 14);
  ctx.quadraticCurveTo(0, 22, 10, 14);
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

function drawRoomHorizon(ctx: CanvasRenderingContext2D, floorColor: string, horizonY = 398, t = 0) {
  // Subtle diagonal window sunlight shaft
  ctx.save();
  const rayGrad = ctx.createLinearGradient(0, 0, 220, horizonY);
  rayGrad.addColorStop(0, 'rgba(255, 250, 235, 0.45)');
  rayGrad.addColorStop(1, 'rgba(255, 250, 235, 0)');
  ctx.fillStyle = rayGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(148, 0);
  ctx.lineTo(290, horizonY);
  ctx.lineTo(80, horizonY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Floating subtle dust motes in sunlight
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  for (let d = 0; d < 7; d += 1) {
    const dx = 45 + ((d * 48 + Math.sin(t * 0.7 + d) * 18) % 270);
    const dy = 140 + ((d * 39 + Math.cos(t * 0.55 + d * 1.3) * 14) % 230);
    ctx.beginPath();
    ctx.arc(dx, dy, 1.5 + (d % 2) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Layered floor with subtle baseboard & plank lines
  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, 640);
  floorGrad.addColorStop(0, floorColor);
  floorGrad.addColorStop(1, 'rgba(20, 40, 52, 0.14)');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, horizonY, 360, 640 - horizonY);

  ctx.strokeStyle = 'rgba(20,40,52,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(360, horizonY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(20,40,52,0.06)';
  ctx.lineWidth = 1;
  for (let p = 0; p < 5; p += 1) {
    const bx = 40 + p * 72;
    ctx.beginPath();
    ctx.moveTo(bx, horizonY);
    ctx.lineTo(bx + (bx - 180) * 0.45, 640);
    ctx.stroke();
  }
}

function drawCoverVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  targetW: number,
  targetH: number,
  zoom = 1.04,
  panX = 0
) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return false;

  const videoRatio = vw / vh;
  const targetRatio = targetW / targetH;
  let drawW = targetW;
  let drawH = targetH;

  if (videoRatio > targetRatio) {
    drawH = targetH;
    drawW = targetH * videoRatio;
  } else {
    drawW = targetW;
    drawH = targetW / videoRatio;
  }

  drawW *= zoom;
  drawH *= zoom;
  const maxPan = Math.max(0, (drawW - targetW) / 2);
  const clampedPan = Math.max(-maxPan, Math.min(maxPan, panX));
  const dx = (targetW - drawW) / 2 + clampedPan;
  const dy = (targetH - drawH) / 2;

  ctx.drawImage(video, dx, dy, drawW, drawH);
  return true;
}

// ---------- Main Frame Renderer (Shared by Preview & Video Export) ----------

export function drawReelFrame(
  ctx: CanvasRenderingContext2D,
  idea: ContentIdea,
  watermark: string,
  logoImg: HTMLImageElement | null,
  currentTime: number,
  playingAudio: boolean,
  bgVideo?: HTMLVideoElement | null
) {
  const scaleX = ctx.canvas.width / 360;
  const scaleY = ctx.canvas.height / 640;

  ctx.save();
  ctx.scale(scaleX, scaleY);

  let act = idea.acts[0];
  let actIdx = 0;
  let localSec = currentTime;
  for (let i = idea.acts.length - 1; i >= 0; i -= 1) {
    if (currentTime >= idea.acts[i].startSec) {
      act = idea.acts[i];
      actIdx = i;
      localSec = currentTime - idea.acts[i].startSec;
      break;
    }
  }

  const visuals = extractScriptVisuals(idea, act);
  const actProgress = Math.min(1, localSec / Math.max(0.5, act.durationSec));
  const theme = resolveSceneTheme(act, actIdx, idea.acts.length, idea.title);
  const isLast = theme === 'endcard';
  const combinedText = `${idea.title} ${act.voiceOverLine} ${act.visualPrompt}`;
  const petType = detectPetType(combinedText);
  const petMood = detectPetMood(combinedText);

  const configuredMode: ActVisualMode =
    act.visualMode ?? (act.pexelsClip && !isLast ? 'hybrid' : 'animation');
  const wantsVideo = configuredMode !== 'animation' && Boolean(act.pexelsClip);
  const hasReadyVideo = Boolean(
    wantsVideo && bgVideo && bgVideo.readyState >= 2 && bgVideo.videoWidth > 0 && bgVideo.videoHeight > 0
  );
  const drawVectorOverlay = !hasReadyVideo || configuredMode === 'hybrid';
  const useLightInk = isLast || hasReadyVideo;

  const introEase = easeOutCubic(Math.min(1, localSec / 0.34));
  const chipPop = easeOutBack(Math.min(1, localSec / 0.42));
  const camScale = 1 + (1 - introEase) * 0.04;
  const totalDurationSec = Math.max(
    1,
    idea.acts.reduce((sum, a) => sum + a.durationSec, 0)
  );
  const overallProgress = clamp01(currentTime / totalDurationSec);

  // Background themes with soft editorial gradients
  const bgMap: Record<Exclude<SceneTheme, 'auto'>, [string, string]> = {
    cat: ['#FAF8F2', '#EAE4D5'],
    dog: ['#FAF8F2', '#E8E2D2'],
    thunder: ['#CBD5E1', '#64748B'],
    food: ['#FFF7ED', '#FED7AA'],
    germs: ['#ECFDF5', '#A7F3D0'],
    heart: ['#FFF1F2', '#FECDD3'],
    shield: ['#EFF6FF', '#BFDBFE'],
    myth: ['#F8FAFC', '#E2E8F0'],
    clock: ['#FAF8F2', '#E2E8F0'],
    chart: ['#F8FAFC', '#DBEAFE'],
    warning: ['#FFFBEB', '#FDE68A'],
    endcard: ['#1B3646', '#0F1F29'],
  };
  const hasVethinkScene = Boolean(!isLast && act.vethinkScene && act.vethinkScene.parts.length > 0);
  const drawFullVethinkScene = hasVethinkScene && !hasReadyVideo;
  const drawHybridVethinkScene = hasVethinkScene && hasReadyVideo && configuredMode === 'hybrid';

  if (hasReadyVideo) {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 360, 640);
  } else if (drawFullVethinkScene && act.vethinkScene) {
    drawVethinkAnimScene(ctx, act.vethinkScene, {
      time: localSec,
      duration: Math.max(0.5, act.durationSec),
      showAtmosphere: true,
      transparentBg: false,
      objectScale: 0.86,
      offsetY: -10,
    });
  } else {
    const [topC, botC] = bgMap[theme];
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 640);
    bgGrad.addColorStop(0, topC);
    bgGrad.addColorStop(1, botC);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 360, 640);
  }

  if (hasReadyVideo && bgVideo) {
    // Dynamic Ken Burns zoom + alternating subtle horizontal pan per act
    const kenBurns = 1.05 + actProgress * 0.08;
    const panDir = actIdx % 2 === 0 ? 1 : -1;
    const panX = (actProgress - 0.5) * 18 * panDir;
    drawCoverVideo(ctx, bgVideo, 360, 640, kenBurns, panX);

    // Subtle mood-matched color-grade wash so stock footage feels unified with editorial design
    const moodTint =
      theme === 'thunder' || theme === 'germs'
        ? 'rgba(15, 23, 42, 0.22)'
        : theme === 'warning'
        ? 'rgba(120, 53, 15, 0.16)'
        : theme === 'heart' || theme === 'food'
        ? 'rgba(127, 29, 29, 0.10)'
        : 'rgba(20, 40, 52, 0.12)';
    ctx.fillStyle = moodTint;
    ctx.fillRect(0, 0, 360, 640);

    // Subtle cinematic radial vignette for cohesive editorial look
    const vig = ctx.createRadialGradient(180, 290, 90, 180, 320, 410);
    vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
    vig.addColorStop(1, 'rgba(10, 18, 30, 0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 360, 640);

    // Top & bottom gradient scrims for crisp watermark, chip & subtitle legibility
    const topGrad = ctx.createLinearGradient(0, 0, 0, 180);
    topGrad.addColorStop(0, 'rgba(15, 23, 42, 0.78)');
    topGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, 360, 180);

    const botGrad = ctx.createLinearGradient(0, 380, 0, 640);
    botGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
    botGrad.addColorStop(1, 'rgba(15, 23, 42, 0.88)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 380, 360, 260);

    if (isLast) {
      ctx.fillStyle = 'rgba(20, 40, 52, 0.76)';
      ctx.fillRect(0, 0, 360, 640);
    } else if (configuredMode === 'hybrid') {
      ctx.fillStyle = 'rgba(20, 40, 52, 0.16)';
      ctx.fillRect(0, 0, 360, 640);
    }
  }

  ctx.save();
  ctx.translate(180, 290);
  ctx.scale(camScale, camScale);
  ctx.translate(-180, -290);

  const ink = useLightInk ? '#F7F5EE' : '#142834';
  const chipBg = isLast ? '#F7F5EE' : '#C42B27';
  const chipInk = isLast ? '#142834' : '#FFFFFF';
  const driftX = Math.sin(currentTime * 0.8) * 14;
  const floatY = Math.sin(currentTime * 2.4) * 6;

  // Ambient moving background shapes (only when no video background and no Vethink pastel scene)
  if (!hasReadyVideo && !drawFullVethinkScene) {
    ctx.save();
    ctx.globalAlpha = isLast ? 0.16 : 0.45;
    ctx.fillStyle = theme === 'thunder' ? '#475569' : isLast ? '#334155' : 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(68 + driftX, 168, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(296 - driftX * 0.7, 340, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Floor horizon on indoor/outdoor scenes with sunlight rays & dust motes
    if (!isLast && ['cat', 'dog', 'thunder', 'food', 'heart', 'warning'].includes(theme)) {
      drawRoomHorizon(
        ctx,
        theme === 'thunder' ? 'rgba(51,65,85,0.28)' : '#E5DFCE',
        392,
        currentTime
      );
    }
  }

  // ---------- ILLUSTRATED / HYBRID ANIMATED OVERLAYS (y: 140–455, x: 14–346) ----------
  if (drawFullVethinkScene) {
    // Full-frame Studio Animasi Vethink scene already drawn cleanly above
  } else if (drawHybridVethinkScene && act.vethinkScene) {
    // Composite Studio Animasi Vethink pastel vector animation cleanly inside safe zone above subtitles
    drawVethinkAnimScene(ctx, act.vethinkScene, {
      time: localSec,
      duration: Math.max(0.5, act.durationSec),
      showAtmosphere: false,
      transparentBg: true,
      objectScale: 0.64,
      offsetY: -12,
    });
  } else if (!drawVectorOverlay) {
    // Full-bleed Pexels mode: keep center clear so footage shines
  } else if (hasReadyVideo && !isLast) {
    // Hybrid mode: polished editorial motion-graphics overlays on Pexels footage
    const overlayScale = 0.72 + chipPop * 0.28;
    if (theme === 'cat' || theme === 'dog') {
      ctx.save();
      ctx.translate(280, 212 + floatY * 0.55);
      ctx.scale(overlayScale, overlayScale);
      ctx.shadowColor = 'rgba(15, 23, 42, 0.38)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = 'rgba(247, 245, 238, 0.96)';
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = petMood === 'panic' ? '#C42B27' : '#142834';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.scale(0.46, 0.46);
      if (theme === 'dog') {
        drawAnimatedDog(ctx, 0, 22, 1, currentTime, petMood);
      } else {
        drawAnimatedCat(ctx, 0, 22, 1, currentTime, petMood);
      }
      ctx.restore();

      // Frosted editorial callout pill bottom-left
      ctx.save();
      ctx.translate(24, 372);
      ctx.scale(0.9 + introEase * 0.1, 0.9 + introEase * 0.1);
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = 'rgba(20, 40, 52, 0.88)';
      roundRect(ctx, 0, 0, 218, 38, 10);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#C42B27';
      roundRect(ctx, 0, 0, 5, 38, 3);
      ctx.fill();
      ctx.fillStyle = '#F7F5EE';
      ctx.font = '700 10.5px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(visuals.hookSub.slice(0, 30), 14, 19.5);
      ctx.restore();
    } else if (theme === 'thunder') {
      const flash = Math.sin(currentTime * 9) > 0.35;
      if (flash) {
        ctx.save();
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 18;
        ctx.fillStyle = 'rgba(254, 240, 138, 0.95)';
        ctx.beginPath();
        ctx.moveTo(278, 136);
        ctx.lineTo(254, 188);
        ctx.lineTo(276, 188);
        ctx.lineTo(258, 242);
        ctx.lineTo(300, 178);
        ctx.lineTo(278, 178);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      for (let w = 0; w < 3; w += 1) {
        const prog = (currentTime * 1.45 + w * 0.33) % 1;
        ctx.strokeStyle = `rgba(255,255,255,${(1 - prog) * 0.78})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(180, 290, 44 + prog * 105, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(64, 366 + floatY * 0.45);
      ctx.scale(overlayScale, overlayScale);
      ctx.shadowColor = 'rgba(196, 43, 39, 0.45)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = 'rgba(196, 43, 39, 0.95)';
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 26px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
      ctx.restore();
    } else if (theme === 'food') {
      const isDanger = /bahaya|racun|jangan|salah|hindari|toksin|mati/.test(
        act.voiceOverLine.toLowerCase()
      );
      if (isDanger) {
        const pulse = 1 + Math.sin(currentTime * 7) * 0.08;
        ctx.save();
        ctx.translate(180, 276);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = 'rgba(196, 43, 39, 0.92)';
        ctx.beginPath();
        ctx.arc(0, 0, 38, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-14, -14);
        ctx.lineTo(14, 14);
        ctx.moveTo(14, -14);
        ctx.lineTo(-14, 14);
        ctx.stroke();
        ctx.restore();
      } else {
        drawSparkle(ctx, 276, 200 + floatY, 14, '#FACC15');
        drawHeart(ctx, 84, 340 - floatY, 1.0, '#FB7185');
      }
    } else if (theme === 'germs') {
      const lx = 180 + Math.sin(currentTime * 1.4) * 52;
      const ly = 282 + Math.cos(currentTime * 1.1) * 32;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.strokeStyle = '#F7F5EE';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(34, 34);
      ctx.lineTo(66, 66);
      ctx.stroke();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
      ctx.strokeStyle = '#86EFAC';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (theme === 'heart') {
      for (let h = 0; h < 5; h += 1) {
        const hy = 390 - ((currentTime * 48 + h * 36) % 180);
        const hx = 64 + h * 58 + Math.sin(currentTime * 2 + h) * 10;
        ctx.save();
        ctx.globalAlpha = 0.85;
        drawHeart(ctx, hx, hy, 0.72, '#FB7185');
        ctx.restore();
      }
    } else if (theme === 'shield') {
      const pulse = 1 + Math.sin(currentTime * 3.2) * 0.04;
      ctx.save();
      ctx.translate(284, 198);
      ctx.scale(pulse * 0.7, pulse * 0.7);
      ctx.fillStyle = '#142834';
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.lineTo(54, -44);
      ctx.quadraticCurveTo(54, 24, 0, 62);
      ctx.quadraticCurveTo(-54, 24, -54, -44);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.moveTo(0, -52);
      ctx.lineTo(44, -36);
      ctx.quadraticCurveTo(44, 18, 0, 50);
      ctx.quadraticCurveTo(-44, 18, -44, -36);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, -9, -28, 18, 52, 4);
      ctx.fill();
      roundRect(ctx, -26, -11, 52, 18, 4);
      ctx.fill();
      ctx.restore();

      visuals.beats.slice(0, 2).forEach((lbl, idx) => {
        const y = 356 + idx * 40;
        const on = actProgress >= idx * 0.35;
        ctx.fillStyle = on ? 'rgba(20, 40, 52, 0.9)' : 'rgba(255, 255, 255, 0.72)';
        roundRect(ctx, 26, y, 308, 32, 10);
        ctx.fill();
        ctx.fillStyle = on ? '#16A34A' : '#94A3B8';
        ctx.beginPath();
        ctx.arc(46, y + 16, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = on ? '#F7F5EE' : '#142834';
        ctx.font = '600 11px "DM Sans", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl.slice(0, 36), 62, y + 16.5);
      });
    } else if (theme === 'myth') {
      ctx.save();
      ctx.translate(92, 370 - floatY * 0.4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.5;
      roundRect(ctx, -68, -42, 136, 84, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#991B1B';
      ctx.font = '700 10px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✗ MITOS', 0, -16);
      ctx.fillStyle = '#142834';
      ctx.font = '600 10.5px "DM Sans", system-ui, sans-serif';
      ctx.fillText(visuals.compareLeftText.slice(0, 18), 0, 14);
      ctx.restore();

      ctx.save();
      ctx.translate(268, 370 + floatY * 0.4);
      ctx.fillStyle = 'rgba(20, 40, 52, 0.94)';
      ctx.strokeStyle = '#16A34A';
      ctx.lineWidth = 2.5;
      roundRect(ctx, -68, -42, 136, 84, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#86EFAC';
      ctx.font = '700 10px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓ FAKTA', 0, -16);
      ctx.fillStyle = '#F7F5EE';
      ctx.font = '600 10.5px "DM Sans", system-ui, sans-serif';
      ctx.fillText(visuals.compareRightText.slice(0, 18), 0, 14);
      ctx.restore();
    } else if (theme === 'clock') {
      ctx.save();
      ctx.translate(282, 198);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = '#142834';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#C42B27';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + actProgress * Math.PI * 2);
      ctx.stroke();
      ctx.save();
      ctx.rotate(currentTime * 2.8);
      ctx.strokeStyle = '#142834';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(0, -24);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    } else if (theme === 'chart') {
      const h1 = 36 + actProgress * 44;
      const h2 = 54 + actProgress * 76;
      ctx.save();
      ctx.translate(180, 422);
      ctx.fillStyle = 'rgba(20, 40, 52, 0.84)';
      roundRect(ctx, -118, -158, 236, 174, 14);
      ctx.fill();
      ctx.fillStyle = '#94A3B8';
      roundRect(ctx, -78, -h1, 56, h1, 8);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      roundRect(ctx, 22, -h2, 56, h2, 8);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '700 10px "DM Sans", system-ui, sans-serif';
      ctx.fillText(visuals.metricLeftLabel, -50, -h1 - 10);
      ctx.fillStyle = '#FCA5A5';
      ctx.font = '800 12px "IBM Plex Mono", monospace';
      ctx.fillText(visuals.metricValueText, 50, -h2 - 10);
      ctx.restore();
    } else if (theme === 'warning') {
      const pulse = 1 + Math.sin(currentTime * 6) * 0.06;
      ctx.save();
      ctx.translate(76, 198);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(217, 119, 6, 0.95)';
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(36, 28);
      ctx.lineTo(-36, 28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 28px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 8);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = 'rgba(20, 40, 52, 0.88)';
      roundRect(ctx, 32, 392, 296, 36, 10);
      ctx.fill();
      ctx.fillStyle = '#FDE68A';
      ctx.font = '700 11px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(visuals.twistText.slice(0, 42), 180, 410.5);
      ctx.restore();
    }
  } else if (theme === 'cat' || theme === 'dog') {
    // Floating ambient paws / leaves
    ctx.save();
    ctx.globalAlpha = 0.25;
    drawPaw(ctx, 56 + Math.sin(currentTime * 1.3) * 8, 186 + floatY, 0.85, '#142834');
    drawLeaf(ctx, 304, 198 - floatY, 0.9, Math.sin(currentTime * 1.5) * 0.25, '#16A34A');
    ctx.restore();

    if (theme === 'dog') {
      drawAnimatedDog(ctx, 180, 326, 1.08, currentTime, petMood);
    } else {
      drawAnimatedCat(ctx, 180, 326, 1.08, currentTime, petMood);
    }

    // Floating expressive reaction badge
    const badgeY = 200 + Math.sin(currentTime * 3.5) * 4;
    if (petMood === 'panic') {
      ctx.fillStyle = '#C42B27';
      ctx.beginPath();
      ctx.arc(258, badgeY, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 22px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 258, badgeY + 1);
    } else if (petMood === 'happy') {
      drawHeart(ctx, 258, badgeY + 4, 0.9 + Math.sin(currentTime * 5) * 0.08, '#E11D48');
    } else {
      ctx.fillStyle = '#142834';
      ctx.beginPath();
      ctx.arc(258, badgeY, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 20px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 258, badgeY + 1);
    }
  } else if (theme === 'thunder') {
    // Rain streaks
    ctx.strokeStyle = 'rgba(71,85,105,0.35)';
    ctx.lineWidth = 2;
    for (let r = 0; r < 14; r += 1) {
      const rx = 28 + (r * 25) % 310;
      const ry = 175 + ((currentTime * 210 + r * 47) % 210);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
      ctx.stroke();
    }

    // Animated storm cloud
    const cloudX = 180 + Math.sin(currentTime * 1.4) * 10;
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(cloudX - 42, 178, 28, 0, Math.PI * 2);
    ctx.arc(cloudX, 166, 36, 0, Math.PI * 2);
    ctx.arc(cloudX + 44, 178, 26, 0, Math.PI * 2);
    ctx.fillRect(cloudX - 48, 178, 98, 28);
    ctx.fill();

    // Flashing lightning bolt
    const flash = Math.sin(currentTime * 9) > 0.35;
    if (flash) {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(cloudX + 4, 198);
      ctx.lineTo(cloudX - 18, 240);
      ctx.lineTo(cloudX + 2, 240);
      ctx.lineTo(cloudX - 14, 284);
      ctx.lineTo(cloudX + 22, 232);
      ctx.lineTo(cloudX + 2, 232);
      ctx.closePath();
      ctx.fill();
    }

    // Expanding sound waves
    for (let w = 0; w < 2; w += 1) {
      const prog = ((currentTime * 1.5 + w * 0.5) % 1);
      ctx.strokeStyle = `rgba(196,43,39,${(1 - prog) * 0.65})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(180, 326, 56 + prog * 68, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    if (petType === 'dog') {
      drawAnimatedDog(ctx, 180, 336, 0.96, currentTime, 'panic');
    } else if (petType === 'cat') {
      drawAnimatedCat(ctx, 180, 336, 0.96, currentTime, 'panic');
    }
  } else if (theme === 'food') {
    const isDanger = /bahaya|racun|jangan|salah|hindari|toksin|mati/.test(act.voiceOverLine.toLowerCase());
    // Character peeking next to bowl (only when script is actually about a pet!)
    if (petType === 'dog') {
      drawAnimatedDog(ctx, 114, 326, 0.88, currentTime, isDanger ? 'sick' : 'happy');
    } else if (petType === 'cat') {
      drawAnimatedCat(ctx, 114, 326, 0.88, currentTime, isDanger ? 'sick' : 'happy');
    }

    // Ceramic bowl (centered when no pet)
    ctx.save();
    ctx.translate(petType ? 242 : 180, 356);
    // Rising steam wisps
    for (let s = 0; s < 3; s += 1) {
      const sy = -36 - ((currentTime * 28 + s * 14) % 40);
      const sx = -18 + s * 18 + Math.sin(currentTime * 3 + s) * 5;
      ctx.strokeStyle = isDanger ? 'rgba(196,43,39,0.4)' : 'rgba(100,116,139,0.45)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy + 12);
      ctx.quadraticCurveTo(sx + 5, sy + 4, sx, sy);
      ctx.stroke();
    }
    // Food mound
    ctx.fillStyle = isDanger ? '#7C2D12' : '#D97706';
    ctx.beginPath();
    ctx.ellipse(0, -14, 42, 18, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // Bowl body
    ctx.fillStyle = '#142834';
    ctx.beginPath();
    ctx.moveTo(-48, -14);
    ctx.lineTo(-36, 28);
    ctx.lineTo(36, 28);
    ctx.lineTo(48, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F7F5EE';
    ctx.font = '700 10px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isDanger ? 'AWAS' : 'PAKAN', 0, 12);

    // Prohibition X badge if warning
    if (isDanger) {
      const pulse = 1 + Math.sin(currentTime * 7) * 0.08;
      ctx.save();
      ctx.translate(0, -76);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#C42B27';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(10, 10);
      ctx.moveTo(10, -10);
      ctx.lineTo(-10, 10);
      ctx.stroke();
      ctx.restore();
    } else {
      drawSparkle(ctx, 36, -66, 10, '#F59E0B');
    }
    ctx.restore();
  } else if (theme === 'germs') {
    // Swimming animated microbes
    const microbes = [
      { bx: 112, by: 256, r: 22, c: '#10B981', sp: 1.8 },
      { bx: 244, by: 244, r: 18, c: '#0EA5E9', sp: 2.2 },
      { bx: 188, by: 344, r: 26, c: '#C42B27', sp: 1.4 },
      { bx: 94, by: 368, r: 15, c: '#8B5CF6', sp: 2.5 },
      { bx: 274, by: 358, r: 16, c: '#F59E0B', sp: 1.9 },
    ];
    microbes.forEach((m, i) => {
      const mx = m.bx + Math.sin(currentTime * m.sp + i) * 14;
      const my = m.by + Math.cos(currentTime * m.sp * 0.9 + i * 1.4) * 12;
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(currentTime * 0.8 * (i % 2 === 0 ? 1 : -1));
      // Spikes
      ctx.strokeStyle = m.c;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      for (let sp = 0; sp < 8; sp += 1) {
        const ang = (sp * Math.PI * 2) / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * m.r, Math.sin(ang) * m.r);
        ctx.lineTo(Math.cos(ang) * (m.r + 7), Math.sin(ang) * (m.r + 7));
        ctx.stroke();
      }
      ctx.fillStyle = m.c;
      ctx.beginPath();
      ctx.arc(0, 0, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.arc(-m.r * 0.3, -m.r * 0.3, m.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Sweeping magnifying glass lens
    const lx = 180 + Math.sin(currentTime * 1.5) * 44;
    const ly = 290 + Math.cos(currentTime * 1.1) * 32;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.strokeStyle = '#142834';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(38, 38);
    ctx.lineTo(74, 74);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.strokeStyle = '#142834';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lens glare
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 38, Math.PI * 1.15, Math.PI * 1.48);
    ctx.stroke();
    ctx.restore();
  } else if (theme === 'heart') {
    // Radiating warm aura rings
    for (let i = 0; i < 2; i += 1) {
      const prog = (currentTime * 0.9 + i * 0.5) % 1;
      ctx.strokeStyle = `rgba(225,29,72,${(1 - prog) * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(180, 224, 38 + prog * 70, 0, Math.PI * 2);
      ctx.stroke();
    }
    const beat = 1 + Math.abs(Math.sin(currentTime * 3.8)) * 0.16;
    drawHeart(ctx, 180, 226, 2.0 * beat, '#E11D48');

    // Floating mini hearts
    for (let h = 0; h < 4; h += 1) {
      const hy = 250 - ((currentTime * 38 + h * 26) % 90);
      const hx = 100 + h * 54 + Math.sin(currentTime * 2 + h) * 8;
      ctx.save();
      ctx.globalAlpha = 0.65;
      drawHeart(ctx, hx, hy, 0.55, '#FB7185');
      ctx.restore();
    }

    if (petType === 'dog') {
      drawAnimatedDog(ctx, 180, 344, 0.86, currentTime, 'happy');
    } else if (petType === 'cat') {
      drawAnimatedCat(ctx, 180, 344, 0.86, currentTime, 'happy');
    } else {
      // Non-pet editorial callout card below pulsing heart
      ctx.save();
      ctx.fillStyle = 'rgba(20, 40, 52, 0.9)';
      roundRect(ctx, 42, 336, 276, 48, 12);
      ctx.fill();
      ctx.fillStyle = '#F7F5EE';
      ctx.font = '600 11.5px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(visuals.twistText.slice(0, 38), 180, 360.5);
      ctx.restore();
    }
  } else if (theme === 'shield') {
    // Glowing shield with medical cross
    const pulse = 1 + Math.sin(currentTime * 3.2) * 0.04;
    ctx.save();
    ctx.translate(180, 232);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#142834';
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(54, -44);
    ctx.quadraticCurveTo(54, 24, 0, 62);
    ctx.quadraticCurveTo(-54, 24, -54, -44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#16A34A';
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(44, -36);
    ctx.quadraticCurveTo(44, 18, 0, 50);
    ctx.quadraticCurveTo(-44, 18, -44, -36);
    ctx.closePath();
    ctx.fill();
    // White cross
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, -9, -28, 18, 52, 4);
    ctx.fill();
    roundRect(ctx, -26, -11, 52, 18, 4);
    ctx.fill();
    ctx.restore();

    drawSparkle(ctx, 100, 198 + floatY, 10, '#F59E0B');
    drawSparkle(ctx, 260, 210 - floatY, 8, '#38BDF8');

    // Rising script-based beats below shield
    visuals.beats.slice(0, 2).forEach((lbl, idx) => {
      const y = 326 + idx * 46;
      const on = actProgress >= idx * 0.35;
      ctx.fillStyle = on ? '#142834' : '#DCE4E8';
      roundRect(ctx, 36, y, 288, 36, 10);
      ctx.fill();
      ctx.fillStyle = on ? '#16A34A' : '#94A3B8';
      ctx.beginPath();
      ctx.arc(58, y + 18, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = on ? '#F7F5EE' : '#334155';
      ctx.font = '600 11px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl.slice(0, 34), 76, y + 18.5);
    });
  } else if (theme === 'myth') {
    // Left X card vs Right Check card + glowing bulb spark above
    drawSparkle(ctx, 180, 166 + floatY * 0.5, 11, '#F59E0B');

    ctx.save();
    ctx.translate(94, 288 - floatY * 0.5);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    roundRect(ctx, -68, -76, 136, 152, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(0, -32, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-8, -40);
    ctx.lineTo(8, -24);
    ctx.moveTo(8, -40);
    ctx.lineTo(-8, -24);
    ctx.stroke();
    ctx.fillStyle = '#991B1B';
    ctx.font = '700 10.5px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MITOS / SALAH', 0, 12);
    ctx.fillStyle = '#334155';
    ctx.font = '600 11px "DM Sans", system-ui, sans-serif';
    ctx.fillText(visuals.compareLeftText.slice(0, 18), 0, 38);
    ctx.restore();

    ctx.save();
    ctx.translate(266, 288 + floatY * 0.5);
    ctx.fillStyle = '#142834';
    roundRect(ctx, -68, -76, 136, 152, 16);
    ctx.fill();
    ctx.fillStyle = '#16A34A';
    ctx.beginPath();
    ctx.arc(0, -32, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -32);
    ctx.lineTo(-2, -24);
    ctx.lineTo(10, -39);
    ctx.stroke();
    ctx.fillStyle = '#86EFAC';
    ctx.font = '700 10.5px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FAKTA / BENAR', 0, 12);
    ctx.fillStyle = '#F7F5EE';
    ctx.font = '600 11px "DM Sans", system-ui, sans-serif';
    ctx.fillText(visuals.compareRightText.slice(0, 18), 0, 38);
    ctx.restore();
  } else if (theme === 'clock') {
    ctx.save();
    ctx.translate(180, 282);
    // Stopwatch ring
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#142834';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Top button
    ctx.fillStyle = '#C42B27';
    roundRect(ctx, -16, -96, 32, 16, 6);
    ctx.fill();

    // Sweeping arc
    ctx.strokeStyle = '#C42B27';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 56, -Math.PI / 2, -Math.PI / 2 + actProgress * Math.PI * 2);
    ctx.stroke();

    // Rotating hand
    ctx.save();
    ctx.rotate(currentTime * 2.8);
    ctx.strokeStyle = '#142834';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, -46);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#142834';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '800 18px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(visuals.metricValueText, 0, 108);
    ctx.restore();
  } else if (theme === 'chart') {
    const h1 = 56 + actProgress * 78;
    const h2 = 88 + actProgress * 124;
    ctx.save();
    ctx.translate(56, 396);
    ctx.fillStyle = '#64748B';
    roundRect(ctx, 20, -h1, 80, h1, 10);
    ctx.fill();
    ctx.fillStyle = '#C42B27';
    roundRect(ctx, 148, -h2, 80, h2, 10);
    ctx.fill();

    // Trend arrow
    ctx.strokeStyle = '#16A34A';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(40, -h1 - 24);
    ctx.quadraticCurveTo(118, -h2 - 42, 196, -h2 - 22);
    ctx.stroke();

    ctx.strokeStyle = '#142834';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(248, 0);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '700 11px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#475467';
    ctx.fillText(visuals.metricLeftLabel, 60, -h1 - 10);
    ctx.fillStyle = '#C42B27';
    ctx.font = '800 14px "IBM Plex Mono", monospace';
    ctx.fillText(visuals.metricValueText, 188, -h2 - 12);
    ctx.restore();
  } else if (theme === 'warning') {
    // Expressive warning triangle + peeking startled pet (only on pet topics)
    const pulse = 1 + Math.sin(currentTime * 6) * 0.05;
    ctx.save();
    ctx.translate(petType ? 120 : 180, 256);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(64, 52);
    ctx.lineTo(-64, 52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 48px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 14);
    ctx.restore();

    if (petType === 'dog') {
      drawAnimatedDog(ctx, 248, 336, 0.85, currentTime, 'panic');
    } else if (petType === 'cat') {
      drawAnimatedCat(ctx, 248, 336, 0.85, currentTime, 'panic');
    }

    ctx.fillStyle = '#92400E';
    ctx.font = '700 11.5px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(visuals.twistText, 180, 424);
  } else {
    // End card with real Vethink.id circular logo & gentle floating leaves
    ctx.save();
    ctx.globalAlpha = 0.22;
    drawLeaf(ctx, 64, 210 + floatY, 1.1, Math.sin(currentTime) * 0.3, '#86EFAC');
    drawLeaf(ctx, 296, 330 - floatY, 0.95, Math.cos(currentTime) * 0.3, '#F7F5EE');
    ctx.restore();

    const breathScale = 1 + Math.sin(currentTime * 2.8) * 0.04;
    ctx.save();
    ctx.translate(180, 260);
    ctx.strokeStyle = 'rgba(247,245,238,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 68 + Math.sin(currentTime * 2.5) * 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.scale(breathScale, breathScale);
    if (logoImg) {
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(logoImg, -56, -56, 112, 112);
    } else {
      ctx.fillStyle = '#C42B27';
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 24px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('VT', 0, 2);
    }
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#F7F5EE';
    ctx.font = '700 22px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillText(watermark || DEFAULT_VETHINK_NAME, 180, 348);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 11.5px "DM Sans", system-ui, sans-serif';
    ctx.fillText(visuals.ctaText, 180, 376);
  }

  ctx.restore(); // End camera zoom push-in

  // Smooth act-entrance editorial sheen wipe (first 0.24s of each act)
  if (localSec < 0.24) {
    const fade = 1 - easeOutCubic(localSec / 0.24);
    ctx.fillStyle = isLast
      ? `rgba(20, 40, 52, ${fade * 0.45})`
      : `rgba(255, 255, 255, ${fade * 0.22})`;
    ctx.fillRect(0, 0, 360, 640);
  }

  // Continuous sleek reel progress hairline at top edge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(0, 0, 360, 3.5);
  ctx.fillStyle = '#C42B27';
  ctx.fillRect(0, 0, 360 * overallProgress, 3.5);

  // ---------- TOP OVERLAYS (always sharp, safe zone) ----------
  ctx.save();
  ctx.fillStyle = ink;
  if (useLightInk) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 4;
  }
  ctx.font = '700 13px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(watermark || DEFAULT_VETHINK_NAME, 18, 32);
  ctx.restore();

  // Act Progress Bars top-right
  const dotStartX = 342 - idea.acts.length * 16;
  idea.acts.forEach((_, i) => {
    ctx.fillStyle =
      i === actIdx
        ? '#C42B27'
        : i < actIdx
        ? useLightInk
          ? '#E2E8F0'
          : '#142834'
        : useLightInk
        ? 'rgba(255,255,255,0.28)'
        : '#CBD5E1';
    roundRect(ctx, dotStartX + i * 16, 29, 12, 3.5, 2);
    ctx.fill();
  });

  // Spring-animated auto-sized Chip at y=100
  const chipText = (act.chipText || act.label).slice(0, 32);
  ctx.font = '700 11.5px "DM Sans", system-ui, sans-serif';
  const measuredChipW = ctx.measureText(chipText).width + 32;
  const chipW = Math.min(306, Math.max(120, measuredChipW));
  ctx.save();
  ctx.translate(180, 100);
  ctx.scale(0.84 + chipPop * 0.16, 0.84 + chipPop * 0.16);
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = chipBg;
  roundRect(ctx, -chipW / 2, -15, chipW, 30, 15);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = chipInk;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(chipText, 0, 0.5);
  ctx.restore();

  // Refined VO waveform meter just above subtitle area
  ctx.save();
  ctx.globalAlpha = playingAudio ? 0.92 : 0.4;
  for (let b = 0; b < 11; b += 1) {
    const wave = Math.abs(Math.sin(currentTime * 9.5 + b * 0.78));
    const h = playingAudio ? 4 + wave * 15 : 4;
    ctx.fillStyle = b === 5 || (playingAudio && wave > 0.72) ? '#EF4444' : useLightInk ? '#F7F5EE' : '#142834';
    roundRect(ctx, 180 + (b - 5) * 9 - 2, 468 - h / 2, 4, h, 2);
    ctx.fill();
  }
  ctx.restore();

  // High-retention Karaoke Subtitle Box inside y >= 470
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = 'rgba(16, 32, 43, 0.93)';
  roundRect(ctx, 16, 494, 328, 118, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  const subtitleLines = wrapTokens(act.voiceOverLine || '', actProgress);
  const lineHeight = subtitleLines.length >= 4 ? 22 : 25;
  const fontSize = subtitleLines.length >= 4 ? 12.5 : 13.5;
  const startY = 494 + (118 - (subtitleLines.length - 1) * lineHeight) / 2;

  ctx.font = `700 ${fontSize}px "DM Sans", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  subtitleLines.forEach((row, i) => {
    const fullStr = row.map((tok) => tok.word).join(' ');
    const fullW = ctx.measureText(fullStr).width;
    let cursorX = 180 - fullW / 2;
    const rowY = startY + i * lineHeight;
    row.forEach((tok) => {
      const wordW = ctx.measureText(tok.word).width;
      const pieceW = ctx.measureText(`${tok.word} `).width;
      if (tok.current && playingAudio) {
        ctx.fillStyle = '#C42B27';
        roundRect(ctx, cursorX - 4, rowY - fontSize * 0.72, wordW + 8, fontSize * 1.44, 5);
        ctx.fill();
      }
      ctx.fillStyle = tok.active ? '#FFFFFF' : '#94A3B8';
      ctx.fillText(tok.word, cursorX, rowY);
      cursorX += pieceW;
    });
  });

  ctx.restore();
}

function pickSupportedRecorderMime(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const cand of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(cand.mimeType)) {
      return cand;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

export async function renderReelVideoWithVo({
  idea,
  watermark,
  logoUrl,
  audioUrl,
  onProgress,
  signal,
}: RenderReelOptions): Promise<RenderReelResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Browser ini tidak mendukung perekaman video otomatis (MediaRecorder).');
  }

  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  const logoImg = await loadImage(logoUrl || DEFAULT_VETHINK_LOGO_URL);

  // Preload muted looping same-origin Pexels videos for hybrid/pexels acts
  const videoByActKey = new Map<string, HTMLVideoElement>();
  const videoLoadPromises: Promise<void>[] = [];
  for (const act of idea.acts) {
    const mode = act.visualMode ?? (act.pexelsClip ? 'hybrid' : 'animation');
    const url = act.pexelsClip?.proxyVideoUrl;
    if (mode !== 'animation' && url) {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.src = url;
      videoByActKey.set(act.key, video);
      videoLoadPromises.push(
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 6000);
          const done = () => {
            clearTimeout(timer);
            video.oncanplay = null;
            video.onerror = null;
            resolve();
          };
          video.oncanplay = done;
          video.onerror = done;
          video.load();
        })
      );
    }
  }
  if (videoLoadPromises.length > 0) {
    await Promise.all(videoLoadPromises);
  }

  const getActiveAct = (sec: number) => {
    for (let i = idea.acts.length - 1; i >= 0; i -= 1) {
      if (sec >= idea.acts[i].startSec) return idea.acts[i];
    }
    return idea.acts[0];
  };

  let activeVideoKey: string | null = null;
  const syncActiveVideo = (sec: number): HTMLVideoElement | null => {
    const currentAct = getActiveAct(sec);
    const nextVideo = videoByActKey.get(currentAct.key) ?? null;
    if (activeVideoKey !== currentAct.key) {
      if (activeVideoKey) {
        videoByActKey.get(activeVideoKey)?.pause();
      }
      activeVideoKey = currentAct.key;
      if (nextVideo) {
        nextVideo.currentTime = 0;
        nextVideo.play().catch(() => {});
      }
    } else if (nextVideo && nextVideo.paused) {
      nextVideo.play().catch(() => {});
    }
    return nextVideo;
  };

  const storyboardTotal = Math.max(
    4,
    Number(idea.acts.reduce((s, a) => s + a.durationSec, 0).toFixed(2))
  );

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([...canvasStream.getVideoTracks()]);

  let audioCtx: AudioContext | null = null;
  let audioEl: HTMLAudioElement | null = null;
  let totalSec = storyboardTotal;

  if (audioUrl) {
    audioEl = new Audio();
    audioEl.crossOrigin = 'anonymous';
    audioEl.src = audioUrl;
    audioEl.preload = 'auto';

    await new Promise<void>((resolve, reject) => {
      if (!audioEl) return resolve();
      const onReady = () => {
        if (Number.isFinite(audioEl!.duration) && audioEl!.duration > 0) {
          totalSec = Number(audioEl!.duration.toFixed(2));
        }
        resolve();
      };
      audioEl.onloadedmetadata = onReady;
      audioEl.onerror = () => reject(new Error('Gagal memuat audio VO untuk digabung ke video.'));
      setTimeout(resolve, 3000);
    });

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioCtx();
      const source = audioCtx.createMediaElementSource(audioEl);
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(dest);
      source.connect(audioCtx.destination);
      dest.stream.getAudioTracks().forEach((track) => combinedStream.addTrack(track));
    } catch {
      // Continue silently if Web Audio source routing is unavailable
    }
  }

  const picked = pickSupportedRecorderMime();
  const recorder = new MediaRecorder(
    combinedStream,
    picked.mimeType
      ? { mimeType: picked.mimeType, videoBitsPerSecond: 3_500_000 }
      : { videoBitsPerSecond: 3_500_000 }
  );

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const slug =
    idea.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36) || 'vethink-reel';

  return new Promise<RenderReelResult>((resolve, reject) => {
    let rafId = 0;
    let finished = false;
    const startTs = performance.now();

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      videoByActKey.forEach((v) => {
        v.pause();
        v.removeAttribute('src');
        v.load();
      });
      videoByActKey.clear();
      if (audioEl) {
        audioEl.pause();
        audioEl.src = '';
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      combinedStream.getTracks().forEach((t) => t.stop());
    };

    const handleAbort = () => {
      if (finished) return;
      finished = true;
      if (recorder.state !== 'inactive') recorder.stop();
      cleanup();
      reject(new Error('Proses render video dibatalkan.'));
    };

    signal?.addEventListener('abort', handleAbort, { once: true });

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      signal?.removeEventListener('abort', handleAbort);
      cleanup();
      const mimeType = picked.mimeType || 'video/webm';
      const blob = new Blob(chunks, { type: mimeType });
      resolve({
        blob,
        filename: `${slug}-vethink.${picked.ext}`,
        mimeType,
        ext: picked.ext,
      });
    };

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      signal?.removeEventListener('abort', handleAbort);
      cleanup();
      reject(new Error('Terjadi error saat merekam video.'));
    };

    const firstVideo = syncActiveVideo(0);
    drawReelFrame(ctx, idea, watermark, logoImg, 0, Boolean(audioEl), firstVideo);
    recorder.start(200);

    if (audioEl) {
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      audioEl.currentTime = 0;
      audioEl.play().catch(() => {});
    }

    const tick = () => {
      if (finished) return;
      const curSec =
        audioEl && !audioEl.paused && Number.isFinite(audioEl.currentTime)
          ? audioEl.currentTime
          : (performance.now() - startTs) / 1000;

      const clamped = Math.min(totalSec, curSec);
      const activeVideo = syncActiveVideo(clamped);
      drawReelFrame(ctx, idea, watermark, logoImg, clamped, Boolean(audioEl), activeVideo);
      onProgress?.(Math.min(100, Math.round((clamped / totalSec) * 100)), clamped, totalSec);

      const audioEnded = Boolean(audioEl && audioEl.ended);
      if (audioEnded || clamped >= totalSec) {
        onProgress?.(100, totalSec, totalSec);
        setTimeout(() => {
          if (!finished && recorder.state !== 'inactive') {
            recorder.stop();
          }
        }, 120);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
