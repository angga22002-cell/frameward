import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clapperboard,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Users,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ChannelEvaluation,
  ChannelSummary,
  CreatorChannel,
} from '../types/studio';
import { analyzeChannelDeep } from '../lib/deepAnalysis';
import {
  exportScriptTxt,
  exportStoryboardMarkdown,
  generateIdeasFromAnalysis,
  QA_CHECKLIST_ITEMS,
  recalcActStarts,
  sanitizeVethinkAnimScene,
  suggestVethinkAnimationPrompt,
  syncActsToVoDuration,
  UPGRADE_BACKLOG_ITEMS,
  type ActVisualMode,
  type ClaimConfidence,
  type ContentIdea,
  type PexelsClip,
  type SceneTheme,
  type StoryboardAct,
  type TransferredVoAudio,
  type VethinkAnimQuality,
  type VethinkAnimScene,
  type VisualDirectorPlan,
} from '../lib/contentLab';
import { buildStandaloneReelHtml } from '../lib/reelHtmlExport';
import {
  ACT_VISUAL_MODE_OPTIONS,
  DEFAULT_VETHINK_LOGO_URL,
  DEFAULT_VETHINK_NAME,
  renderReelVideoWithVo,
  resolveSceneTheme,
  SCENE_THEME_OPTIONS,
  suggestPexelsQuery,
} from '../lib/reelVideoExport';
import { drawVethinkAnimScene } from '../lib/vethinkAnimRenderer';
import { ReelPreviewPlayer } from './ReelPreviewPlayer';

interface ContentLabViewProps {
  channel: CreatorChannel;
  summary: ChannelSummary;
  evaluation: ChannelEvaluation;
  incomingIdea?: ContentIdea | null;
  incomingVoAudio?: TransferredVoAudio | null;
  onClearIncomingIdea?: () => void;
  onClearIncomingVoAudio?: () => void;
  onSendToRedaksi?: (topic: string) => void;
}

interface PersistedLabState {
  ideas: ContentIdea[];
  activeIdeaId: string;
  watermarkHandle: string;
  checkedQaIds: string[];
}

type LabTab = 'ideas' | 'studio' | 'qa';

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function VethinkSceneThumb({ scene }: { scene: VethinkAnimScene }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(canvas.width / 360, 0, 0, canvas.height / 640, 0, 0);
    drawVethinkAnimScene(ctx, scene, {
      time: 1.5,
      duration: 8,
      showAtmosphere: true,
      staticThumbnail: true,
    });
    ctx.restore();
  }, [scene]);

  return (
    <canvas
      ref={ref}
      width={72}
      height={128}
      className="h-12 w-7 rounded object-cover shrink-0 border border-[#D0D5DD]"
      aria-label={`Pratinjau ${scene.title}`}
    />
  );
}

function loadLabState(
  storageKey: string,
  generatedIdeas: ContentIdea[],
  defaultHandle: string
): PersistedLabState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedLabState>;
      if (Array.isArray(parsed.ideas) && parsed.ideas.length > 0) {
        const activeId =
          parsed.activeIdeaId && parsed.ideas.some((i) => i.id === parsed.activeIdeaId)
            ? parsed.activeIdeaId
            : parsed.ideas[0].id;
        const rawHandle =
          typeof parsed.watermarkHandle === 'string' ? parsed.watermarkHandle.trim() : '';
        const migratedHandle =
          !rawHandle || /^@?(chartdata|vethink\.id)$/i.test(rawHandle)
            ? defaultHandle
            : rawHandle;
        return {
          ideas: parsed.ideas,
          activeIdeaId: activeId,
          watermarkHandle: migratedHandle,
          checkedQaIds: Array.isArray(parsed.checkedQaIds) ? parsed.checkedQaIds : [],
        };
      }
    }
  } catch {
    // Fallback to freshly generated ideas when storage is empty or malformed
  }

  return {
    ideas: generatedIdeas,
    activeIdeaId: generatedIdeas[0]?.id ?? '',
    watermarkHandle: defaultHandle,
    checkedQaIds: [],
  };
}

export function ContentLabView({
  channel,
  summary,
  evaluation,
  incomingIdea,
  incomingVoAudio,
  onClearIncomingIdea,
  onClearIncomingVoAudio,
  onSendToRedaksi,
}: ContentLabViewProps) {
  const storageKey = `frameward_content_lab_v1_${channel.id}`;
  const defaultHandle = DEFAULT_VETHINK_NAME;

  const deepReport = useMemo(
    () => analyzeChannelDeep(channel, evaluation, summary),
    [channel, evaluation, summary]
  );

  const generatedIdeas = useMemo(
    () => generateIdeasFromAnalysis(channel, deepReport),
    [channel, deepReport]
  );

  const [labState, setLabState] = useState<PersistedLabState>(() =>
    loadLabState(storageKey, generatedIdeas, defaultHandle)
  );
  const [activeTab, setActiveTab] = useState<LabTab>('ideas');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customHook, setCustomHook] = useState('');
  const [customFormat, setCustomFormat] = useState<ContentIdea['targetFormat']>(
    'Reel / Short 9:16 (60–70s)'
  );
  const [customRationale, setCustomRationale] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string | null>(null);
  const [audioDurationSec, setAudioDurationSec] = useState<number | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(DEFAULT_VETHINK_LOGO_URL);
  const [logoName, setLogoName] = useState<string | null>('Vethink.id (default)');
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [renderProgress, setRenderProgress] = useState<{ pct: number; cur: number; total: number } | null>(null);
  const renderAbortRef = useRef<AbortController | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);

  // Pexels hybrid stock video state
  const [pexelsConfigured, setPexelsConfigured] = useState<boolean | null>(null);
  const [pexelsAutoLoading, setPexelsAutoLoading] = useState(false);
  const [pexelsSearchingAct, setPexelsSearchingAct] = useState<string | null>(null);
  const [pexelsCandidates, setPexelsCandidates] = useState<Record<string, PexelsClip[]>>({});
  const [pexelsPageByAct, setPexelsPageByAct] = useState<Record<string, number>>({});
  const [pexelsHasMoreByAct, setPexelsHasMoreByAct] = useState<Record<string, boolean>>({});
  const [pexelsNormalizedByAct, setPexelsNormalizedByAct] = useState<Record<string, string>>({});
  const [pexelsError, setPexelsError] = useState<string | null>(null);

  // Studio Animasi Vethink state
  const [vethinkStudioUrl, setVethinkStudioUrl] = useState('https://studio-animasi-vethink.ai.studio');
  const [vethinkQuality, setVethinkQuality] = useState<VethinkAnimQuality>('default');
  const [vethinkGeneratingAct, setVethinkGeneratingAct] = useState<string | null>(null);
  const [vethinkAutoProgress, setVethinkAutoProgress] = useState<{ done: number; total: number } | null>(null);
  const [vethinkError, setVethinkError] = useState<string | null>(null);

  // Sutradara Visual AI state
  const [visualDirectorBusy, setVisualDirectorBusy] = useState(false);
  const [visualDirectorStep, setVisualDirectorStep] = useState<string | null>(null);
  const [visualDirectorError, setVisualDirectorError] = useState<string | null>(null);
  const [visualPlanSummary, setVisualPlanSummary] = useState<string | null>(null);
  const [visualDirectorIncludeVethink, setVisualDirectorIncludeVethink] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/pexels/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (active) setPexelsConfigured(Boolean(data?.configured));
      })
      .catch(() => {
        if (active) setPexelsConfigured(false);
      });
    fetch('/api/studio/animation/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { studioUrl?: string } | null) => {
        if (active && data?.studioUrl) setVethinkStudioUrl(data.studioUrl);
      })
      .catch(() => {
        // Keep default Studio Animasi Vethink URL
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(labState));
    } catch {
      // Ignore quota errors in restricted browsers
    }
  }, [storageKey, labState]);

  useEffect(() => {
    return () => {
      if (audioObjectUrlRef.current) {
        URL.revokeObjectURL(audioObjectUrlRef.current);
      }
      renderAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    setVisualPlanSummary(null);
    setVisualDirectorError(null);
  }, [labState.activeIdeaId]);

  useEffect(() => {
    if (!incomingIdea) return;
    setLabState((prev) => {
      const exists = prev.ideas.some((i) => i.id === incomingIdea.id);
      return {
        ...prev,
        ideas: exists
          ? prev.ideas.map((i) => (i.id === incomingIdea.id ? incomingIdea : i))
          : [incomingIdea, ...prev.ideas],
        activeIdeaId: incomingIdea.id,
      };
    });
    setActiveTab('studio');
    setNotice(`Naskah "${incomingIdea.title}" dari Tim Redaksi siap dipreview 360×640.`);
    onClearIncomingIdea?.();
  }, [incomingIdea, onClearIncomingIdea]);

  useEffect(() => {
    if (!incomingVoAudio) return;
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    setAudioUrl(incomingVoAudio.dataUrl || incomingVoAudio.url);
    setAudioDataUrl(incomingVoAudio.dataUrl || null);
    setAudioName(`${incomingVoAudio.name} · ${incomingVoAudio.voiceName}`);
    setAudioDurationSec(incomingVoAudio.durationSec);
    setNotice(
      incomingVoAudio.durationSec
        ? `VO "${incomingVoAudio.voiceName}" (${incomingVoAudio.durationSec.toFixed(1)}s) ditransfer & animasi disinkronkan.`
        : `VO "${incomingVoAudio.voiceName}" ditransfer ke Content & Reels Lab.`
    );
    onClearIncomingVoAudio?.();
  }, [incomingVoAudio, onClearIncomingVoAudio]);

  const activeIdea =
    labState.ideas.find((i) => i.id === labState.activeIdeaId) ?? labState.ideas[0];

  const totalSec = activeIdea
    ? Number(activeIdea.acts.reduce((s, a) => s + a.durationSec, 0).toFixed(1))
    : 0;

  const updateActiveIdea = (updater: (idea: ContentIdea) => ContentIdea) => {
    if (!activeIdea) return;
    setLabState((prev) => ({
      ...prev,
      ideas: prev.ideas.map((item) =>
        item.id === activeIdea.id ? updater(item) : item
      ),
    }));
  };

  const handleOpenStoryboard = (ideaId: string) => {
    setLabState((prev) => ({ ...prev, activeIdeaId: ideaId }));
    setActiveTab('studio');
  };

  const handleRefreshIdeas = () => {
    setLabState((prev) => {
      const existingIds = new Set(prev.ideas.map((i) => i.id));
      const newOnes = generatedIdeas.filter((g) => !existingIds.has(g.id));
      const nextIdeas =
        newOnes.length > 0 ? [...newOnes, ...prev.ideas] : generatedIdeas;
      return {
        ...prev,
        ideas: nextIdeas,
        activeIdeaId: nextIdeas[0]?.id ?? prev.activeIdeaId,
      };
    });
    setNotice('Ideas refreshed from current YouTube channel diagnostics.');
  };

  const handleCreateCustomIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (customTitle.trim().length < 4) {
      setFormError('Enter an idea title with at least 4 characters.');
      return;
    }
    if (customHook.trim().length < 6) {
      setFormError('Enter an opening hook line with at least 6 characters.');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const id = `idea-custom-${Date.now()}`;
    const acts: StoryboardAct[] = recalcActStarts([
      {
        key: 'hook',
        label: '1. Hook',
        startSec: 0,
        durationSec: 8,
        visualPrompt: `Close-up dinamis membuka topik "${customTitle.trim().slice(0, 48)}" dengan zoom halus.`,
        voiceOverLine: customHook.trim(),
        chipText: 'WAJIB TAHU',
        claimConfidence: 'Medium',
        claimNote: 'Gagasan baru — pastikan klaim angka diverifikasi sebelum produksi.',
      },
      {
        key: 'analogy',
        label: '2. Analogi',
        startSec: 8,
        durationSec: 10,
        visualPrompt: 'Perbandingan kiri-kanan (sebelum vs sesudah) agar konsep mudah ditangkap.',
        voiceOverLine: 'Bayangkan masalah ini seperti rutinitas harian yang ternyata punya celah sederhana.',
        chipText: 'ANALOGI SEDERHANA',
        claimConfidence: 'High',
      },
      {
        key: 'mechanism',
        label: '3. Mekanisme Inti',
        startSec: 18,
        durationSec: 18,
        visualPrompt: 'Tiga langkah utama muncul berurutan dengan ikon centang animasi.',
        voiceOverLine: 'Tiga langkah intinya: buka dengan kontras, jaga tempo visual, dan tunjukkan bukti konkret.',
        chipText: '3 LANGKAH INTI',
        claimConfidence: 'High',
      },
      {
        key: 'climax',
        label: '4. Klimaks',
        startSec: 36,
        durationSec: 12,
        visualPrompt: 'Grafik bar count-up menunjukkan perbedaan sebelum dan sesudah penerapan strategi.',
        voiceOverLine: 'Di titik ini perubahan performa terlihat jelas dibanding pola konten lama.',
        chipText: 'HASIL UTAMA',
        claimConfidence: 'Low',
        claimNote: 'Isi angka aktual dari YouTube Studio CSV atau hasil eksperimen channel.',
      },
      {
        key: 'twist',
        label: '5. Twist',
        startSec: 48,
        durationSec: 10,
        visualPrompt: 'Ikon peringatan di atas area subtitle (y < 470) menyoroti kesalahan yang sering terjadi.',
        voiceOverLine: 'Banyak kreator gagal bukan karena idenya buruk, tapi karena pembuka terlalu lambat.',
        chipText: 'HINDARI INI',
        claimConfidence: 'Medium',
      },
      {
        key: 'payoff',
        label: '6. Payoff + End Card',
        startSec: 58,
        durationSec: 10,
        visualPrompt: `Ringkasan 1 kalimat lalu end card berlogo ${labState.watermarkHandle}.`,
        voiceOverLine: 'Follow dan serap semua ilmunya!',
        chipText: labState.watermarkHandle,
        claimConfidence: 'High',
      },
    ]);

    const newIdea: ContentIdea = {
      id,
      sourceVideoTitle: 'Custom Concept',
      strategyType: 'Monetization Lead',
      title: customTitle.trim(),
      hookLine: customHook.trim(),
      targetFormat: customFormat,
      rationale:
        customRationale.trim() || 'Added manually inside Content & Reels Lab.',
      expectedLift: 'Track against channel median CTR & retention',
      upgrades: [UPGRADE_BACKLOG_ITEMS[0], UPGRADE_BACKLOG_ITEMS[5]],
      acts,
      createdAt: today,
    };

    setLabState((prev) => ({
      ...prev,
      ideas: [newIdea, ...prev.ideas],
      activeIdeaId: id,
    }));
    setCustomTitle('');
    setCustomHook('');
    setCustomRationale('');
    setFormError(null);
    setShowCustomForm(false);
    setActiveTab('studio');
    setNotice(`Created custom idea "${newIdea.title}".`);
  };

  const handleDeleteIdea = (ideaId: string) => {
    setLabState((prev) => {
      if (prev.ideas.length <= 1) return prev;
      const next = prev.ideas.filter((i) => i.id !== ideaId);
      return {
        ...prev,
        ideas: next,
        activeIdeaId: prev.activeIdeaId === ideaId ? next[0].id : prev.activeIdeaId,
      };
    });
    setNotice('Removed content idea.');
  };

  const handleActChange = (
    idx: number,
    patch: Partial<StoryboardAct>,
    recalcTimes = false
  ) => {
    updateActiveIdea((idea) => {
      const updated = idea.acts.map((act, i) => (i === idx ? { ...act, ...patch } : act));
      return { ...idea, acts: recalcTimes ? recalcActStarts(updated) : updated };
    });
  };

  const handleToggleUpgrade = (label: string) => {
    updateActiveIdea((idea) => {
      const exists = idea.upgrades.includes(label);
      return {
        ...idea,
        upgrades: exists
          ? idea.upgrades.filter((u) => u !== label)
          : [...idea.upgrades, label],
      };
    });
  };

  const handleToggleQa = (qaId: string) => {
    setLabState((prev) => {
      const exists = prev.checkedQaIds.includes(qaId);
      return {
        ...prev,
        checkedQaIds: exists
          ? prev.checkedQaIds.filter((id) => id !== qaId)
          : [...prev.checkedQaIds, qaId],
      };
    });
  };

  const handleSyncToVoAndScript = (targetSec?: number | null) => {
    const duration = targetSec ?? audioDurationSec;
    if (!activeIdea || !duration || duration <= 0) return;
    updateActiveIdea((idea) => ({
      ...idea,
      acts: syncActsToVoDuration(idea.acts, duration),
    }));
    setNotice(`Timing 6 babak disesuaikan ke durasi VO ${duration.toFixed(1)}s berdasarkan panjang naskah.`);
  };

  const fetchPexelsClips = async (
    query: string,
    options?: {
      perPage?: number;
      page?: number;
      excludeIds?: number[];
      backupQuery?: string;
      subject?: string;
      targetDuration?: number;
    }
  ): Promise<{ clips: PexelsClip[]; normalizedQuery: string; page: number; hasMore: boolean }> => {
    const params = new URLSearchParams({
      query,
      per_page: String(options?.perPage ?? 4),
      page: String(options?.page ?? 1),
    });
    if (options?.excludeIds && options.excludeIds.length > 0) {
      params.set('exclude_ids', options.excludeIds.join(','));
    }
    if (options?.backupQuery && options.backupQuery.trim()) {
      params.set('backup_query', options.backupQuery.trim());
    }
    if (options?.subject && options.subject.trim()) {
      params.set('subject', options.subject.trim());
    }
    if (options?.targetDuration && Number.isFinite(options.targetDuration) && options.targetDuration > 0) {
      params.set('target_duration', String(Math.round(options.targetDuration)));
    }
    const res = await fetch(`/api/pexels/search?${params.toString()}`);
    const data = (await res.json().catch(() => null)) as {
      clips?: PexelsClip[];
      normalizedQuery?: string;
      page?: number;
      hasMore?: boolean;
      error?: string;
    } | null;
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal mencari video di Pexels.');
    }
    return {
      clips: Array.isArray(data?.clips) ? data.clips : [],
      normalizedQuery: data?.normalizedQuery || query,
      page: Number(data?.page) || 1,
      hasMore: Boolean(data?.hasMore),
    };
  };

  const handleSearchPexelsForAct = async (idx: number, nextPage = 1) => {
    if (!activeIdea) return;
    const act = activeIdea.acts[idx];
    if (!act) return;
    const theme = resolveSceneTheme(act, idx, activeIdea.acts.length, activeIdea.title);
    const query = suggestPexelsQuery(activeIdea.title, act, theme);
    const otherUsedIds = activeIdea.acts
      .filter((a, i) => i !== idx && a.pexelsClip?.id)
      .map((a) => a.pexelsClip!.id);

    setPexelsError(null);
    setPexelsSearchingAct(act.key);
    try {
      const result = await fetchPexelsClips(query, {
        perPage: 4,
        page: nextPage,
        excludeIds: nextPage === 1 ? otherUsedIds : [],
        backupQuery: act.pexelsBackupQuery,
        subject: act.pexelsSubject,
        targetDuration: act.durationSec,
      });
      setPexelsCandidates((prev) => ({ ...prev, [act.key]: result.clips }));
      setPexelsPageByAct((prev) => ({ ...prev, [act.key]: result.page }));
      setPexelsHasMoreByAct((prev) => ({ ...prev, [act.key]: result.hasMore }));
      setPexelsNormalizedByAct((prev) => ({ ...prev, [act.key]: result.normalizedQuery }));

      const onlyFallback =
        result.clips.length > 0 && result.clips.every((c) => c.matchQuality === 'fallback');

      if (result.clips.length === 0) {
        setNotice(
          `Tidak ada klip Pexels vertikal untuk "${query}". Coba kata kunci lebih sederhana atau gunakan animasi.`
        );
      } else if (onlyFallback) {
        setNotice(
          `Hanya ditemukan klip umum untuk "${query}". Coba perbaiki kata kunci Pexels/Cadangan agar lebih sesuai naskah.`
        );
      } else if (result.normalizedQuery.toLowerCase() !== query.trim().toLowerCase()) {
        setNotice(
          `Ditemukan ${result.clips.length} klip relevan (diterjemahkan: "${query}" → "${result.normalizedQuery}").`
        );
      } else {
        setNotice(`Ditemukan ${result.clips.length} klip relevan untuk "${query}".`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mencari video Pexels.';
      setPexelsError(msg);
      setNotice(msg);
    } finally {
      setPexelsSearchingAct(null);
    }
  };

  const handleAutoFillPexelsAll = async (
    overrideActs?: StoryboardAct[],
    options?: { respectAnimationOnly?: boolean; clearUnmatched?: boolean; silentNotice?: boolean }
  ): Promise<{ attached: number; skippedAnimation: number; fallbackToAnimation: number }> => {
    const empty = { attached: 0, skippedAnimation: 0, fallbackToAnimation: 0 };
    if (!activeIdea || (pexelsAutoLoading && !overrideActs)) return empty;
    const sourceActs = overrideActs ?? activeIdea.acts;
    const respectAnimationOnly = Boolean(options?.respectAnimationOnly);
    const clearUnmatched = Boolean(options?.clearUnmatched);

    setPexelsError(null);
    setPexelsAutoLoading(true);
    if (!options?.silentNotice) {
      setNotice('Mengambil video Pexels unik & relevan untuk setiap babak...');
    }

    try {
      let attached = 0;
      let skippedAnimation = 0;
      let fallbackToAnimation = 0;
      const usedIds: number[] = [];
      const nextCandidatesMap: Record<string, PexelsClip[]> = {};
      const nextHasMoreMap: Record<string, boolean> = {};
      const nextNormMap: Record<string, string> = {};
      const updates: Array<{
        idx: number;
        query: string;
        clip: PexelsClip | null;
        forceAnimation?: boolean;
      }> = [];

      for (let i = 0; i < sourceActs.length; i += 1) {
        const act = sourceActs[i];
        const theme = resolveSceneTheme(act, i, sourceActs.length, activeIdea.title);
        if (theme === 'endcard') continue;
        if (respectAnimationOnly && act.visualMode === 'animation') {
          skippedAnimation += 1;
          continue;
        }
        const query = suggestPexelsQuery(activeIdea.title, act, theme);
        const result = await fetchPexelsClips(query, {
          perPage: 4,
          page: 1,
          excludeIds: usedIds,
          backupQuery: act.pexelsBackupQuery,
          subject: act.pexelsSubject,
          targetDuration: act.durationSec,
        });
        nextCandidatesMap[act.key] = result.clips;
        nextHasMoreMap[act.key] = result.hasMore;
        nextNormMap[act.key] = result.normalizedQuery;

        const bestClip =
          result.clips.find((c) => c.matchQuality !== 'fallback') ?? null;

        if (bestClip) {
          usedIds.push(bestClip.id);
          updates.push({
            idx: i,
            query: act.pexelsQuery?.trim() || result.normalizedQuery,
            clip: bestClip,
          });
          attached += 1;
        } else {
          fallbackToAnimation += 1;
          if (clearUnmatched || respectAnimationOnly) {
            updates.push({
              idx: i,
              query: act.pexelsQuery?.trim() || result.normalizedQuery,
              clip: null,
              forceAnimation: true,
            });
          }
        }
      }

      setPexelsCandidates((prev) => ({ ...prev, ...nextCandidatesMap }));
      setPexelsHasMoreByAct((prev) => ({ ...prev, ...nextHasMoreMap }));
      setPexelsNormalizedByAct((prev) => ({ ...prev, ...nextNormMap }));

      if (updates.length > 0) {
        updateActiveIdea((idea) => ({
          ...idea,
          acts: idea.acts.map((act, idx) => {
            const match = updates.find((u) => u.idx === idx);
            if (!match) return act;
            if (!match.clip) {
              return {
                ...act,
                pexelsQuery: match.query,
                pexelsClip: null,
                visualMode: match.forceAnimation ? 'animation' : act.visualMode,
              };
            }
            return {
              ...act,
              pexelsQuery: match.query,
              pexelsClip: match.clip,
              visualMode: act.visualMode === 'pexels' ? 'pexels' : 'hybrid',
            };
          }),
        }));
      }

      if (!options?.silentNotice) {
        if (attached > 0) {
          const extra =
            fallbackToAnimation > 0
              ? ` · ${fallbackToAnimation} babak tanpa klip kuat dialihkan ke animasi`
              : '';
          setNotice(`${attached} video Pexels relevan berhasil dipasang${extra}.`);
        } else {
          setNotice(
            'Belum ditemukan klip Pexels yang cukup cocok dengan naskah. Babak dijaga tetap memakai animasi.'
          );
        }
      }
      return { attached, skippedAnimation, fallbackToAnimation };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengambil video Pexels.';
      setPexelsError(msg);
      if (!options?.silentNotice) setNotice(msg);
      return empty;
    } finally {
      setPexelsAutoLoading(false);
    }
  };

  const handleRunVisualDirector = async () => {
    if (!activeIdea || visualDirectorBusy || vethinkAutoProgress || vethinkGeneratingAct) return;
    setVisualDirectorError(null);
    setPexelsError(null);
    setVethinkError(null);
    setVisualDirectorBusy(true);
    setVisualDirectorStep('1/3 Menganalisis naskah dengan AI...');
    setNotice('Sutradara Visual AI sedang membaca seluruh 6 babak naskah...');

    try {
      const res = await fetch('/api/studio/plan-visuals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeIdea.title,
          niche: channel.niche,
          acts: activeIdea.acts.map((act) => ({
            key: act.key,
            label: act.label,
            durationSec: act.durationSec,
            voiceOverLine: act.voiceOverLine,
            visualPrompt: act.visualPrompt,
            chipText: act.chipText,
          })),
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | (VisualDirectorPlan & { error?: string })
        | null;
      if (!res.ok || !Array.isArray(data?.acts)) {
        throw new Error(data?.error || 'Gagal menjalankan Sutradara Visual AI.');
      }

      const planSummary = data.summary || 'Rencana visual berhasil diselaraskan dengan naskah.';
      setVisualPlanSummary(planSummary);

      const mergedActs: StoryboardAct[] = activeIdea.acts.map((act, idx) => {
        const isLast = idx === activeIdea.acts.length - 1;
        const planned =
          data.acts.find((p) => p.key === act.key) ?? data.acts[idx];
        if (!planned) return act;
        const queryChanged =
          Boolean(planned.pexelsQuery) &&
          planned.pexelsQuery.trim().toLowerCase() !== (act.pexelsQuery || '').trim().toLowerCase();

        return {
          ...act,
          visualMode: isLast ? 'animation' : planned.visualMode,
          sceneTheme: isLast ? 'endcard' : planned.sceneTheme,
          pexelsQuery: isLast ? '' : planned.pexelsQuery || act.pexelsQuery,
          pexelsBackupQuery: isLast ? '' : planned.pexelsBackupQuery || '',
          pexelsSubject: isLast ? '' : planned.pexelsSubject || '',
          vethinkPrompt: isLast ? '' : planned.vethinkPrompt || act.vethinkPrompt,
          visualRationale: planned.visualRationale || act.visualRationale,
          chipText: planned.chipText?.trim() ? planned.chipText.trim() : act.chipText,
          pexelsClip:
            isLast || planned.visualMode === 'animation' || queryChanged ? null : act.pexelsClip,
        };
      });

      updateActiveIdea((idea) => ({
        ...idea,
        acts: mergedActs,
      }));

      let pexelsStats = { attached: 0, skippedAnimation: 0, fallbackToAnimation: 0 };
      if (pexelsConfigured !== false) {
        setVisualDirectorStep('2/3 Mencari klip Pexels relevan...');
        pexelsStats = await handleAutoFillPexelsAll(mergedActs, {
          respectAnimationOnly: true,
          clearUnmatched: true,
          silentNotice: true,
        });
      }

      let vethinkGenerated = 0;
      if (visualDirectorIncludeVethink) {
        const targets = mergedActs
          .map((act, idx) => ({ act, idx }))
          .filter(
            ({ act, idx }) =>
              idx < mergedActs.length - 1 &&
              act.sceneTheme !== 'endcard' &&
              (act.visualMode === 'animation' || act.visualMode === 'hybrid' || !act.pexelsClip)
          );
        if (targets.length > 0) {
          setVethinkAutoProgress({ done: 0, total: targets.length });
          try {
            for (let i = 0; i < targets.length; i += 1) {
              const { act, idx } = targets[i];
              setVisualDirectorStep(`3/3 Membuat animasi Vethink (${i + 1}/${targets.length})...`);
              setVethinkGeneratingAct(act.key);
              const prompt =
                act.vethinkPrompt?.trim() || suggestVethinkAnimationPrompt(activeIdea.title, act);
              const scene = await requestVethinkAnimation(prompt, false);
              updateActiveIdea((idea) => ({
                ...idea,
                acts: idea.acts.map((cur, curIdx) =>
                  curIdx === idx
                    ? {
                        ...cur,
                        vethinkPrompt: prompt,
                        vethinkScene: scene,
                        visualMode: cur.pexelsClip ? 'hybrid' : 'animation',
                      }
                    : cur
                ),
              }));
              vethinkGenerated += 1;
              setVethinkAutoProgress({ done: i + 1, total: targets.length });
            }
          } catch (vErr) {
            const vMsg =
              vErr instanceof Error ? vErr.message : 'Sebagian animasi Vethink gagal dibuat.';
            setVethinkError(vMsg);
          } finally {
            setVethinkGeneratingAct(null);
            setVethinkAutoProgress(null);
          }
        }
      }

      const parts = [
        `Rencana AI selesai`,
        pexelsStats.attached > 0 ? `${pexelsStats.attached} klip Pexels cocok` : '',
        pexelsStats.fallbackToAnimation > 0
          ? `${pexelsStats.fallbackToAnimation} babak tanpa klip kuat dialihkan ke animasi`
          : '',
        vethinkGenerated > 0 ? `${vethinkGenerated} animasi Vethink siap` : '',
      ].filter(Boolean);
      setNotice(`${parts.join(' · ')}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menjalankan Sutradara Visual AI.';
      setVisualDirectorError(msg);
      setNotice(msg);
    } finally {
      setVisualDirectorBusy(false);
      setVisualDirectorStep(null);
    }
  };

  const handleApplyModeAll = (mode: ActVisualMode) => {
    updateActiveIdea((idea) => ({
      ...idea,
      acts: idea.acts.map((act, idx) => {
        const theme = resolveSceneTheme(act, idx, idea.acts.length, idea.title);
        if (theme === 'endcard') return act;
        return { ...act, visualMode: mode };
      }),
    }));
    const label = ACT_VISUAL_MODE_OPTIONS.find((o) => o.value === mode)?.label ?? mode;
    setNotice(`Mode visual babak 1–5 diubah ke "${label}".`);
  };

  const requestVethinkAnimation = async (
    prompt: string,
    edit: boolean,
    currentScene?: VethinkAnimScene | null
  ): Promise<VethinkAnimScene> => {
    const res = await fetch('/api/studio/animation/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        edit,
        quality: vethinkQuality,
        currentScene: edit ? currentScene : undefined,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      scene?: unknown;
      error?: string;
    } | null;
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal membuat animasi di Studio Animasi Vethink.');
    }
    const clean = sanitizeVethinkAnimScene(data?.scene, prompt);
    if (!clean) {
      throw new Error('Respons animasi dari Studio Animasi Vethink tidak berisi gambar yang valid.');
    }
    return clean;
  };

  const handleGenerateVethinkForAct = async (idx: number, edit = false) => {
    if (!activeIdea || vethinkGeneratingAct || vethinkAutoProgress) return;
    const act = activeIdea.acts[idx];
    if (!act) return;
    const prompt = suggestVethinkAnimationPrompt(activeIdea.title, act).trim();
    if (prompt.length < 2) {
      setVethinkError('Isi prompt animasi minimal 2 karakter.');
      return;
    }
    if (edit && !act.vethinkScene) {
      setVethinkError('Buat animasi dulu sebelum mengubahnya.');
      return;
    }

    setVethinkError(null);
    setVethinkGeneratingAct(act.key);
    setNotice(
      edit
        ? `Mengubah animasi ${act.label} di Studio Animasi Vethink...`
        : `Membuat animasi ${act.label} di Studio Animasi Vethink...`
    );

    try {
      const scene = await requestVethinkAnimation(prompt, edit, act.vethinkScene);
      handleActChange(idx, {
        vethinkPrompt: prompt,
        vethinkScene: scene,
        visualMode: act.pexelsClip ? 'hybrid' : act.visualMode === 'pexels' ? 'hybrid' : 'animation',
      });
      setNotice(`Animasi "${scene.title}" siap di ${act.label} (${scene.parts.length} bagian).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat animasi.';
      setVethinkError(msg);
      setNotice(msg);
    } finally {
      setVethinkGeneratingAct(null);
    }
  };

  const handleAutoGenerateVethinkAll = async () => {
    if (!activeIdea || vethinkAutoProgress || vethinkGeneratingAct) return;
    const targetIndices = activeIdea.acts
      .map((act, idx) => ({ act, idx }))
      .filter(({ act, idx }) => resolveSceneTheme(act, idx, activeIdea.acts.length, activeIdea.title) !== 'endcard');
    if (targetIndices.length === 0) return;

    setVethinkError(null);
    setVethinkAutoProgress({ done: 0, total: targetIndices.length });
    setNotice(`Membuat ${targetIndices.length} animasi vektor via Studio Animasi Vethink...`);

    let succeeded = 0;
    try {
      for (let i = 0; i < targetIndices.length; i += 1) {
        const { act, idx } = targetIndices[i];
        const prompt = suggestVethinkAnimationPrompt(activeIdea.title, act);
        setVethinkGeneratingAct(act.key);
        const scene = await requestVethinkAnimation(prompt, false);
        handleActChange(idx, {
          vethinkPrompt: prompt,
          vethinkScene: scene,
          visualMode: act.pexelsClip ? 'hybrid' : 'animation',
        });
        succeeded += 1;
        setVethinkAutoProgress({ done: i + 1, total: targetIndices.length });
      }
      setNotice(`${succeeded} animasi pastel dari Studio Animasi Vethink berhasil dipasang.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat animasi otomatis.';
      setVethinkError(msg);
      setNotice(
        succeeded > 0
          ? `${succeeded} babak selesai, namun terhenti: ${msg}`
          : msg
      );
    } finally {
      setVethinkGeneratingAct(null);
      setVethinkAutoProgress(null);
    }
  };

  const handleAudioPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    audioObjectUrlRef.current = url;
    setAudioUrl(url);
    setAudioName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAudioDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);

    const probe = new Audio();
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        const dur = Number(probe.duration.toFixed(1));
        setAudioDurationSec(dur);
        updateActiveIdea((idea) => ({
          ...idea,
          acts: syncActsToVoDuration(idea.acts, dur),
        }));
        setNotice(`Attached "${file.name}" (${dur.toFixed(1)}s) & synced storyboard timing.`);
      } else {
        setAudioDurationSec(null);
        setNotice(`Attached voice-over "${file.name}" for live sync.`);
      }
    };
    probe.onerror = () => {
      setAudioDurationSec(null);
      setNotice(`Attached voice-over "${file.name}" for live sync.`);
    };
    probe.src = url;
  };

  const handleLogoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
        setLogoName(file.name);
        setNotice(`Loaded end-card logo "${file.name}".`);
      }
    };
    reader.readAsDataURL(file);
  };

  const resolveLogoAsDataUrl = async (): Promise<string | null> => {
    const src = logoDataUrl || DEFAULT_VETHINK_LOGO_URL;
    if (!src) return null;
    if (src.startsWith('data:')) return src;
    try {
      const res = await fetch(src);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  };

  const handleRenderVideo = async () => {
    if (!activeIdea || renderingVideo) return;
    const controller = new AbortController();
    renderAbortRef.current = controller;
    setRenderingVideo(true);
    setRenderProgress({ pct: 0, cur: 0, total: audioDurationSec ?? totalSec });
    setNotice('Merender animasi 9:16 + menggabungkan audio VO...');

    try {
      const result = await renderReelVideoWithVo({
        idea: activeIdea,
        watermark: labState.watermarkHandle || DEFAULT_VETHINK_NAME,
        logoUrl: logoDataUrl || DEFAULT_VETHINK_LOGO_URL,
        audioUrl,
        onProgress: (pct, cur, total) => setRenderProgress({ pct, cur, total }),
        signal: controller.signal,
      });

      const downloadUrl = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = result.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
      setNotice(
        audioUrl
          ? `Video + VO berhasil dirender dan diunduh (${result.filename}).`
          : `Video animasi berhasil dirender dan diunduh (${result.filename}).`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal merender video.');
    } finally {
      setRenderingVideo(false);
      setRenderProgress(null);
      renderAbortRef.current = null;
    }
  };

  const handleCancelRender = () => {
    renderAbortRef.current?.abort();
  };

  const handleExportHtml = async () => {
    if (!activeIdea) return;
    const embeddedLogo = await resolveLogoAsDataUrl();
    const html = buildStandaloneReelHtml(
      activeIdea,
      labState.watermarkHandle || defaultHandle,
      embeddedLogo,
      audioDataUrl
    );
    const slug = activeIdea.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
    downloadTextFile(`${slug || 'reel'}-360x640.html`, html, 'text/html;charset=utf-8');
    setNotice(
      audioDataUrl
        ? 'Exported standalone 360×640 animated Reel HTML dengan logo Vethink.id & audio VO tersemat.'
        : 'Exported standalone 360×640 animated Reel HTML dengan logo Vethink.id.'
    );
  };

  const handleExportScript = () => {
    if (!activeIdea) return;
    const slug = activeIdea.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
    downloadTextFile(
      `${slug || 'reel'}-script.txt`,
      exportScriptTxt(activeIdea),
      'text/plain;charset=utf-8'
    );
    setNotice('Exported voice-over script (.txt).');
  };

  const handleExportStoryboard = () => {
    if (!activeIdea) return;
    const slug = activeIdea.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
    downloadTextFile(
      `${slug || 'reel'}-storyboard.md`,
      exportStoryboardMarkdown(activeIdea, labState.watermarkHandle || defaultHandle),
      'text/markdown;charset=utf-8'
    );
    setNotice('Exported 6-act storyboard (.md).');
  };

  const qaDoneCount = labState.checkedQaIds.length;
  const qaTotalCount = QA_CHECKLIST_ITEMS.length;

  return (
    <div className="space-y-6">
      {/* Composite Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#E4E7EC] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#101828]">
            Content &amp; Reels Lab
          </h1>
          <p className="text-sm text-[#475467]">
            Turn YouTube diagnostics into stronger 6-act Reel ideas, preview the 360×640 animation live, and export ready-to-produce assets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            className="inline-flex items-center rounded-md bg-[#ECEEF2] p-0.5"
            role="tablist"
            aria-label="Content lab workspace"
          >
            {(
              [
                { id: 'ideas', label: `Ideas from Analytics (${labState.ideas.length})` },
                { id: 'studio', label: 'Storyboard & Studio' },
                { id: 'qa', label: `QA Checklist (${qaDoneCount}/${qaTotalCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-[#101828] shadow-xs'
                    : 'text-[#475467] hover:text-[#101828]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-md border border-[#E4E7EC] bg-white px-4 py-2.5 text-xs font-medium text-[#101828] flex items-center justify-between gap-2"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[#667085] hover:text-[#101828] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: IDEAS FROM ANALYTICS */}
      {activeTab === 'ideas' && (
        <div className="space-y-5">
          <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#C42B27] mb-0.5">
                Data-Backed Idea Engine · {channel.name}
              </p>
              <p className="text-sm text-[#475467]">
                Generated from catalog medians ({deepReport.medianCtrPct.toFixed(1)}% CTR ·{' '}
                {deepReport.medianRetentionPct.toFixed(1)}% retention · {deepReport.optimalDurationLabel}).
                Select any idea to build its 6-act animated Reel.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRefreshIdeas}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh Ideas
              </button>
              <button
                type="button"
                onClick={() => setShowCustomForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#101828] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D2939] whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Custom Idea
              </button>
            </div>
          </section>

          {showCustomForm && (
            <form
              onSubmit={handleCreateCustomIdea}
              className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3"
              noValidate
            >
              <h2 className="font-display text-base font-semibold text-[#101828]">
                Create Custom Reel Idea
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="custom-idea-title" className="block text-xs font-medium text-[#344054] mb-1">
                    Idea Title
                  </label>
                  <input
                    id="custom-idea-title"
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. 3 Kesalahan Setup Audio yang Bikin Penonton Kabur"
                    className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                  />
                </div>
                <div>
                  <label htmlFor="custom-idea-format" className="block text-xs font-medium text-[#344054] mb-1">
                    Target Format
                  </label>
                  <select
                    id="custom-idea-format"
                    value={customFormat}
                    onChange={(e) => setCustomFormat(e.target.value as ContentIdea['targetFormat'])}
                    className="w-full rounded-md border border-[#D0D5DD] bg-white px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                  >
                    <option value="Reel / Short 9:16 (60–70s)">Reel / Short 9:16 (60–70s)</option>
                    <option value="Long-form (10–14 min)">Long-form (10–14 min)</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="custom-idea-hook" className="block text-xs font-medium text-[#344054] mb-1">
                    Opening Hook (0–8 dtk)
                  </label>
                  <input
                    id="custom-idea-hook"
                    type="text"
                    value={customHook}
                    onChange={(e) => setCustomHook(e.target.value)}
                    placeholder="Satu kalimat tajam yang langsung menahan penonton di 3 detik pertama"
                    className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="custom-idea-rationale" className="block text-xs font-medium text-[#344054] mb-1">
                    Why This Beats Previous Content (optional)
                  </label>
                  <input
                    id="custom-idea-rationale"
                    type="text"
                    value={customRationale}
                    onChange={(e) => setCustomRationale(e.target.value)}
                    placeholder="Mis. memangkas intro 20 detik dan menambah perbandingan visual sebelum/sesudah"
                    className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                  />
                </div>
              </div>

              {formError && (
                <p className="text-xs font-medium text-[#991B1B]" role="alert">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomForm(false);
                    setFormError(null);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-[#475467] hover:text-[#101828] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-md bg-[#C42B27] text-xs font-medium text-white hover:bg-[#A8231F] cursor-pointer"
                >
                  Create &amp; Open Storyboard
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {labState.ideas.map((idea) => {
              const ideaDuration = idea.acts.reduce((s, a) => s + a.durationSec, 0);
              const isSelected = idea.id === labState.activeIdeaId;
              const strategyColor =
                idea.strategyType === 'Breakout Sequel'
                  ? 'text-[#166534]'
                  : idea.strategyType === 'Packaging Upgrade'
                  ? 'text-[#92400E]'
                  : idea.strategyType === 'Retention Re-cut'
                  ? 'text-[#991B1B]'
                  : 'text-[#344054]';

              return (
                <article
                  key={idea.id}
                  className={`rounded-lg border bg-white p-5 flex flex-col justify-between gap-4 ${
                    isSelected ? 'border-[#101828]' : 'border-[#E4E7EC]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#667085]">
                      <span className="flex flex-wrap items-center gap-x-2">
                        <span className={`font-medium ${strategyColor}`}>
                          {idea.strategyType}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{ideaDuration}s</span>
                        <span aria-hidden="true">·</span>
                        <span>{idea.acts.length} acts</span>
                      </span>
                      {labState.ideas.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteIdea(idea.id)}
                          aria-label={`Delete idea '${idea.title}'`}
                          className="p-1 rounded text-[#98A2B3] hover:text-[#991B1B] hover:bg-[#FEE4E2] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <h2 className="font-display text-lg font-semibold leading-snug text-[#101828]">
                      {idea.title}
                    </h2>

                    <p className="text-xs text-[#475467]">
                      Source: <span className="font-medium text-[#101828]">{idea.sourceVideoTitle}</span>
                    </p>

                    <p className="text-xs leading-relaxed text-[#344054] bg-[#F9FAFB] rounded-md px-3 py-2 border border-[#ECEEF2]">
                      &ldquo;{idea.hookLine}&rdquo;
                    </p>

                    <p className="text-xs leading-relaxed text-[#475467]">
                      {idea.rationale}
                    </p>

                    <div className="pt-1 text-[11px] text-[#667085]">
                      <span className="font-medium text-[#101828]">Expected lift:</span>{' '}
                      <span className="font-medium text-[#166534]">{idea.expectedLift}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#ECEEF2] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#667085] truncate">
                      {idea.upgrades.length} animation upgrade(s)
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {onSendToRedaksi && (
                        <button
                          type="button"
                          onClick={() => onSendToRedaksi(idea.title)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] whitespace-nowrap cursor-pointer"
                        >
                          <Users className="h-3.5 w-3.5 text-[#C42B27]" aria-hidden="true" />
                          Kirim ke Tim
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenStoryboard(idea.id)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#C42B27] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#A8231F] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                        Preview 360×640
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: STORYBOARD & LIVE STUDIO */}
      {activeTab === 'studio' && activeIdea && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: 6-Act Storyboard Editor + Upgrades */}
          <div className="lg:col-span-7 space-y-5">
            <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="idea-selector" className="block text-xs font-medium text-[#344054] mb-1">
                    Active Content Idea
                  </label>
                  <select
                    id="idea-selector"
                    value={activeIdea.id}
                    onChange={(e) =>
                      setLabState((prev) => ({ ...prev, activeIdeaId: e.target.value }))
                    }
                    className="w-full rounded-md border border-[#D0D5DD] bg-white px-3 py-2 text-sm font-medium text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                  >
                    {labState.ideas.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="reel-watermark" className="block text-xs font-medium text-[#344054] mb-1">
                    Watermark Handle (top-left, no icon)
                  </label>
                  <input
                    id="reel-watermark"
                    type="text"
                    value={labState.watermarkHandle}
                    onChange={(e) =>
                      setLabState((prev) => ({
                        ...prev,
                        watermarkHandle: e.target.value,
                      }))
                    }
                    placeholder="@Vethink.id"
                    className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                  />
                </div>

                <div>
                  <label htmlFor="reel-idea-title" className="block text-xs font-medium text-[#344054] mb-1">
                    Reel Title
                  </label>
                  <input
                    id="reel-idea-title"
                    type="text"
                    value={activeIdea.title}
                    onChange={(e) =>
                      updateActiveIdea((idea) => ({ ...idea, title: e.target.value }))
                    }
                    className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                  />
                </div>
              </div>

              {/* Optional Local Media Pickers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#ECEEF2]">
                <label className="flex items-center gap-2.5 rounded-md border border-dashed border-[#D0D5DD] px-3 py-2 text-xs text-[#344054] hover:border-[#101828] cursor-pointer">
                  <Music className="h-4 w-4 text-[#667085] shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {audioName ? `Audio: ${audioName}` : 'Optional: attach voice-over (.mp3)'}
                  </span>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/*"
                    onChange={handleAudioPick}
                    className="sr-only"
                  />
                </label>

                <label className="flex items-center gap-2.5 rounded-md border border-dashed border-[#D0D5DD] px-3 py-2 text-xs text-[#344054] hover:border-[#101828] cursor-pointer">
                  <ImageIcon className="h-4 w-4 text-[#667085] shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {logoName ? `Logo: ${logoName}` : 'Optional: attach end-card logo (.png)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoPick}
                    className="sr-only"
                  />
                </label>
              </div>

              {audioUrl && audioDurationSec !== null && (
                <div className="rounded-md border border-[#ABEFC6] bg-[#ECFDF3] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#067647] font-medium">
                    VO aktif ({audioDurationSec.toFixed(1)}s) — animasi &amp; subtitle disinkronkan ke naskah.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSyncToVoAndScript(audioDurationSec)}
                    className="inline-flex items-center gap-1 rounded bg-[#067647] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#05603A] cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Sesuaikan Ulang ke VO &amp; Script
                  </button>
                </div>
              )}

              {/* Sutradara Visual AI Control Card */}
              <div className="rounded-md border border-[#142834]/20 bg-[#F8FAFC] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#142834] flex items-center gap-1.5">
                      <Wand2 className="h-3.5 w-3.5 text-[#C42B27]" aria-hidden="true" />
                      Sutradara Visual AI (Selaras Naskah)
                    </p>
                    <p className="text-[11px] text-[#475467] mt-0.5">
                      Membaca seluruh 6 babak sekaligus untuk menentukan mode tampil, kata kunci Pexels (+ cadangan), dan prompt animasi Vethink yang benar-benar nyambung.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunVisualDirector}
                    disabled={
                      visualDirectorBusy ||
                      pexelsAutoLoading ||
                      Boolean(vethinkAutoProgress || vethinkGeneratingAct)
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#C42B27] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#A8231F] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {visualDirectorBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        {visualDirectorStep || 'Menyelaraskan...'}
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        Selaraskan Semua Visual
                      </>
                    )}
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-[11px] text-[#344054] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={visualDirectorIncludeVethink}
                    disabled={visualDirectorBusy}
                    onChange={(e) => setVisualDirectorIncludeVethink(e.target.checked)}
                    className="accent-[#6D28D9]"
                  />
                  <span>Sekaligus buat animasi Studio Vethink (lebih lama, ~15 dtk/babak)</span>
                </label>

                {visualPlanSummary && (
                  <p className="rounded border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-[11px] text-[#344054]">
                    <span className="font-semibold text-[#142834]">Arahan AI:</span>{' '}
                    {visualPlanSummary}
                  </p>
                )}

                {visualDirectorError && (
                  <p className="text-[11px] font-medium text-[#991B1B]" role="alert">
                    {visualDirectorError}
                  </p>
                )}
              </div>

              {/* Hybrid Pexels Footage Controls */}
              <div className="rounded-md border border-[#E4E7EC] bg-[#F7F5EE] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#142834] flex items-center gap-1.5">
                      <Video className="h-3.5 w-3.5 text-[#C42B27]" aria-hidden="true" />
                      Gabungan Animasi + Video Pexels
                    </p>
                    <p className="text-[11px] text-[#475467]">
                      {pexelsConfigured === true
                        ? 'Pexels siap — hanya memilih klip vertikal dengan skor kecocokan kuat/alternatif.'
                        : pexelsConfigured === false
                        ? 'Pasang PEXELS_API_KEY di Settings → Secrets untuk mengambil stok video gratis dari Pexels.'
                        : 'Memeriksa status koneksi Pexels...'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAutoFillPexelsAll()}
                    disabled={pexelsAutoLoading || visualDirectorBusy || pexelsConfigured === false}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#142834] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1D394A] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {pexelsAutoLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        Mengambil video...
                      </>
                    ) : (
                      <>
                        <Search className="h-3.5 w-3.5" aria-hidden="true" />
                        Ambil Pexels Otomatis
                      </>
                    )}
                  </button>
                </div>

                {pexelsError && (
                  <p className="text-[11px] font-medium text-[#991B1B]" role="alert">
                    {pexelsError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4E7EC]/80 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[#667085]">Terapkan ke babak 1–5:</span>
                    {ACT_VISUAL_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleApplyModeAll(opt.value)}
                        className="rounded border border-[#D0D5DD] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#142834] hover:border-[#142834] cursor-pointer whitespace-nowrap"
                      >
                        {opt.value === 'hybrid'
                          ? 'Hybrid'
                          : opt.value === 'pexels'
                          ? 'Pexels Saja'
                          : 'Animasi Saja'}
                      </button>
                    ))}
                  </div>
                  <span className="text-[10.5px] text-[#667085]">
                    {activeIdea.acts.filter((a) => a.pexelsClip).length} babak memakai klip Pexels
                  </span>
                </div>
              </div>

              {/* Studio Animasi Vethink Integration Panel */}
              <div className="rounded-md border border-[#E4E7EC] bg-[#F5F2FF] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#142834] flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#6D28D9]" aria-hidden="true" />
                      Studio Animasi Vethink (9:16 Kartun Pastel)
                    </p>
                    <p className="text-[11px] text-[#475467]">
                      Terhubung ke server Studio Animasi Vethink untuk membuat karakter &amp; objek vektor per babak (bisa digabung di atas video Pexels).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div
                      className="inline-flex items-center rounded border border-[#D0D5DD] bg-white p-0.5 text-[10.5px]"
                      role="group"
                      aria-label="Kualitas animasi Vethink"
                    >
                      <button
                        type="button"
                        onClick={() => setVethinkQuality('default')}
                        disabled={Boolean(vethinkAutoProgress || vethinkGeneratingAct)}
                        className={`px-2 py-0.5 rounded font-medium cursor-pointer disabled:opacity-50 ${
                          vethinkQuality === 'default'
                            ? 'bg-[#142834] text-white'
                            : 'text-[#475467] hover:text-[#101828]'
                        }`}
                      >
                        Cepat
                      </button>
                      <button
                        type="button"
                        onClick={() => setVethinkQuality('complex')}
                        disabled={Boolean(vethinkAutoProgress || vethinkGeneratingAct)}
                        className={`px-2 py-0.5 rounded font-medium cursor-pointer disabled:opacity-50 ${
                          vethinkQuality === 'complex'
                            ? 'bg-[#142834] text-white'
                            : 'text-[#475467] hover:text-[#101828]'
                        }`}
                      >
                        Detail
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleAutoGenerateVethinkAll}
                      disabled={Boolean(vethinkAutoProgress || vethinkGeneratingAct)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#6D28D9] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {vethinkAutoProgress ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Membuat ({vethinkAutoProgress.done}/{vethinkAutoProgress.total})
                        </>
                      ) : (
                        <>
                          <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Buat Animasi Otomatis
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {vethinkError && (
                  <p className="text-[11px] font-medium text-[#991B1B]" role="alert">
                    {vethinkError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DDD6FE]/70 text-[10.5px] text-[#475467]">
                  <span>
                    {activeIdea.acts.filter((a) => a.vethinkScene).length} babak memakai animasi Studio Animasi Vethink
                  </span>
                  <a
                    href={vethinkStudioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#5B21B6] hover:underline"
                  >
                    Buka Studio Animasi Vethink
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </section>

            {/* 6-Act Editable Cards */}
            <section className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="font-display text-lg font-semibold text-[#101828]">
                  6-Act Storyboard
                </h2>
                <span className="font-mono text-xs text-[#475467] tabular-nums">
                  Total {totalSec}s · {Math.round(totalSec * 30)} frames @ 30fps
                </span>
              </div>

              {activeIdea.acts.map((act, idx) => (
                <article
                  key={act.key}
                  className="rounded-lg border border-[#E4E7EC] bg-white p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-sm font-semibold text-[#101828]">
                        {act.label}
                      </h3>
                      <span className="font-mono text-[11px] text-[#667085] tabular-nums">
                        {act.startSec}s–{(act.startSec + act.durationSec).toFixed(0)}s
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1 text-[11px] text-[#667085]">
                        <span>Sec</span>
                        <input
                          type="number"
                          step="0.1"
                          min={1.5}
                          max={30}
                          value={act.durationSec}
                          onChange={(e) =>
                            handleActChange(
                              idx,
                              { durationSec: Math.max(1.5, Number(e.target.value) || 3) },
                              true
                            )
                          }
                          className="w-16 rounded border border-[#D0D5DD] px-2 py-1 text-xs font-mono text-[#101828] tabular-nums"
                        />
                      </label>
                      <select
                        aria-label={`Claim confidence for ${act.label}`}
                        value={act.claimConfidence}
                        onChange={(e) =>
                          handleActChange(idx, {
                            claimConfidence: e.target.value as ClaimConfidence,
                          })
                        }
                        className="rounded border border-[#D0D5DD] bg-white px-2 py-1 text-[11px] font-medium text-[#101828]"
                      >
                        <option value="High">[High confidence]</option>
                        <option value="Medium">[Medium confidence]</option>
                        <option value="Low">[Low confidence]</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#667085] mb-1">
                        Chip di Layar (y=100, auto-size)
                      </label>
                      <input
                        type="text"
                        value={act.chipText}
                        onChange={(e) => handleActChange(idx, { chipText: e.target.value })}
                        className="w-full rounded-md border border-[#D0D5DD] px-2.5 py-1.5 text-xs text-[#101828]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#667085] mb-1">
                        Claim Verification Note
                      </label>
                      <input
                        type="text"
                        value={act.claimNote || ''}
                        onChange={(e) => handleActChange(idx, { claimNote: e.target.value })}
                        placeholder="Source or caveat for numbers shown"
                        className="w-full rounded-md border border-[#D0D5DD] px-2.5 py-1.5 text-xs text-[#101828]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#667085] mb-1">
                      Voice-Over Line (subtitle y ≥ 470)
                    </label>
                    <textarea
                      rows={2}
                      value={act.voiceOverLine}
                      onChange={(e) =>
                        handleActChange(idx, { voiceOverLine: e.target.value })
                      }
                      className="w-full rounded-md border border-[#D0D5DD] px-2.5 py-1.5 text-xs text-[#101828]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#667085] mb-1">
                        Visual Direction
                      </label>
                      <input
                        type="text"
                        value={act.visualPrompt}
                        onChange={(e) =>
                          handleActChange(idx, { visualPrompt: e.target.value })
                        }
                        className="w-full rounded-md border border-[#D0D5DD] px-2.5 py-1.5 text-xs text-[#475467]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`scene-theme-${act.key}`}
                        className="block text-[11px] font-medium text-[#667085] mb-1"
                      >
                        Tema Visual Animasi
                      </label>
                      <select
                        id={`scene-theme-${act.key}`}
                        value={act.sceneTheme ?? 'auto'}
                        onChange={(e) =>
                          handleActChange(idx, {
                            sceneTheme: e.target.value as SceneTheme,
                          })
                        }
                        className="w-full rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#101828]"
                      >
                        {SCENE_THEME_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {(act.sceneTheme ?? 'auto') === 'auto' && (
                        <p className="mt-1 text-[10px] text-[#667085] truncate">
                          Otomatis →{' '}
                          {SCENE_THEME_OPTIONS.find(
                            (o) =>
                              o.value ===
                              resolveSceneTheme(act, idx, activeIdea.acts.length, activeIdea.title)
                          )?.label ?? 'Animasi'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Per-Act Visual Mode & Pexels Stock Clip Picker */}
                  {(() => {
                    const resolved = resolveSceneTheme(
                      act,
                      idx,
                      activeIdea.acts.length,
                      activeIdea.title
                    );
                    const queryVal =
                      act.pexelsQuery ?? suggestPexelsQuery(activeIdea.title, act, resolved);
                    const modeVal: ActVisualMode =
                      act.visualMode ??
                      (act.pexelsClip && resolved !== 'endcard' ? 'hybrid' : 'animation');
                    const candidates = pexelsCandidates[act.key] ?? [];
                    const isSearching = pexelsSearchingAct === act.key;

                    return (
                      <div className="pt-2.5 border-t border-[#ECEEF2] space-y-2">
                        {act.visualRationale && (
                          <p className="text-[11px] italic text-[#475467] leading-snug">
                            Alasan visual: {act.visualRationale}
                          </p>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                          <div className="sm:col-span-4">
                            <label
                              htmlFor={`visual-mode-${act.key}`}
                              className="block text-[10.5px] font-medium text-[#667085] mb-1"
                            >
                              Mode Tampilan Babak
                            </label>
                            <select
                              id={`visual-mode-${act.key}`}
                              value={modeVal}
                              onChange={(e) =>
                                handleActChange(idx, {
                                  visualMode: e.target.value as ActVisualMode,
                                })
                              }
                              className="w-full rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#101828]"
                            >
                              {ACT_VISUAL_MODE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-6">
                            <label
                              htmlFor={`pexels-query-${act.key}`}
                              className="block text-[10.5px] font-medium text-[#667085] mb-1"
                            >
                              Kata Kunci Pexels (EN)
                            </label>
                            <input
                              id={`pexels-query-${act.key}`}
                              type="text"
                              value={queryVal}
                              onChange={(e) =>
                                handleActChange(idx, { pexelsQuery: e.target.value })
                              }
                              placeholder="contoh: scared cat thunderstorm"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSearchPexelsForAct(idx, 1);
                                }
                              }}
                              className="w-full rounded-md border border-[#D0D5DD] px-2.5 py-1.5 text-xs text-[#101828]"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <button
                              type="button"
                              onClick={() => handleSearchPexelsForAct(idx, 1)}
                              disabled={isSearching || pexelsConfigured === false}
                              className="w-full inline-flex items-center justify-center gap-1 rounded-md border border-[#142834] bg-white px-2 py-1.5 text-[11px] font-medium text-[#142834] hover:bg-[#F7F5EE] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                            >
                              {isSearching ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              Cari
                            </button>
                          </div>
                        </div>

                        {resolved !== 'endcard' && (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <div className="sm:col-span-8">
                              <label
                                htmlFor={`pexels-backup-${act.key}`}
                                className="block text-[10px] font-medium text-[#667085] mb-0.5"
                              >
                                Kata Kunci Cadangan (EN, opsional)
                              </label>
                              <input
                                id={`pexels-backup-${act.key}`}
                                type="text"
                                value={act.pexelsBackupQuery ?? ''}
                                onChange={(e) =>
                                  handleActChange(idx, { pexelsBackupQuery: e.target.value })
                                }
                                placeholder="mis. cat hiding under blanket"
                                className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1 text-[11px] text-[#344054]"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <label
                                htmlFor={`pexels-subject-${act.key}`}
                                className="block text-[10px] font-medium text-[#667085] mb-0.5"
                              >
                                Subjek Wajib (EN)
                              </label>
                              <input
                                id={`pexels-subject-${act.key}`}
                                type="text"
                                value={act.pexelsSubject ?? ''}
                                onChange={(e) =>
                                  handleActChange(idx, { pexelsSubject: e.target.value })
                                }
                                placeholder="mis. cat"
                                className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1 text-[11px] text-[#344054]"
                              />
                            </div>
                          </div>
                        )}

                        {act.pexelsClip && (() => {
                          const q = act.pexelsClip.matchQuality;
                          const badgeClass =
                            q === 'high'
                              ? 'bg-[#ECFDF3] text-[#067647] border-[#ABEFC6]'
                              : q === 'medium'
                              ? 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]'
                              : 'bg-[#F2F4F7] text-[#475467] border-[#D0D5DD]';
                          const badgeLabel =
                            q === 'high'
                              ? 'Cocok kuat'
                              : q === 'medium'
                              ? 'Alternatif'
                              : 'Umum';
                          return (
                            <div className="flex items-center justify-between gap-2 rounded-md border border-[#E4E7EC] bg-[#F9FAFB] p-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {act.pexelsClip.thumbnailUrl && (
                                  <img
                                    src={act.pexelsClip.thumbnailUrl}
                                    alt={act.pexelsClip.title || `Pexels clip by ${act.pexelsClip.author}`}
                                    className="h-12 w-8 rounded object-cover shrink-0 bg-[#101828]"
                                  />
                                )}
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <p className="text-[11px] font-medium text-[#101828] truncate max-w-[200px]">
                                      {act.pexelsClip.title || `Video Pexels #${act.pexelsClip.id}`} · {act.pexelsClip.duration}s
                                    </p>
                                    {q && (
                                      <span
                                        className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9.5px] font-medium leading-none ${badgeClass}`}
                                      >
                                        {badgeLabel}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-[#667085] truncate">
                                    Oleh {act.pexelsClip.author} · &ldquo;{act.pexelsClip.matchedQuery || act.pexelsClip.query}&rdquo;
                                    {act.pexelsClip.matchedTokens && act.pexelsClip.matchedTokens.length > 0
                                      ? ` · Kata cocok: ${act.pexelsClip.matchedTokens.join(', ')}`
                                      : ''}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleActChange(idx, {
                                    pexelsClip: null,
                                    visualMode: 'animation',
                                  })
                                }
                                aria-label="Hapus klip Pexels dari babak ini"
                                className="p-1 rounded text-[#98A2B3] hover:text-[#991B1B] hover:bg-[#FEE4E2] cursor-pointer shrink-0"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          );
                        })()}

                        {candidates.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between gap-2 text-[10px] text-[#667085]">
                              <span className="truncate">
                                Hasil untuk &ldquo;{pexelsNormalizedByAct[act.key] || queryVal}&rdquo; (hal.{' '}
                                {pexelsPageByAct[act.key] || 1})
                              </span>
                              {pexelsHasMoreByAct[act.key] && (
                                <button
                                  type="button"
                                  disabled={isSearching}
                                  onClick={() =>
                                    handleSearchPexelsForAct(idx, (pexelsPageByAct[act.key] || 1) + 1)
                                  }
                                  className="font-medium text-[#C42B27] hover:underline cursor-pointer shrink-0 disabled:opacity-50"
                                >
                                  Cari klip lain →
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-4 gap-2">
                              {candidates.map((clip) => {
                                const selected = act.pexelsClip?.id === clip.id;
                                const dotColor =
                                  clip.matchQuality === 'high'
                                    ? 'bg-[#12B76A]'
                                    : clip.matchQuality === 'medium'
                                    ? 'bg-[#F79009]'
                                    : 'bg-[#98A2B3]';
                                const qualityText =
                                  clip.matchQuality === 'high'
                                    ? 'Kuat'
                                    : clip.matchQuality === 'medium'
                                    ? 'Alt'
                                    : 'Umum';
                                return (
                                  <button
                                    key={clip.id}
                                    type="button"
                                    title={clip.title ? `${clip.title} (${clip.duration}s)` : undefined}
                                    onClick={() =>
                                      handleActChange(idx, {
                                        pexelsClip: clip,
                                        pexelsQuery: clip.query,
                                        visualMode: modeVal === 'animation' ? 'hybrid' : modeVal,
                                      })
                                    }
                                    className={`group relative aspect-[9/14] rounded overflow-hidden border text-left cursor-pointer ${
                                      selected
                                        ? 'border-[#C42B27] ring-2 ring-[#C42B27]/30'
                                        : 'border-[#D0D5DD] hover:border-[#142834]'
                                    }`}
                                  >
                                    {clip.thumbnailUrl && (
                                      <img
                                        src={clip.thumbnailUrl}
                                        alt={clip.title || `Video Pexels oleh ${clip.author}`}
                                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                      />
                                    )}
                                    {clip.matchQuality && (
                                      <span className="absolute top-1 left-1 inline-flex items-center gap-1 rounded bg-[#101828]/80 px-1 py-0.5 text-[8px] font-medium text-white">
                                        <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                                        {qualityText}
                                      </span>
                                    )}
                                    <span className="absolute inset-x-0 bottom-0 bg-[#101828]/82 px-1 py-1 text-[8.5px] leading-tight text-white">
                                      <span className="block truncate font-medium">
                                        {clip.title || clip.author}
                                      </span>
                                      <span className="block truncate text-[#CBD5E1]">
                                        {clip.duration}s · {clip.author}
                                      </span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Per-Act Studio Animasi Vethink Generator */}
                        {resolved !== 'endcard' && (
                          <div className="pt-2 border-t border-dashed border-[#DDD6FE] space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                              <div className={act.vethinkScene ? 'sm:col-span-7' : 'sm:col-span-9'}>
                                <label
                                  htmlFor={`vethink-prompt-${act.key}`}
                                  className="block text-[10.5px] font-medium text-[#5B21B6] mb-1"
                                >
                                  Prompt Studio Animasi Vethink (9:16 Kartun Pastel)
                                </label>
                                <input
                                  id={`vethink-prompt-${act.key}`}
                                  type="text"
                                  maxLength={200}
                                  value={
                                    act.vethinkPrompt ??
                                    suggestVethinkAnimationPrompt(activeIdea.title, act)
                                  }
                                  onChange={(e) =>
                                    handleActChange(idx, { vethinkPrompt: e.target.value })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleGenerateVethinkForAct(idx, false);
                                    }
                                  }}
                                  placeholder="mis. kucing kaget mendengar petir"
                                  className="w-full rounded-md border border-[#D0D5DD] px-2.5 py-1.5 text-xs text-[#101828]"
                                />
                              </div>
                              <div className={act.vethinkScene ? 'sm:col-span-5 flex gap-1.5' : 'sm:col-span-3'}>
                                <button
                                  type="button"
                                  onClick={() => handleGenerateVethinkForAct(idx, false)}
                                  disabled={Boolean(vethinkGeneratingAct || vethinkAutoProgress)}
                                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-[#6D28D9] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                >
                                  {vethinkGeneratingAct === act.key ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  Buat
                                </button>
                                {act.vethinkScene && (
                                  <button
                                    type="button"
                                    onClick={() => handleGenerateVethinkForAct(idx, true)}
                                    disabled={Boolean(vethinkGeneratingAct || vethinkAutoProgress)}
                                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[#6D28D9] bg-white px-2 py-1.5 text-[11px] font-medium text-[#5B21B6] hover:bg-[#F5F2FF] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                  >
                                    Ubah
                                  </button>
                                )}
                              </div>
                            </div>

                            {act.vethinkScene && (
                              <div className="flex items-center justify-between gap-2 rounded-md border border-[#DDD6FE] bg-[#F5F2FF] p-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <VethinkSceneThumb scene={act.vethinkScene} />
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-medium text-[#101828] truncate">
                                      {act.vethinkScene.title}
                                    </p>
                                    <p className="text-[10px] text-[#5B21B6] truncate">
                                      Studio Animasi Vethink · {act.vethinkScene.parts.length} bagian bergerak
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleActChange(idx, { vethinkScene: null })}
                                  aria-label="Hapus animasi Studio Vethink dari babak ini"
                                  className="p-1 rounded text-[#98A2B3] hover:text-[#991B1B] hover:bg-[#FEE4E2] cursor-pointer shrink-0"
                                >
                                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </article>
              ))}
            </section>

            {/* Upgrade Backlog Checkboxes */}
            <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#101828]">
                  Animation Upgrade Backlog
                </h2>
                <p className="text-xs text-[#667085]">
                  Pick visual upgrades from the animation kit specification to include in the storyboard export.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {UPGRADE_BACKLOG_ITEMS.map((item) => {
                  const checked = activeIdea.upgrades.includes(item);
                  return (
                    <label
                      key={item}
                      className={`flex items-start gap-2.5 rounded-md border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#101828] bg-[#F9FAFB] text-[#101828]'
                          : 'border-[#E4E7EC] text-[#475467] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleUpgrade(item)}
                        className="mt-0.5 accent-[#C42B27]"
                      />
                      <span className="leading-snug">{item}</span>
                    </label>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Column: Sticky Live 360x640 Preview + Exports */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#101828]">
                    Live 360×640 Preview
                  </h2>
                  <p className="text-[11px] text-[#667085]">
                    Scales ×3 to 1080×1920 · Watermark top-left, no icon
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[#667085]">9:16</span>
              </div>

              <ReelPreviewPlayer
                idea={activeIdea}
                watermarkHandle={labState.watermarkHandle || defaultHandle}
                logoUrl={logoDataUrl}
                audioUrl={audioUrl}
                audioLabel={audioName}
              />

              <div className="pt-3 border-t border-[#ECEEF2] space-y-2">
                {renderingVideo && renderProgress ? (
                  <div className="rounded-md border border-[#142834]/20 bg-[#F7F5EE] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[#142834]">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C42B27]" aria-hidden="true" />
                        Merender video {audioUrl ? '+ VO' : ''}...
                      </span>
                      <span className="font-mono tabular-nums">
                        {renderProgress.pct}% ({renderProgress.cur.toFixed(1)}s / {renderProgress.total.toFixed(1)}s)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#DCE4E8] overflow-hidden">
                      <div
                        className="h-full bg-[#C42B27] transition-all"
                        style={{ width: `${renderProgress.pct}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelRender}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#991B1B] hover:underline cursor-pointer"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      Batalkan render
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleRenderVideo}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#142834] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D394A] cursor-pointer"
                  >
                    <Film className="h-3.5 w-3.5" aria-hidden="true" />
                    {audioUrl ? 'Render & Unduh Video + VO' : 'Render & Unduh Video Animasi'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleExportHtml}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#C42B27] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#A8231F] cursor-pointer"
                >
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Download Standalone HTML
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportScript}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    Script (.txt)
                  </button>
                  <button
                    type="button"
                    onClick={handleExportStoryboard}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Storyboard (.md)
                  </button>
                </div>
                <p className="text-[11px] text-[#667085] leading-relaxed pt-1">
                  Render video berjalan langsung di browser (720×1280, 30 fps) dengan menggabungkan animasi <strong>Studio Animasi Vethink</strong>, klip <strong>Pexels</strong>, logo <strong>Vethink.id</strong>, subtitle progresif, dan audio VO Anda ke satu berkas video.
                </p>
              </div>
            </section>
          </aside>
        </div>
      )}

      {/* TAB 3: QA CHECKLIST & CLAIM CONFIDENCE */}
      {activeTab === 'qa' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#101828]">
                  Pre-Publish QA Checklist
                </h2>
                <p className="text-xs text-[#667085]">
                  Verify framing, timing, watermark, and claim labeling before exporting to MP4.
                </p>
              </div>
              <span className="font-mono text-sm font-semibold text-[#101828] tabular-nums">
                {qaDoneCount} / {qaTotalCount}
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[#ECEEF2] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#166534] transition-all"
                style={{ width: `${(qaDoneCount / qaTotalCount) * 100}%` }}
              />
            </div>

            <div className="divide-y divide-[#ECEEF2]">
              {QA_CHECKLIST_ITEMS.map((item) => {
                const checked = labState.checkedQaIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleToggleQa(item.id)}
                    className="w-full py-3 flex items-start gap-3 text-left hover:bg-[#F9FAFB] -mx-2 px-2 rounded cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 h-5 w-5 rounded border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-[#166534] border-[#166534] text-white'
                          : 'border-[#D0D5DD] bg-white'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#667085]">{item.group}</p>
                      <p
                        className={`text-sm ${
                          checked ? 'line-through text-[#667085]' : 'text-[#101828]'
                        }`}
                      >
                        {item.text}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-5 rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#101828]">
                Claim Confidence Review
              </h2>
              <p className="text-xs text-[#667085]">
                Every fact or metric stated in &ldquo;{activeIdea?.title}&rdquo; tagged by data certainty.
              </p>
            </div>

            {activeIdea && (
              <div className="divide-y divide-[#ECEEF2]">
                {activeIdea.acts.map((act) => {
                  const color =
                    act.claimConfidence === 'High'
                      ? 'text-[#166534]'
                      : act.claimConfidence === 'Medium'
                      ? 'text-[#92400E]'
                      : 'text-[#991B1B]';
                  return (
                    <div key={act.key} className="py-3 space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-medium text-[#101828]">{act.label}</span>
                        <span className={`font-mono font-semibold ${color}`}>
                          [{act.claimConfidence} confidence]
                        </span>
                      </div>
                      <p className="text-xs text-[#475467] leading-relaxed">
                        {act.claimNote || 'No external caveat required for this framing statement.'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
