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
