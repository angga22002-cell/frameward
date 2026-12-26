import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  function getYouTubeApiKey(): string | null {
    const raw = process.env.YOUTUBE_API_KEY?.trim() || '';
    if (!raw || raw.length < 20 || /^MY_/i.test(raw) || /YOUR_/i.test(raw)) {
      return null;
    }
    return raw;
  }

  app.get('/api/youtube/status', (_req, res) => {
    const configured = Boolean(getYouTubeApiKey());
    res.json({
      configured,
      mode: configured ? 'live_api' : 'studio_csv_ready',
      message: configured
        ? 'YouTube Data API v3 server proxy is ready for live channel lookups.'
        : 'Server YOUTUBE_API_KEY is not configured yet (or still a placeholder). Import YouTube Studio CSV exports or set a valid key in Secrets.',
    });
  });

  function parseIsoDuration(iso: string): number {
    const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
    if (!match) return 0;
    const hours = Number(match[1] || 0);
    const minutes = Number(match[2] || 0);
    const seconds = Number(match[3] || 0);
    return hours * 3600 + minutes * 60 + seconds;
  }

  app.get('/api/youtube/channel', async (req, res) => {
    const apiKey = getYouTubeApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'YOUTUBE_API_KEY is missing or invalid in server Secrets. Update it with a valid Google Cloud YouTube Data API v3 key, or import a YouTube Studio CSV.',
      });
      return;
    }

    const rawHandle = String(req.query.handle || '').trim();
    const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
    if (!/^@[A-Za-z0-9._-]{2,60}$/.test(handle)) {
      res.status(400).json({ error: 'Please provide a valid YouTube handle (e.g. @channelname).' });
      return;
    }

    try {
      const url = new URL('https://www.googleapis.com/youtube/v3/channels');
      url.searchParams.set('part', 'snippet,statistics,contentDetails');
      url.searchParams.set('forHandle', handle);
      url.searchParams.set('key', apiKey);

      const apiRes = await fetch(url.toString());
      if (!apiRes.ok) {
        const errBody = await apiRes.json().catch(() => null) as { error?: { message?: string } } | null;
        res.status(apiRes.status).json({
          error: errBody?.error?.message || 'Unable to fetch channel from YouTube Data API.',
        });
        return;
      }

      const payload = (await apiRes.json()) as {
        items?: Array<{
          id: string;
          snippet?: { title?: string; customUrl?: string; description?: string; thumbnails?: { medium?: { url?: string } } };
          statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
          contentDetails?: { relatedPlaylists?: { uploads?: string } };
        }>;
      };

      const item = payload.items?.[0];
      if (!item) {
        res.status(404).json({ error: `No public YouTube channel found for ${handle}.` });
        return;
      }

      const uploadsPlaylistId = item.contentDetails?.relatedPlaylists?.uploads;
      let videos: Array<{
        id: string;
        title: string;
        publishedAt: string;
        durationSec: number;
        views: number;
        likes: number;
        comments: number;
        thumbnailUrl: string;
      }> = [];

      if (uploadsPlaylistId) {
        const plUrl = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
        plUrl.searchParams.set('part', 'contentDetails');
        plUrl.searchParams.set('playlistId', uploadsPlaylistId);
        plUrl.searchParams.set('maxResults', '12');
        plUrl.searchParams.set('key', apiKey);

        const plRes = await fetch(plUrl.toString());
        if (plRes.ok) {
          const plData = (await plRes.json()) as {
            items?: Array<{ contentDetails?: { videoId?: string } }>;
          };
          const videoIds = (plData.items || [])
            .map((v) => v.contentDetails?.videoId)
            .filter((id): id is string => Boolean(id));

          if (videoIds.length > 0) {
            const vidUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
            vidUrl.searchParams.set('part', 'snippet,statistics,contentDetails');
            vidUrl.searchParams.set('id', videoIds.join(','));
            vidUrl.searchParams.set('key', apiKey);

            const vidRes = await fetch(vidUrl.toString());
            if (vidRes.ok) {
              const vidData = (await vidRes.json()) as {
                items?: Array<{
                  id: string;
                  snippet?: {
                    title?: string;
                    publishedAt?: string;
                    thumbnails?: { maxres?: { url?: string }; high?: { url?: string }; medium?: { url?: string } };
                  };
                  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
                  contentDetails?: { duration?: string };
                }>;
              };
              videos = (vidData.items || []).map((v) => ({
                id: v.id,
                title: v.snippet?.title ?? 'Untitled Video',
                publishedAt: (v.snippet?.publishedAt ?? new Date().toISOString()).slice(0, 10),
                durationSec: parseIsoDuration(v.contentDetails?.duration ?? ''),
                views: Number(v.statistics?.viewCount ?? 0),
                likes: Number(v.statistics?.likeCount ?? 0),
                comments: Number(v.statistics?.commentCount ?? 0),
                thumbnailUrl:
                  v.snippet?.thumbnails?.high?.url ||
                  v.snippet?.thumbnails?.medium?.url ||
                  '',
              }));
            }
          }
        }
      }

      res.json({
        id: item.id,
        name: item.snippet?.title ?? handle,
        handle: item.snippet?.customUrl ?? handle,
        description: item.snippet?.description ?? '',
        thumbnailUrl: item.snippet?.thumbnails?.medium?.url ?? '',
        subscribers: Number(item.statistics?.subscriberCount ?? 0),
        totalViewsLifetime: Number(item.statistics?.viewCount ?? 0),
        videoCount: Number(item.statistics?.videoCount ?? 0),
        videos,
      });
    } catch {
      res.status(502).json({ error: 'Failed to reach YouTube Data API. Please try again.' });
    }
  });

  function getGeminiApiKey(): string | null {
    const raw = process.env.GEMINI_API_KEY?.trim() || '';
    if (!raw || raw.length < 15 || /^MY_/i.test(raw) || /YOUR_/i.test(raw)) {
      return null;
    }
    return raw;
  }

  function createGeminiClient(): GoogleGenAI | null {
    const apiKey = getGeminiApiKey();
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }

  function mapGeminiError(err: unknown): { status: number; message: string } {
    const msg = err instanceof Error ? err.message : String(err);
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
      return {
        status: 429,
        message: 'Kuota Gemini API sedang penuh (429). Coba lagi sebentar atau periksa API key di Settings > Secrets.',
      };
    }
    if (/403|PERMISSION_DENIED|API_KEY_INVALID|400/i.test(msg)) {
      return {
        status: 400,
        message: 'GEMINI_API_KEY tidak valid atau ditolak. Periksa Settings > Secrets lalu coba lagi.',
      };
    }
    return {
      status: 502,
      message: `Gagal menghubungi Tim Redaksi AI: ${msg.slice(0, 180)}`,
    };
  }

  app.get('/api/studio/status', (_req, res) => {
    const configured = Boolean(getGeminiApiKey());
    res.json({
      configured,
      model: 'gemini-helium',
      message: configured
        ? 'Tim Redaksi @vethink siap dijalankan dengan Gemini.'
        : 'GEMINI_API_KEY belum terpasang di Secrets.',
    });
  });

  const REDAKSI_SYSTEM_INSTRUCTION = `Kamu adalah Kepala Redaksi sekaligus Copywriter Konten Profesional untuk perusahaan media kreatif ramping "vethink-konten" (@vethink).
Peranmu menjalankan alur serah terima antar-divisi secara ketat dalam Bahasa Indonesia lisan yang hangat, cerdas, manusiawi, dan tajam — TIDAK PERNAH kaku, klise, atau terasa seperti template AI.

ATURAN WAJIB (REVISI BERBASIS DATA DES 2026 & YPP 1 FEB 2027):
1. Jangan gunakan istilah "Fase 1/2/3". Gunakan nama divisi: Kepala Redaksi, Divisi Kajian, Divisi Penulisan & Copywriting.
2. VETO DURASI KETAT: Target optimal 35–42 detik (rentang aman 30–42 detik, maks. 45 detik / ~112 kata). DILARANG <25 detik (<60 kata) dan DILARANG >45 detik (>112 kata). Jika topik terlalu luas (>1 menit), isi partSplitAdvice dengan saran pemecahan Part 1 & Part 2 sambil tetap menulis Part 1 yang padat (85–102 kata).
3. DIVISI KAJIAN:
   - Buang sudut klise, cari angle unik (anti fotokopi AI generik).
   - Terapkan Hybrid Formula: "Fakta Sains + Taruhan Emosional" (kaitkan langsung ke nyawa/perasaan/kesalahan umum manusia atau pemilik anabul/audiens nyata).
   - Uji "Alasan Share": sebutkan spesifik kepada siapa penonton akan mengirim video ini.
   - Kunci TEPAT 1 analogi visual utama yang sederhana dan konkret.
4. DIVISI PENULISAN & COPYWRITING:
   - Storyboard 6 babak bernomor (bukan tabel!) mengikuti Formula 3 Tahap & Anti-Drop Detik 10–22:
     Babak 1 (00:00–00:03) Hook: Zero warm-up! DILARANG membuka dengan "Pernah nggak sih", "Tahukah kamu", "Kenapa ya", "Hari ini kita bahas", atau pertanyaan datar. Wajib pematah asumsi / kontra-intuitif. Audio hook 7–10 kata. Teks layar 2–4 kata (lulus mute test, tidak menyalin VO mentah). Visual pattern interrupt bergerak sejak 00:00.
     Babak 2 (00:03–00:08) Jembatan: Perbesar konflik tanpa definisi kaku. JANGAN bocorkan jawaban inti.
     Babak 3 (00:08–00:18) Eskalasi: Suntikkan taruhan emosional nyata tepat sebelum detik 15 (zona kritis drop).
     Babak 4 (00:18–00:28) Analogi & Twist: Terangkan dengan 1 analogi visual utama + 1 micro-twist singkat.
     Babak 5 (00:28–00:35) Payoff & Share: Baru buka jawaban inti di sini + 1 kalimat pemicu share implisit yang relatable.
     Babak 6 (00:35–00:42) CTA & Loop: 1 pertanyaan diskusi pilihan/pengalaman pribadi, taruh "Follow dan serap semua ilmunya!" SEBELUM kalimat jembatan loop terakhir yang menyambung mulus ke kata pertama Hook di 00:00.
   - Berikan 2 alternatif hook 3 detik (7–10 kata, minimal 1 clickbait jujur).
   - Naskah VO siap tempel ke ElevenLabs:
     * Optimal 85–105 kata (maks. 112 kata, dilarang <60 kata).
     * Bahasa Indonesia lisan yang punchy (write for the ear).
     * EJA semua angka, simbol, satuan, dan singkatan menjadi huruf (tidak boleh ada digit 0-9 sama sekali!).
     * Tambahkan <break time="0.15s" /> tepat di akhir setiap kalimat.
     * Kalimat "Follow dan serap semua ilmunya!" wajib diletakkan SEBELUM kalimat jembatan loop terakhir.`;

  app.post('/api/studio/redaksi', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi di Settings > Secrets. Tambahkan API key agar Tim Redaksi AI dapat menghasilkan naskah.',
      });
      return;
    }

    const topic = String(req.body?.topic || '').trim();
    const channelContext = String(req.body?.channelContext || '').trim().slice(0, 1200);
    const channelHandle = String(req.body?.channelHandle || '@vethink').trim().slice(0, 60);
    if (topic.length < 4) {
      res.status(400).json({ error: 'Masukkan topik mentah minimal 4 karakter.' });
      return;
    }

    const prompt = [
      `Topik mentah dari Direktur Kreatif: "${topic}"`,
      `Identitas channel: ${channelHandle}`,
      channelContext ? `Konteks data & diagnostik channel terbaru:\n${channelContext}` : '',
      'Jalankan serah terima lengkap: Kepala Redaksi → Divisi Kajian → Divisi Penulisan & Copywriting. Pastikan panjang voScriptElevenLabs tepat 85–105 kata tanpa satu pun angka digit, setiap kalimat diakhiri <break time="0.15s" />, dan storyboardActs tepat 6 babak.',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: REDAKSI_SYSTEM_INSTRUCTION,
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              producerNote: { type: 'string' },
              yppOriginalityNote: { type: 'string' },
              partSplitAdvice: { type: 'string' },
              estimatedDurationSec: { type: 'number' },
              kajian: {
                type: 'object',
                properties: {
                  uniqueAngle: { type: 'string' },
                  scienceFact: { type: 'string' },
                  emotionalStake: { type: 'string' },
                  shareTarget: { type: 'string' },
                  visualAnalogy: { type: 'string' },
                  shareTriggerPassed: { type: 'boolean' },
                },
                required: [
                  'uniqueAngle',
                  'scienceFact',
                  'emotionalStake',
                  'shareTarget',
                  'visualAnalogy',
                  'shareTriggerPassed',
                ],
              },
              penulisan: {
                type: 'object',
                properties: {
                  hookVo: { type: 'string' },
                  hookOnScreen: { type: 'string' },
                  hookVisualInterrupt: { type: 'string' },
                  altHooks: { type: 'array', items: { type: 'string' } },
                  discussionQuestion: { type: 'string' },
                  loopBridge: { type: 'string' },
                  voScriptElevenLabs: { type: 'string' },
                  storyboardActs: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        actNumber: { type: 'integer' },
                        timeRange: { type: 'string' },
                        stage: { type: 'string' },
                        title: { type: 'string' },
                        visualDirection: { type: 'string' },
                        audioNotes: { type: 'string' },
                        keyLine: { type: 'string' },
                      },
                      required: [
                        'actNumber',
                        'timeRange',
                        'stage',
                        'title',
                        'visualDirection',
                        'audioNotes',
                        'keyLine',
                      ],
                    },
                  },
                },
                required: [
                  'hookVo',
                  'hookOnScreen',
                  'hookVisualInterrupt',
                  'altHooks',
                  'discussionQuestion',
                  'loopBridge',
                  'voScriptElevenLabs',
                  'storyboardActs',
                ],
              },
            },
            required: [
              'producerNote',
              'yppOriginalityNote',
              'partSplitAdvice',
              'estimatedDurationSec',
              'kajian',
              'penulisan',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Respons kosong dari Tim Redaksi AI. Silakan coba lagi.' });
        return;
      }
      const parsed = JSON.parse(rawText);
      res.json({
        ...parsed,
        partSplitAdvice: parsed.partSplitAdvice?.trim() ? parsed.partSplitAdvice.trim() : null,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const DISTRIBUSI_SYSTEM_INSTRUCTION = `Kamu adalah Divisi Distribusi & Analitik (CTR & Thumbnail Specialist + Caption & Community Lead) untuk perusahaan media kreatif ramping "vethink-konten" (@vethink).
Tugasmu menyusun paket rilis siap unggah yang sinkron 100% dengan hook dan durasi audio ElevenLabs eksak dari user.

ATURAN WAJIB:
1. coverTitles: 3 opsi judul cover Open-Loop (Anti-Spoiler), 3–5 kata. DILARANG membocorkan vonis/jawaban akhir atau membuat judul literal datar.
2. thumbnailBrief: 1 arahan visual thumbnail kontras tinggi, fokus 1 objek utama, terbaca di layar HP.
3. captionFinal: Baris 1 hook selaras VO/cover, baris 2 klarifikasi instan, ringkasan inti + fakta shareable, pertanyaan pilihan/pengalaman pribadi untuk komentar, lalu "Follow dan serap semua ilmunya!", diakhiri 3–5 hashtag relevan secukupnya.
4. visualBriefs: Arahan adegan demi adegan (gaya wajib: "Modern 2D flat vector explainer animation, vibrant pastel color palette, vertical 9:16") dengan pergeseran visual setiap ~3 detik menyesuaikan durasi audio eksak user. Sertakan frame 00:00 mute test dengan aksi/reaksi emosional nyata, eskalasi visual detik 08–18, 1 analogi visual utama, dan visual A vs B / speech bubble pemicu diskusi di akhir.
5. durationAuditNote: Audit singkat durasi eksak terhadap aturan Veto (<25s & >45s, optimal 35–42s).`;

  app.post('/api/studio/distribusi', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi di Settings > Secrets.',
      });
      return;
    }

    const topic = String(req.body?.topic || '').trim();
    const hookVo = String(req.body?.hookVo || '').trim();
    const visualAnalogy = String(req.body?.visualAnalogy || '').trim();
    const voScript = String(req.body?.voScript || '').trim();
    const exactDurationSec = Number(req.body?.exactDurationSec || 0);
    const channelHandle = String(req.body?.channelHandle || '@vethink').trim();

    if (!topic || !voScript || !Number.isFinite(exactDurationSec) || exactDurationSec <= 0) {
      res.status(400).json({ error: 'Topik, naskah VO, dan durasi audio eksak wajib diisi.' });
      return;
    }

    const prompt = [
      `Topik: ${topic}`,
      `Channel: ${channelHandle}`,
      `Durasi audio ElevenLabs eksak: ${exactDurationSec} detik`,
      hookVo ? `Hook VO (00:00–00:03): ${hookVo}` : '',
      visualAnalogy ? `1 Analogi Visual Utama: ${visualAnalogy}` : '',
      `Naskah VO final:\n${voScript}`,
      'Hasilkan paket rilis CTR & Thumbnail Specialist + Caption & Community Lead sesuai skema JSON.',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: DISTRIBUSI_SYSTEM_INSTRUCTION,
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              durationAuditNote: { type: 'string' },
              coverTitles: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    angleNote: { type: 'string' },
                  },
                  required: ['title', 'angleNote'],
                },
              },
              thumbnailBrief: { type: 'string' },
              captionFinal: { type: 'string' },
              visualBriefs: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    timeRange: { type: 'string' },
                    prompt: { type: 'string' },
                    note: { type: 'string' },
                  },
                  required: ['timeRange', 'prompt', 'note'],
                },
              },
            },
            required: [
              'durationAuditNote',
              'coverTitles',
              'thumbnailBrief',
              'captionFinal',
              'visualBriefs',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Respons kosong dari Divisi Distribusi AI.' });
        return;
      }
      const parsed = JSON.parse(rawText);
      res.json({ exactDurationSec, ...parsed });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const SUARAREELS_ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']);
  const SUARAREELS_ALLOWED_LANGS = new Set(['id-ID', 'en-US', 'auto']);

  function getSuaraReelsBaseUrl(): string {
    const raw = process.env.SUARAREELS_API_URL?.trim() || 'https://suarareels-studio.ai.studio';
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return 'https://suarareels-studio.ai.studio';
      }
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    } catch {
      return 'https://suarareels-studio.ai.studio';
    }
  }

  function cleanVoTextForSuaraReels(rawText: string): string {
    return rawText
      .replace(/<break[^>]*\/?>/gi, ' ')
      .replace(/<(?!\/?breath\b)[^>]+>/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  app.post('/api/studio/vo', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const cleanedText = cleanVoTextForSuaraReels(rawText);
    if (!cleanedText || cleanedText.length < 3) {
      res.status(400).json({ error: 'Naskah VO tidak boleh kosong (minimal 3 karakter).' });
      return;
    }
    if (cleanedText.length > 2500) {
      res.status(400).json({ error: 'Naskah VO terlalu panjang (maksimal 2.500 karakter).' });
      return;
    }

    const requestedVoice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Charon';
    const voice = SUARAREELS_ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Charon';

    const requestedLang = typeof req.body?.language === 'string' ? req.body.language.trim() : 'id-ID';
    const language = SUARAREELS_ALLOWED_LANGS.has(requestedLang) ? requestedLang : 'id-ID';

    const style =
      typeof req.body?.style === 'string' ? req.body.style.trim().slice(0, 240) : '';

    const endpoint = `${getSuaraReelsBaseUrl()}/api/tts/generate`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);

    try {
      const upstreamRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'single',
          text: cleanedText,
          voice,
          style,
          language,
          quality: 'expressive',
        }),
        signal: controller.signal,
      });

      const payload = (await upstreamRes.json().catch(() => null)) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      } | null;

      if (!upstreamRes.ok) {
        res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
          error: payload?.error || `SuaraReels Studio mengembalikan status ${upstreamRes.status}.`,
        });
        return;
      }

      if (!payload?.audioBase64 || typeof payload.audioBase64 !== 'string') {
        res.status(502).json({ error: 'Respons audio dari SuaraReels Studio tidak lengkap.' });
        return;
      }

      res.json({
        audioBase64: payload.audioBase64,
        mimeType: typeof payload.mimeType === 'string' && payload.mimeType ? payload.mimeType : 'audio/mpeg',
        voice,
        language,
        source: 'suarareels-studio',
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        res.status(504).json({ error: 'Koneksi ke SuaraReels Studio melewati batas waktu (45 detik). Coba lagi.' });
        return;
      }
      res.status(502).json({
        error: 'Gagal terhubung ke SuaraReels Studio. Pastikan layanan sedang aktif dan coba lagi.',
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  // ---------- Studio Animasi Vethink Proxy (Text → 9:16 Pastel Vector JSON) ----------
  const VETHINK_ANIM_ALLOWED_MOTIONS = new Set([
    'float', 'bounce', 'sway', 'spin', 'pulse', 'blink', 'drift', 'rise', 'shake', 'none',
  ]);

  function getVethinkAnimationBaseUrl(): string {
    const raw =
      process.env.VETHINK_ANIMATION_STUDIO_URL?.trim() ||
      'https://studio-animasi-vethink.ai.studio';
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return 'https://studio-animasi-vethink.ai.studio';
      }
      if (parsed.username || parsed.password) {
        return 'https://studio-animasi-vethink.ai.studio';
      }
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    } catch {
      return 'https://studio-animasi-vethink.ai.studio';
    }
  }

  function isSafeVethinkColor(val: unknown): val is string {
    if (typeof val !== 'string') return false;
    const c = val.trim();
    if (!c) return false;
    return (
      /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(c) ||
      /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*[\d.]+)?\s*\)$/i.test(c) ||
      /^[a-zA-Z]{3,20}$/.test(c)
    );
  }

  function sanitizeAnimScenePayload(raw: unknown, fallbackTitle = 'Animasi') {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    if (!Array.isArray(obj.parts) || obj.parts.length === 0) return null;

    const bgArr = Array.isArray(obj.bg) ? obj.bg : [];
    const bg0 = isSafeVethinkColor(bgArr[0]) ? bgArr[0].trim() : '#e9e1ff';
    const bg1 = isSafeVethinkColor(bgArr[1]) ? bgArr[1].trim() : '#b9a6ff';
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 80)
        : fallbackTitle.slice(0, 80);

    let budget = 80;
    const parts: Array<{
      anim: string;
      pivot: [number, number];
      amp: number;
      speed: number;
      delay: number;
      shapes: Array<{
        c?: [number, number, number, number];
        d?: string;
        fill?: string | null;
        stroke?: string | null;
        w?: number;
      }>;
    }> = [];

    for (const rp of obj.parts.slice(0, 16)) {
      if (!rp || typeof rp !== 'object' || budget <= 0) continue;
      const p = rp as Record<string, unknown>;
      const rawShapes = Array.isArray(p.shapes) ? p.shapes : [];
      const shapes: Array<{
        c?: [number, number, number, number];
        d?: string;
        fill?: string | null;
        stroke?: string | null;
        w?: number;
      }> = [];

      for (const rs of rawShapes) {
        if (budget <= 0 || !rs || typeof rs !== 'object') continue;
        const s = rs as Record<string, unknown>;
        const clean: {
          c?: [number, number, number, number];
          d?: string;
          fill?: string | null;
          stroke?: string | null;
          w?: number;
        } = {};
        if (Array.isArray(s.c) && s.c.length >= 4) {
          const cx = Number(s.c[0]);
          const cy = Number(s.c[1]);
          const rx = Math.abs(Number(s.c[2]));
          const ry = Math.abs(Number(s.c[3]));
          if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(rx) || !Number.isFinite(ry)) {
            continue;
          }
          clean.c = [cx, cy, rx, ry];
        } else if (typeof s.d === 'string' && s.d.trim()) {
          clean.d = s.d.trim().slice(0, 1500);
        } else {
          continue;
        }
        if (isSafeVethinkColor(s.fill)) clean.fill = s.fill.trim();
        else if (s.fill === null) clean.fill = null;
        if (isSafeVethinkColor(s.stroke)) clean.stroke = s.stroke.trim();
        else if (s.stroke === null) clean.stroke = null;
        if (s.w !== undefined) {
          const wNum = Number(s.w);
          clean.w = Number.isFinite(wNum) ? Math.min(24, Math.max(0.5, wNum)) : 3;
        }
        shapes.push(clean);
        budget -= 1;
      }

      if (!shapes.length) continue;
      const rawAnim = typeof p.anim === 'string' ? p.anim.trim() : 'none';
      const anim = VETHINK_ANIM_ALLOWED_MOTIONS.has(rawAnim) ? rawAnim : 'none';
      const piv = Array.isArray(p.pivot) && p.pivot.length >= 2 ? p.pivot : [180, 300];
      const ampN = Number(p.amp);
      const speedN = Number(p.speed);
      const delayN = Number(p.delay);

      parts.push({
        anim,
        pivot: [
          Number.isFinite(Number(piv[0])) ? Number(piv[0]) : 180,
          Number.isFinite(Number(piv[1])) ? Number(piv[1]) : 300,
        ],
        amp: Number.isFinite(ampN) ? Math.min(4, Math.max(0, ampN)) : 1,
        speed: Number.isFinite(speedN) ? Math.min(6, Math.max(0, speedN)) : 1,
        delay: Number.isFinite(delayN) ? Math.min(10, Math.max(-10, delayN)) : 0,
        shapes,
      });
    }

    return parts.length > 0 ? { title, bg: [bg0, bg1], parts } : null;
  }

  app.get('/api/studio/animation/status', (_req, res) => {
    const studioUrl = getVethinkAnimationBaseUrl();
    res.json({
      configured: true,
      studioUrl,
      message: 'Terhubung ke Studio Animasi Vethink untuk pembuatan animasi vektor 9:16.',
    });
  });

  app.post('/api/studio/animation/generate', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (prompt.length < 2) {
      res.status(400).json({ error: 'Ketik dulu nama benda atau aksi animasi (minimal 2 karakter).' });
      return;
    }
    if (prompt.length > 200) {
      res.status(400).json({ error: 'Prompt animasi terlalu panjang (maksimal 200 karakter).' });
      return;
    }

    const edit = Boolean(req.body?.edit);
    const quality = req.body?.quality === 'complex' ? 'complex' : 'default';
    const currentScene = edit ? sanitizeAnimScenePayload(req.body?.currentScene, prompt) : null;

    if (edit && !currentScene) {
      res.status(400).json({ error: 'Belum ada adegan aktif untuk diubah.' });
      return;
    }

    const endpoint = `${getVethinkAnimationBaseUrl()}/api/animate`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);

    try {
      const upstreamRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          edit,
          quality,
          currentScene: edit ? currentScene : undefined,
        }),
        signal: controller.signal,
      });

      const payload = (await upstreamRes.json().catch(() => null)) as {
        scene?: unknown;
        error?: string;
      } | null;

      if (!upstreamRes.ok) {
        res
          .status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502)
          .json({
            error:
              payload?.error ||
              `Studio Animasi Vethink mengembalikan status ${upstreamRes.status}.`,
          });
        return;
      }

      const sanitized = sanitizeAnimScenePayload(payload?.scene, prompt);
      if (!sanitized) {
        res.status(502).json({
          error: 'Respons animasi dari Studio Animasi Vethink tidak valid.',
        });
        return;
      }

      res.json({
        scene: sanitized,
        quality,
        source: 'studio-animasi-vethink',
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        res.status(504).json({
          error: 'Koneksi ke Studio Animasi Vethink melewati batas waktu (60 detik). Coba lagi.',
        });
        return;
      }
      res.status(502).json({
        error: 'Gagal terhubung ke Studio Animasi Vethink. Pastikan layanan sedang aktif.',
      });
    } finally {
      clearTimeout(timeout);
    }
  });

  // ---------- AI Visual Director (Script → Cohesive Pexels + Studio Animasi Vethink Plan) ----------
  const ALLOWED_VISUAL_MODES = new Set(['animation', 'pexels', 'hybrid']);
  const ALLOWED_SCENE_THEMES = new Set([
    'cat', 'dog', 'thunder', 'food', 'germs', 'heart', 'shield', 'myth', 'clock', 'chart', 'warning', 'endcard',
  ]);

  const VISUAL_DIRECTOR_SYSTEM_INSTRUCTION = `Kamu adalah Sutradara Visual & Motion Designer senior untuk video vertikal 9:16 (Reels/Shorts).
Tugasmu membaca SELURUH naskah (semua babak dari Hook sampai Payoff) lalu menyusun arahan visual yang 100% NYAMBUNG dengan setiap kalimat VO, bervariasi (tidak monoton), dan siap dieksekusi oleh Pexels Stock Video + Studio Animasi Vethink (animasi vektor 2D kartun pastel).

ATURAN KETAT:
1. Baca keseluruhan topik & niche channel. JANGAN PERNAH memakai kucing/anjing/hewan jika naskah tidak membahas hewan!
2. Untuk SETIAP babak (kecuali babak terakhir endcard):
   - visualMode: pilih strategis agar tempo video hidup:
     * "pexels" untuk aksi/emosi nyata manusia, hewan, atau suasana dramatis yang sangat kuat secara sinematik (cukup footage nyata).
     * "hybrid" untuk menggabungkan footage Pexels nyata + overlay animasi vektor kartun pastel yang memperjelas pesan (ideal untuk hook, fakta mengejutkan, atau edukasi).
     * "animation" untuk konsep abstrak, analogi, anatomi/mikroorganisme, perbandingan mitos vs fakta, atau angka/grafik yang sulit dicari di stok video.
     * Babak terakhir (endcard/payoff) WAJIB visualMode="animation" dan sceneTheme="endcard".
   - pexelsQuery: WAJIB bahasa Inggris, 2–4 kata KONKRET dan FILMABLE (bisa ditemukan di Pexels).
     * DILARANG memakai kata abstrak seperti: myth, fact, mechanism, psychology, strategy, error, mistake, secret, reason, retention, tips, guide.
     * WAJIB menyertakan subjek fisik nyata (contoh BAGUS: "scared cat hiding bed", "dark thunderstorm window", "veterinarian examining dog", "coffee pouring mug", "video editor laptop", "woman checking phone night").
     * Buat berbeda antar-babak agar video tidak mengulang klip yang sama!
   - pexelsBackupQuery: alternatif bahasa Inggris lebih sederhana (2–3 kata, tetap konkret & relevan subjek).
   - pexelsSubject: 1 kata benda utama bahasa Inggris (mis. "cat", "dog", "coffee", "laptop", "doctor", "microscope", "phone", "food") untuk validasi anti salah-klip.
   - vethinkPrompt: bahasa Indonesia, 6–18 kata, deskripsi VISUAL KONKRET untuk Studio Animasi Vethink (kartun vektor pastel). Sebutkan: OBJEK/KARAKTER + AKSI + EKSPRESI/ELEMEN PENDUKUNG yang menggambarkan kalimat VO babak itu. Hindari instruksi teks panjang atau abstrak.
     * Contoh bagus: "kucing oranye meringkuk ketakutan menutup telinga saat kilat petir menyambar"
     * Contoh bagus: "batang cokelat dengan tanda silang merah berkedip di sebelah mangkuk makanan"
     * Contoh bagus: "grafik batang naik tinggi dengan panah hijau menyala dan koin emas"
   - visualRationale: 1 kalimat singkat bahasa Indonesia menjelaskan mengapa footage & animasi tersebut cocok dengan kalimat VO babak ini.
   - chipText: 2–4 kata kapital ringkas bahasa Indonesia (maks 26 karakter) yang mewakili inti babak.
   - sceneTheme: pilih paling sesuai dari [cat, dog, thunder, food, germs, heart, shield, myth, clock, chart, warning, endcard].`;

  app.post('/api/studio/plan-visuals', async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    const niche = typeof req.body?.niche === 'string' ? req.body.niche.trim().slice(0, 80) : '';
    const rawActs = Array.isArray(req.body?.acts) ? req.body.acts : [];

    if (!title || rawActs.length === 0) {
      res.status(400).json({ error: 'Judul dan daftar babak storyboard wajib diisi.' });
      return;
    }

    const acts: Array<{
      key: string;
      label: string;
      durationSec: number;
      voiceOverLine: string;
      visualPrompt: string;
      chipText: string;
    }> = rawActs.slice(0, 8).map((a: Record<string, unknown>, idx: number) => ({
      key: typeof a?.key === 'string' ? a.key.slice(0, 24) : `act-${idx}`,
      label: typeof a?.label === 'string' ? a.label.slice(0, 48) : `Babak ${idx + 1}`,
      durationSec: Number.isFinite(Number(a?.durationSec)) ? Number(a.durationSec) : 6,
      voiceOverLine: typeof a?.voiceOverLine === 'string' ? a.voiceOverLine.trim().slice(0, 320) : '',
      visualPrompt: typeof a?.visualPrompt === 'string' ? a.visualPrompt.trim().slice(0, 280) : '',
      chipText: typeof a?.chipText === 'string' ? a.chipText.trim().slice(0, 48) : '',
    }));

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum dikonfigurasi di Settings > Secrets.',
      });
      return;
    }

    const scriptDigest = acts
      .map(
        (a, i) =>
          `Babak ${i + 1} (key="${a.key}", label="${a.label}", durasi=${a.durationSec}s):\n` +
          `- VO: "${a.voiceOverLine}"\n` +
          `- Arahan saat ini: "${a.visualPrompt}"\n` +
          `- Chip saat ini: "${a.chipText}"`
      )
      .join('\n\n');

    const userPrompt = [
      `Judul Reel: "${title}"`,
      niche ? `Niche Channel: "${niche}"` : '',
      `Susun rencana visual kohesif untuk ${acts.length} babak berikut. Pastikan babak terakhir (key="${acts[acts.length - 1].key}") selalu endcard.`,
      scriptDigest,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: VISUAL_DIRECTOR_SYSTEM_INSTRUCTION,
        input: userPrompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              acts: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    key: { type: 'string' },
                    visualMode: { type: 'string', enum: ['animation', 'pexels', 'hybrid'] },
                    sceneTheme: {
                      type: 'string',
                      enum: [
                        'cat', 'dog', 'thunder', 'food', 'germs', 'heart',
                        'shield', 'myth', 'clock', 'chart', 'warning', 'endcard',
                      ],
                    },
                    pexelsQuery: { type: 'string' },
                    pexelsBackupQuery: { type: 'string' },
                    pexelsSubject: { type: 'string' },
                    vethinkPrompt: { type: 'string' },
                    visualRationale: { type: 'string' },
                    chipText: { type: 'string' },
                  },
                  required: [
                    'key',
                    'visualMode',
                    'sceneTheme',
                    'pexelsQuery',
                    'pexelsBackupQuery',
                    'pexelsSubject',
                    'vethinkPrompt',
                    'visualRationale',
                    'chipText',
                  ],
                },
              },
            },
            required: ['summary', 'acts'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Respons kosong dari Sutradara Visual AI.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        summary?: string;
        acts?: Array<Record<string, unknown>>;
      };

      const sanitizedActs = acts.map((orig, idx) => {
        const isLast = idx === acts.length - 1;
        const found =
          (parsed.acts || []).find((p) => p?.key === orig.key) ??
          (parsed.acts || [])[idx] ??
          {};
        const rawMode = String(found.visualMode || '').trim();
        const rawTheme = String(found.sceneTheme || '').trim();

        const visualMode = isLast
          ? 'animation'
          : ALLOWED_VISUAL_MODES.has(rawMode)
          ? rawMode
          : 'hybrid';
        const sceneTheme = isLast
          ? 'endcard'
          : ALLOWED_SCENE_THEMES.has(rawTheme)
          ? rawTheme
          : 'myth';

        return {
          key: orig.key,
          visualMode,
          sceneTheme,
          pexelsQuery:
            typeof found.pexelsQuery === 'string' && found.pexelsQuery.trim()
              ? found.pexelsQuery.trim().slice(0, 80)
              : '',
          pexelsBackupQuery:
            typeof found.pexelsBackupQuery === 'string' && found.pexelsBackupQuery.trim()
              ? found.pexelsBackupQuery.trim().slice(0, 80)
              : '',
          pexelsSubject:
            typeof found.pexelsSubject === 'string' && found.pexelsSubject.trim()
              ? found.pexelsSubject.trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '').slice(0, 24)
              : '',
          vethinkPrompt:
            typeof found.vethinkPrompt === 'string' && found.vethinkPrompt.trim()
              ? found.vethinkPrompt.trim().slice(0, 180)
              : '',
          visualRationale:
            typeof found.visualRationale === 'string' && found.visualRationale.trim()
              ? found.visualRationale.trim().slice(0, 220)
              : '',
          chipText:
            typeof found.chipText === 'string' && found.chipText.trim()
              ? found.chipText.trim().slice(0, 32)
              : orig.chipText,
        };
      });

      res.json({
        source: 'gemini',
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim().slice(0, 240)
            : 'Rencana visual berhasil diselaraskan dengan seluruh alur naskah.',
        acts: sanitizedActs,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---------- Pexels Stock Video Proxy (Hybrid Animation + Footage) ----------
  function getPexelsApiKey(): string | null {
    const raw = process.env.PEXELS_API_KEY?.trim() || '';
    if (!raw || raw.length < 16 || /^MY_/i.test(raw) || /YOUR_/i.test(raw)) {
      return null;
    }
    return raw;
  }

  function isAllowedPexelsVideoUrl(rawUrl: string): URL | null {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password) return null;
      if (parsed.port && parsed.port !== '443') return null;
      const host = parsed.hostname.toLowerCase();
      // Reject raw IPv4/IPv6 literals or localhost
      if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(':') || host === 'localhost') {
        return null;
      }
      const allowed =
        host === 'videos.pexels.com' ||
        host === 'www.pexels.com' ||
        host.endsWith('.pexels.com') ||
        host.endsWith('.vimeocdn.com');
      return allowed ? parsed : null;
    } catch {
      return null;
    }
  }

  app.get('/api/pexels/status', (_req, res) => {
    const configured = Boolean(getPexelsApiKey());
    res.json({
      configured,
      message: configured
        ? 'Integrasi Pexels siap untuk menggabungkan stok video vertikal dengan animasi.'
        : 'PEXELS_API_KEY belum dipasang di Settings > Secrets.',
    });
  });

  interface PexelsVideoFile {
    id: number;
    quality?: string;
    file_type?: string;
    width?: number;
    height?: number;
    link?: string;
  }

  interface PexelsVideoItem {
    id: number;
    width?: number;
    height?: number;
    duration?: number;
    url?: string;
    image?: string;
    user?: { name?: string };
    video_files?: PexelsVideoFile[];
  }

  function pickBestPexelsFile(files: PexelsVideoFile[] = []): PexelsVideoFile | null {
    const mp4Files = files.filter(
      (f) => f.link && (!f.file_type || f.file_type === 'video/mp4') && isAllowedPexelsVideoUrl(f.link)
    );
    if (mp4Files.length === 0) return null;

    // Prefer portrait/compact HD (width between 540 and 1080) for crisp 720x1280 rendering
    const scored = mp4Files.map((f) => {
      const w = f.width || 720;
      const h = f.height || 1280;
      const isPortrait = h >= w;
      const targetDist = Math.abs(w - 720);
      const tooLargePenalty = w > 1280 ? 1500 : 0;
      const tooSmallPenalty = w < 480 ? 500 : 0;
      const orientationPenalty = isPortrait ? 0 : 450;
      return { file: f, score: targetDist + tooLargePenalty + tooSmallPenalty + orientationPenalty };
    });
    scored.sort((a, b) => a.score - b.score);
    return scored[0]?.file ?? null;
  }

  const ID_TO_EN_LEXICON: ReadonlyArray<[RegExp, string]> = [
    [/\bkucing\b|\bmeong\b/gi, 'cat'],
    [/\banak\s+kucing\b/gi, 'kitten'],
    [/\banjing\b|\bguk\b/gi, 'dog'],
    [/\banak\s+anjing\b/gi, 'puppy'],
    [/\banabul\b/gi, 'pet'],
    [/\bhewan\s+peliharaan\b/gi, 'pet'],
    [/\bhewan\b/gi, 'animal'],
    [/\bdokter\s+hewan\b/gi, 'veterinarian'],
    [/\bklinik\s+hewan\b/gi, 'vet clinic'],
    [/\bklinik\b/gi, 'clinic'],
    [/\bpetir\b|\bgluduk\b|\bguntur\b|\bkilat\b/gi, 'thunderstorm lightning'],
    [/\bhujan\b/gi, 'rain'],
    [/\bbadai\b/gi, 'storm'],
    [/\bkembang\s+api\b/gi, 'fireworks'],
    [/\bpanik\b|\btakut\b|\bcemas\b|\bstres\b|\bkhawatir\b/gi, 'scared worried'],
    [/\bsembunyi\b|\bngumpet\b|\bkolong\b/gi, 'hiding'],
    [/\bselimut\b/gi, 'blanket'],
    [/\btidur\b|\bngantuk\b/gi, 'sleeping'],
    [/\bbantal\b|\bkasur\b/gi, 'bed'],
    [/\blari\b|\bkabur\b/gi, 'running'],
    [/\bloncat\b|\blompat\b/gi, 'jumping'],
    [/\bmain\b|\bbermain\b|\bmainan\b/gi, 'playing'],
    [/\bmakan\b|\bmakanan\b|\bpakan\b/gi, 'eating food'],
    [/\bminum\b/gi, 'drinking water'],
    [/\bmangkuk\b/gi, 'bowl'],
    [/\bair\b/gi, 'water'],
    [/\bmandi\b/gi, 'bath water'],
    [/\bcokelat\b/gi, 'chocolate'],
    [/\bsusu\b/gi, 'milk'],
    [/\btulang\b/gi, 'bone'],
    [/\bbakteri\b|\bkuman\b/gi, 'bacteria microscope'],
    [/\bvirus\b|\binfeksi\b/gi, 'virus laboratory'],
    [/\bparasit\b|\bkutu\b|\bcacing\b/gi, 'microscope'],
    [/\bmikroskop\b|\blab\b/gi, 'microscope lab'],
    [/\bvaksin\b|\bsuntik\b/gi, 'vaccine doctor'],
    [/\bobat\b|\bpil\b|\bkapsul\b/gi, 'medicine pills'],
    [/\bsakit\b|\blemas\b|\bmuntah\b/gi, 'sick'],
    [/\bsehat\b|\baman\b|\bsembuh\b/gi, 'healthy happy'],
    [/\bsayang\b|\bpeluk\b|\bcinta\b|\bmanja\b/gi, 'hug love'],
    [/\belus\b|\bbelai\b/gi, 'petting'],
    [/\bbahagia\b|\bsenang\b|\bceria\b/gi, 'happy'],
    [/\bsedih\b|\bmenangis\b/gi, 'sad'],
    [/\bmarah\b/gi, 'angry'],
    [/\bkaget\b|\bterkejut\b/gi, 'surprised'],
    [/\btelinga\b/gi, 'ears'],
    [/\bmata\b/gi, 'eyes'],
    [/\bbulu\b/gi, 'fur'],
    [/\bhati\b|\bjantung\b/gi, 'heart'],
    [/\bwaktu\b|\bjam\b|\bdetik\b|\bmenit\b|\bdurasi\b/gi, 'clock time'],
    [/\bcepat\b/gi, 'fast'],
    [/\blambat\b/gi, 'slow'],
    [/\bgrafik\b|\bstatistik\b|\bdata\b|\banalitik\b|\bctr\b|\bretensi\b/gi, 'analytics chart'],
    [/\buang\b|\binvestasi\b|\bfinansial\b|\btabung\b|\bgaji\b|\brupiah\b|\bcuan\b/gi, 'finance money'],
    [/\bkamera\b|\bstudio\b|\bsyuting\b/gi, 'camera studio'],
    [/\bmikrofon\b|\baudio\b|\bpodcast\b/gi, 'microphone recording'],
    [/\blaptop\b|\bkomputer\b|\bedit\b|\bkerja\b/gi, 'laptop desk'],
    [/\bponsel\b|\bhp\b|\bsmartphone\b|\bscroll\b/gi, 'smartphone screen'],
    [/\bmasak\b|\bdapur\b|\bresep\b|\bwajan\b/gi, 'cooking kitchen'],
    [/\bkopi\b/gi, 'coffee'],
    [/\bteh\b/gi, 'tea'],
    [/\bkeluarga\b|\bpemilik\b|\borang\b|\bpenonton\b|\bkreator\b/gi, 'person'],
    [/\brumah\b|\bkamar\b/gi, 'home indoors'],
    [/\bjendela\b/gi, 'window'],
    [/\btaman\b|\brumput\b/gi, 'park grass'],
    [/\bmalam\b/gi, 'night'],
    [/\bpagi\b/gi, 'morning sunlight'],
    [/\bbahaya\b|\bperingatan\b|\bawas\b|\bdarurat\b/gi, 'warning'],
  ];

  const PEXELS_STOPWORDS = new Set([
    'yang', 'dan', 'atau', 'di', 'ke', 'dari', 'saat', 'ketika', 'dengan', 'untuk',
    'pada', 'ini', 'itu', 'tidak', 'nggak', 'bukan', 'kenapa', 'mengapa', 'cara',
    'bikin', 'adalah', 'akan', 'juga', 'bisa', 'harus', 'jangan', 'sebagai', 'seperti',
    'agar', 'karena', 'oleh', 'nya', 'kita', 'kamu', 'mereka', 'lebih', 'sangat',
    'mendengar', 'melihat', 'suara', 'kesalahan', 'umum', 'fakta', 'mitos', 'video',
    'close', 'up', 'closeup', 'shot', 'clip', 'vertical', 'portrait', 'the', 'and',
    'with', 'from', 'into', 'over', 'near', 'about', 'for', 'your', 'that', 'this',
  ]);

  const QUERY_SYNONYMS: Record<string, string[]> = {
    cat: ['cats', 'kitten', 'kittens', 'feline', 'kitty', 'tabby', 'pet'],
    dog: ['dogs', 'puppy', 'puppies', 'canine', 'retriever', 'pet'],
    scared: ['afraid', 'fear', 'frightened', 'nervous', 'anxious', 'worried', 'stressed', 'shocked', 'hiding'],
    thunderstorm: ['thunder', 'storm', 'lightning', 'rain', 'stormy', 'clouds'],
    lightning: ['thunderstorm', 'thunder', 'storm', 'flash'],
    rain: ['rainy', 'raindrops', 'storm', 'window', 'wet'],
    hiding: ['hide', 'hidden', 'blanket', 'under', 'peeking', 'curious'],
    sleeping: ['sleep', 'nap', 'resting', 'cozy', 'bed'],
    veterinarian: ['vet', 'veterinary', 'clinic', 'doctor', 'examining', 'checkup', 'pet'],
    vet: ['veterinarian', 'veterinary', 'clinic', 'doctor', 'pet'],
    medicine: ['pill', 'pills', 'medication', 'bottle', 'pharmacy', 'tablet', 'doctor'],
    microscope: ['bacteria', 'virus', 'lab', 'laboratory', 'science', 'cells', 'research'],
    chocolate: ['cacao', 'candy', 'dessert', 'sweet', 'dark'],
    food: ['eating', 'eat', 'bowl', 'meal', 'feeding', 'kibble', 'snack'],
    water: ['drinking', 'drink', 'drops', 'pouring', 'glass'],
    happy: ['joy', 'joyful', 'smiling', 'smile', 'cute', 'affection', 'love', 'playful'],
    hug: ['hugging', 'cuddle', 'cuddling', 'affection', 'petting', 'love'],
    laptop: ['computer', 'desk', 'workspace', 'typing', 'editing', 'screen'],
    phone: ['smartphone', 'mobile', 'scrolling', 'texting', 'screen'],
    coffee: ['espresso', 'latte', 'cup', 'mug', 'pouring', 'cafe'],
    cooking: ['cook', 'kitchen', 'chef', 'frying', 'pan', 'recipe', 'preparing'],
    money: ['cash', 'finance', 'coins', 'saving', 'budget', 'dollar', 'currency'],
    chart: ['graph', 'analytics', 'data', 'growth', 'statistics', 'report'],
    clock: ['time', 'timer', 'watch', 'stopwatch', 'ticking', 'hourglass'],
  };

  const SPECIES_EXCLUSIONS: Record<string, string[]> = {
    cat: ['dog', 'dogs', 'puppy', 'puppies', 'lion', 'tiger', 'bird', 'fish', 'horse', 'cow', 'sheep'],
    dog: ['cat', 'cats', 'kitten', 'kittens', 'lion', 'tiger', 'bird', 'fish', 'horse', 'cow', 'sheep'],
  };

  const GENERIC_NOISE_WORDS = [
    'wedding', 'bride', 'groom', 'bikini', 'fashion', 'runway', 'concert', 'party', 'club', 'makeup',
  ];

  function translateQueryForPexels(raw: string): string {
    let q = raw.replace(/\s+/g, ' ').trim();
    for (const [pattern, replacement] of ID_TO_EN_LEXICON) {
      q = q.replace(pattern, ` ${replacement} `);
    }
    const tokens = q
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((tok) => tok.length >= 2 && !PEXELS_STOPWORDS.has(tok));
    const deduped: string[] = [];
    for (const tok of tokens) {
      if (!deduped.includes(tok)) deduped.push(tok);
    }
    return deduped.slice(0, 5).join(' ').trim() || raw.slice(0, 60);
  }

  function extractSlugTitle(pexelsUrl: string | undefined): string {
    if (!pexelsUrl) return '';
    const match = /\/video\/([a-z0-9-]+)-\d+\/?/i.exec(pexelsUrl);
    if (!match) return '';
    const words = match[1].replace(/-/g, ' ').trim();
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
  }

  interface NormalizedPexelsClip {
    id: number;
    query: string;
    title: string;
    duration: number;
    width: number;
    height: number;
    thumbnailUrl: string;
    proxyVideoUrl: string;
    author: string;
    pexelsUrl: string;
    matchScore: number;
    matchQuality: 'high' | 'medium' | 'fallback';
    matchedQuery: string;
    matchedTokens: string[];
  }

  function evaluateSlugMatch(
    titleLower: string,
    queryTokens: string[],
    subjectHint: string
  ): { relevanceScore: number; matchedTokens: string[]; subjectMatched: boolean } {
    const titleWords = titleLower.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    const titleWordSet = new Set(titleWords);
    const matchedTokens: string[] = [];
    let relevanceScore = 0;

    const matchesToken = (tok: string): boolean => {
      if (titleWordSet.has(tok)) return true;
      if (tok.length >= 4 && titleWords.some((w) => w.startsWith(tok) || tok.startsWith(w) && w.length >= 4)) {
        return true;
      }
      return false;
    };

    for (const tok of queryTokens) {
      if (matchesToken(tok)) {
        relevanceScore += 32;
        matchedTokens.push(tok);
        continue;
      }
      const syns = QUERY_SYNONYMS[tok];
      if (syns) {
        const hitSyn = syns.find((syn) => matchesToken(syn));
        if (hitSyn) {
          relevanceScore += 20;
          matchedTokens.push(hitSyn);
        }
      }
    }

    // Bonus when multiple requested concepts co-occur in the same clip
    if (queryTokens.length >= 2 && matchedTokens.length >= Math.min(2, queryTokens.length)) {
      relevanceScore += 22;
    }

    // Strong subject enforcement when AI director or query specifies a core subject
    const effectiveSubject =
      subjectHint ||
      (queryTokens.includes('cat') || queryTokens.includes('kitten')
        ? 'cat'
        : queryTokens.includes('dog') || queryTokens.includes('puppy')
        ? 'dog'
        : '');

    let subjectMatched = true;
    if (effectiveSubject) {
      const hasSubject =
        matchesToken(effectiveSubject) ||
        Boolean(QUERY_SYNONYMS[effectiveSubject]?.some((s) => matchesToken(s)));
      if (hasSubject) {
        relevanceScore += 26;
      } else {
        subjectMatched = false;
        relevanceScore -= 38;
      }

      const forbiddenSpecies = SPECIES_EXCLUSIONS[effectiveSubject];
      if (forbiddenSpecies && forbiddenSpecies.some((bad) => titleWordSet.has(bad))) {
        relevanceScore -= 85;
      }
    }

    // Penalize irrelevant generic stock noise unless user asked for it
    for (const noise of GENERIC_NOISE_WORDS) {
      if (titleWordSet.has(noise) && !queryTokens.includes(noise)) {
        relevanceScore -= 45;
      }
    }

    return { relevanceScore, matchedTokens: Array.from(new Set(matchedTokens)), subjectMatched };
  }

  function rankAndDiversifyPexelsClips(
    items: Array<{ video: PexelsVideoItem; sourceQuery: string; isBackup: boolean }>,
    primaryQuery: string,
    subjectHint: string,
    targetDurationSec: number,
    excludeIds: Set<number>,
    perPage: number
  ): NormalizedPexelsClip[] {
    const queryTokens = primaryQuery
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !PEXELS_STOPWORDS.has(t));

    const candidates: NormalizedPexelsClip[] = [];
    const seenIds = new Set<number>();

    for (const entry of items) {
      const v = entry.video;
      if (excludeIds.has(v.id) || seenIds.has(v.id)) continue;
      seenIds.add(v.id);
      const bestFile = pickBestPexelsFile(v.video_files);
      if (!bestFile?.link) continue;

      const duration = Number(v.duration) || 8;
      const width = Number(bestFile.width || v.width) || 720;
      const height = Number(bestFile.height || v.height) || 1280;
      const title = extractSlugTitle(v.url);
      const titleLower = title.toLowerCase();

      const activeQueryTokens = entry.isBackup
        ? entry.sourceQuery
            .toLowerCase()
            .split(/\s+/)
            .filter((t) => t.length >= 2 && !PEXELS_STOPWORDS.has(t))
        : queryTokens;

      const { relevanceScore, matchedTokens } = evaluateSlugMatch(
        titleLower,
        activeQueryTokens.length > 0 ? activeQueryTokens : queryTokens,
        subjectHint
      );

      let score = relevanceScore + (entry.isBackup ? -10 : 8);

      // Portrait 9:16 framing score
      const ratio = width / Math.max(1, height);
      if (height > width) {
        score += 22 - Math.min(18, Math.abs(ratio - 0.5625) * 40);
      } else {
        score -= 35;
      }

      // Duration fitness relative to the act's exact duration
      const idealMin = Math.max(3, targetDurationSec - 1);
      const idealMax = Math.max(10, targetDurationSec * 2.5);
      if (duration >= idealMin && duration <= idealMax) {
        score += 18;
      } else if (duration >= 3 && duration <= 35) {
        score += 6;
      } else {
        score -= 16;
      }

      // Crisp resolution around 720x1280
      if (width >= 540 && width <= 1080) score += 10;

      const matchQuality: 'high' | 'medium' | 'fallback' =
        !entry.isBackup && matchedTokens.length >= Math.min(2, queryTokens.length) && relevanceScore >= 50
          ? 'high'
          : matchedTokens.length >= 1 && relevanceScore >= 20
          ? 'medium'
          : 'fallback';

      candidates.push({
        id: v.id,
        query: primaryQuery,
        title: title || `Pexels Clip #${v.id}`,
        duration,
        width,
        height,
        thumbnailUrl: typeof v.image === 'string' && v.image.startsWith('https://') ? v.image : '',
        proxyVideoUrl: `/api/pexels/video?url=${encodeURIComponent(bestFile.link)}`,
        author:
          typeof v.user?.name === 'string' && v.user.name.trim()
            ? v.user.name.trim()
            : 'Pexels Creator',
        pexelsUrl:
          typeof v.url === 'string' && v.url.startsWith('https://www.pexels.com/')
            ? v.url
            : 'https://www.pexels.com/videos/',
        matchScore: Math.round(score),
        matchQuality,
        matchedQuery: entry.sourceQuery,
        matchedTokens,
      });
    }

    // Greedy pick favoring true semantic relevance + diverse creators + unique titles
    const picked: NormalizedPexelsClip[] = [];
    const authorCounts = new Map<string, number>();
    const remaining = [...candidates];

    while (picked.length < perPage && remaining.length > 0) {
      let bestIdx = 0;
      let bestAdjusted = -Infinity;
      for (let i = 0; i < remaining.length; i += 1) {
        const c = remaining[i];
        const count = authorCounts.get(c.author.toLowerCase()) ?? 0;
        const adjusted = c.matchScore - count * 28;
        if (adjusted > bestAdjusted) {
          bestAdjusted = adjusted;
          bestIdx = i;
        }
      }
      const chosen = remaining.splice(bestIdx, 1)[0];
      authorCounts.set(chosen.author.toLowerCase(), (authorCounts.get(chosen.author.toLowerCase()) ?? 0) + 1);
      picked.push(chosen);
    }

    return picked;
  }

  app.get('/api/pexels/search', async (req, res) => {
    const apiKey = getPexelsApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'PEXELS_API_KEY belum dikonfigurasi di Settings > Secrets. Tambahkan API key gratis dari pexels.com/api untuk mengambil video otomatis.',
      });
      return;
    }

    const rawQuery = typeof req.query.query === 'string' ? req.query.query : '';
    const cleanedRaw = rawQuery.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (cleanedRaw.length < 2) {
      res.status(400).json({ error: 'Kata kunci pencarian Pexels minimal 2 karakter.' });
      return;
    }

    const rawBackup = typeof req.query.backup_query === 'string' ? req.query.backup_query : '';
    const cleanedBackup = rawBackup.replace(/\s+/g, ' ').trim().slice(0, 120);
    const subjectHint =
      typeof req.query.subject === 'string'
        ? req.query.subject.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24)
        : '';

    const normalizedQuery = translateQueryForPexels(cleanedRaw);
    const normalizedBackup = cleanedBackup ? translateQueryForPexels(cleanedBackup) : '';

    const requestedDuration = Number(req.query.target_duration);
    const targetDurationSec =
      Number.isFinite(requestedDuration) && requestedDuration > 0
        ? Math.min(60, Math.max(2, requestedDuration))
        : 6;

    const requestedPerPage = Number(req.query.per_page);
    const perPage = Number.isFinite(requestedPerPage)
      ? Math.min(8, Math.max(1, Math.floor(requestedPerPage)))
      : 4;

    const requestedPage = Number(req.query.page);
    const page = Number.isFinite(requestedPage)
      ? Math.min(10, Math.max(1, Math.floor(requestedPage)))
      : 1;

    const rawExclude = typeof req.query.exclude_ids === 'string' ? req.query.exclude_ids : '';
    const excludeIds = new Set<number>(
      rawExclude
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
    );

    const runUpstream = async (
      searchQuery: string
    ): Promise<{ videos: PexelsVideoItem[]; total: number; status?: number }> => {
      const apiUrl = new URL('https://api.pexels.com/videos/search');
      apiUrl.searchParams.set('query', searchQuery);
      apiUrl.searchParams.set('orientation', 'portrait');
      apiUrl.searchParams.set('size', 'medium');
      apiUrl.searchParams.set('page', String(page));
      apiUrl.searchParams.set('per_page', '24');

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const upstream = await fetch(apiUrl.toString(), {
          headers: { Authorization: apiKey },
          signal: controller.signal,
        });
        if (!upstream.ok) {
          return { videos: [], total: 0, status: upstream.status };
        }
        const data = (await upstream.json()) as {
          videos?: PexelsVideoItem[];
          total_results?: number;
        };
        return { videos: data.videos || [], total: Number(data.total_results) || 0 };
      } finally {
        clearTimeout(timeout);
      }
    };

    try {
      let usedQuery = normalizedQuery;
      const result = await runUpstream(normalizedQuery);
      if (result.status) {
        if (result.status === 401 || result.status === 403) {
          res.status(401).json({ error: 'PEXELS_API_KEY tidak valid atau ditolak oleh Pexels.' });
          return;
        }
        if (result.status === 429) {
          res.status(429).json({ error: 'Batas kuota Pexels API tercapai. Coba lagi sebentar.' });
          return;
        }
        res.status(502).json({ error: `Pexels API mengembalikan status ${result.status}.` });
        return;
      }

      const pool: Array<{ video: PexelsVideoItem; sourceQuery: string; isBackup: boolean }> =
        result.videos.map((video) => ({
          video,
          sourceQuery: normalizedQuery,
          isBackup: false,
        }));

      let totalAvailable = result.total;
      let ranked = rankAndDiversifyPexelsClips(
        pool,
        normalizedQuery,
        subjectHint,
        targetDurationSec,
        excludeIds,
        perPage
      );

      const strongHits = ranked.filter((c) => c.matchQuality !== 'fallback').length;

      // Try AI-provided backup query (or a clean simplified fallback) when primary hits are sparse/weak
      if (strongHits < Math.min(2, perPage)) {
        const queryWords = normalizedQuery.split(/\s+/).filter(Boolean);
        const autoFallback =
          queryWords.length > 1
            ? [subjectHint, queryWords.find((w) => w !== subjectHint)].filter(Boolean).join(' ')
            : '';
        const backupCandidate =
          normalizedBackup && normalizedBackup !== normalizedQuery
            ? normalizedBackup
            : autoFallback && autoFallback !== normalizedQuery
            ? autoFallback
            : '';

        if (backupCandidate) {
          const retry = await runUpstream(backupCandidate);
          if (!retry.status && retry.videos.length > 0) {
            for (const v of retry.videos) {
              pool.push({ video: v, sourceQuery: backupCandidate, isBackup: true });
            }
            totalAvailable = Math.max(totalAvailable, retry.total);
            ranked = rankAndDiversifyPexelsClips(
              pool,
              normalizedQuery,
              subjectHint,
              targetDurationSec,
              excludeIds,
              perPage
            );
            if (ranked[0]?.matchedQuery) {
              usedQuery = ranked[0].matchedQuery;
            }
          }
        }
      }

      res.json({
        query: cleanedRaw,
        normalizedQuery: usedQuery,
        page,
        hasMore: totalAvailable > page * 24,
        clips: ranked,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        res.status(504).json({ error: 'Pencarian Pexels melewati batas waktu. Coba lagi.' });
        return;
      }
      res.status(502).json({ error: 'Gagal menghubungi Pexels API.' });
    }
  });

  app.get('/api/pexels/video', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    let targetUrl = isAllowedPexelsVideoUrl(rawUrl);
    if (!targetUrl) {
      res.status(400).json({ error: 'URL video Pexels tidak valid atau tidak diizinkan.' });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    req.on('close', () => controller.abort());

    try {
      const headers: Record<string, string> = {};
      const rangeHeader = req.headers.range;
      if (typeof rangeHeader === 'string' && /^bytes=\d*-\d*$/.test(rangeHeader)) {
        headers.Range = rangeHeader;
      }

      // Follow up to 2 redirects safely while verifying each target stays on the Pexels allowlist
      let upstream: Response | null = null;
      for (let hop = 0; hop < 3; hop += 1) {
        const current = await fetch(targetUrl.toString(), {
          headers,
          redirect: 'manual',
          signal: controller.signal,
        });
        if (current.status >= 300 && current.status < 400) {
          const location = current.headers.get('location');
          if (!location) {
            res.status(502).json({ error: 'Redirect video Pexels tidak valid.' });
            return;
          }
          const resolved = isAllowedPexelsVideoUrl(new URL(location, targetUrl).toString());
          if (!resolved) {
            res.status(403).json({ error: 'Host redirect video tidak diizinkan.' });
            return;
          }
          targetUrl = resolved;
          continue;
        }
        upstream = current;
        break;
      }

      if (!upstream || !upstream.ok || !upstream.body) {
        res.status(upstream?.status && upstream.status >= 400 ? upstream.status : 502).json({
          error: 'Gagal memuat berkas video dari Pexels.',
        });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'video/mp4';
      if (!contentType.toLowerCase().startsWith('video/')) {
        res.status(502).json({ error: 'Tipe konten dari sumber bukan video.' });
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      const { Readable } = await import('stream');
      const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end();
        } else {
          res.end();
        }
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Gagal mengalirkan video dari Pexels.' });
      }
    } finally {
      clearTimeout(timeout);
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Frameward server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
