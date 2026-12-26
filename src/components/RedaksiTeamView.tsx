import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  FileText,
  LineChart,
  Loader2,
  Megaphone,
  Mic,
  PenTool,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  ChannelEvaluation,
  ChannelSummary,
  CreatorChannel,
} from '../types/studio';
import { analyzeChannelDeep } from '../lib/deepAnalysis';
import {
  auditScriptCompliance,
  diagnosePostRelease,
  ELEVENLABS_SETTINGS_LINE,
  evaluateDurationVeto,
  exportPostReleaseRow,
  FINISHING_EDITOR_CHECKLIST,
  formatStoryboardBlocksAsText,
  processPostReleaseMetrics,
  SUARAREELS_STUDIO_URL,
  SUARAREELS_VOICES,
  TARGETS,
  type DistributionPackage,
  type RawPostReleaseMetrics,
  type RedaksiDraft,
} from '../lib/vethinkPipeline';
import type { TransferredVoAudio } from '../lib/contentLab';

interface RedaksiTeamViewProps {
  channel: CreatorChannel;
  summary: ChannelSummary;
  evaluation: ChannelEvaluation;
  seedTopic?: string | null;
  onClearSeedTopic?: () => void;
  onSendToReelsLab: (draft: RedaksiDraft, voAudio?: TransferredVoAudio | null) => void;
}

type DivisionTab = 'kajian' | 'penulisan' | 'distribusi' | 'analitik';

interface PersistedRedaksiState {
  drafts: RedaksiDraft[];
  activeDraftId: string;
  distributionByDraft: Record<string, DistributionPackage>;
  checkedEditorIds: string[];
  postReleaseLogs: RawPostReleaseMetrics[];
}

function loadRedaksiState(storageKey: string): PersistedRedaksiState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedRedaksiState>;
      return {
        drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [],
        activeDraftId: typeof parsed.activeDraftId === 'string' ? parsed.activeDraftId : '',
        distributionByDraft:
          parsed.distributionByDraft && typeof parsed.distributionByDraft === 'object'
            ? parsed.distributionByDraft
            : {},
        checkedEditorIds: Array.isArray(parsed.checkedEditorIds) ? parsed.checkedEditorIds : [],
        postReleaseLogs: Array.isArray(parsed.postReleaseLogs) ? parsed.postReleaseLogs : [],
      };
    }
  } catch {
    // Fallback to clean state
  }
  return {
    drafts: [],
    activeDraftId: '',
    distributionByDraft: {},
    checkedEditorIds: [],
    postReleaseLogs: [],
  };
}

function parseOptionalNumber(input: string): number | null {
  const cleaned = input.trim().replace(',', '.');
  if (!cleaned || cleaned === '-') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function RedaksiTeamView({
  channel,
  summary,
  evaluation,
  seedTopic,
  onClearSeedTopic,
  onSendToReelsLab,
}: RedaksiTeamViewProps) {
  const storageKey = `frameward_redaksi_v1_${channel.id}`;
  const rawHandle = channel.handle?.trim() || '';
  const defaultHandle =
    !rawHandle || /^@?(chartdata|vethink(\.id)?)$/i.test(rawHandle)
      ? '@Vethink.id'
      : rawHandle;

  const deepReport = useMemo(
    () => analyzeChannelDeep(channel, evaluation, summary),
    [channel, evaluation, summary]
  );

  const [state, setState] = useState<PersistedRedaksiState>(() => loadRedaksiState(storageKey));
  const [activeTab, setActiveTab] = useState<DivisionTab>('kajian');
  const [topicInput, setTopicInput] = useState('');
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [generatingDist, setGeneratingDist] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Distribusi exact duration input
  const [exactDurationInput, setExactDurationInput] = useState('38.5');

  // SuaraReels Studio VO generator state
  const [voPresetId, setVoPresetId] = useState<string>(SUARAREELS_VOICES[0].id);
  const [voStyle, setVoStyle] = useState<string>(SUARAREELS_VOICES[0].defaultStyle);
  const [voLanguage, setVoLanguage] = useState<'id-ID' | 'auto' | 'en-US'>('id-ID');
  const [generatingVo, setGeneratingVo] = useState(false);
  const [voAudioByDraft, setVoAudioByDraft] = useState<
    Record<
      string,
      { url: string; dataUrl: string; mimeType: string; durationSec: number | null; voiceName: string; name: string }
    >
  >({});
  const voUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      voUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      voUrlsRef.current = [];
    };
  }, []);

  // Post-release raw metrics form
  const [logTitle, setLogTitle] = useState('');
  const [logDuration, setLogDuration] = useState('38.5');
  const [logViews, setLogViews] = useState('');
  const [logLikes, setLogLikes] = useState('');
  const [logComments, setLogComments] = useState('');
  const [logShares, setLogShares] = useState('');
  const [logSubs, setLogSubs] = useState('');
  const [logStayed, setLogStayed] = useState('');
  const [logCtr, setLogCtr] = useState('');
  const [logAvd, setLogAvd] = useState('');
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, state]);

  useEffect(() => {
    let active = true;
    fetch('/api/studio/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (active) setAiConfigured(Boolean(data?.configured));
      })
      .catch(() => {
        if (active) setAiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (seedTopic && seedTopic.trim()) {
      setTopicInput(seedTopic.trim());
      setActiveTab('kajian');
      onClearSeedTopic?.();
    }
  }, [seedTopic, onClearSeedTopic]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const activeDraft =
    state.drafts.find((d) => d.id === state.activeDraftId) ?? state.drafts[0] ?? null;

  const activeDist = activeDraft ? state.distributionByDraft[activeDraft.id] ?? null : null;
  const activeVoAudio = activeDraft ? voAudioByDraft[activeDraft.id] ?? null : null;
  const selectedVoPreset =
    SUARAREELS_VOICES.find((p) => p.id === voPresetId) ?? SUARAREELS_VOICES[0];

  const scriptAudit = useMemo(() => {
    if (!activeDraft) return null;
    return auditScriptCompliance(
      activeDraft.penulisan.voScriptElevenLabs,
      activeDraft.penulisan.hookVo,
      activeDraft.penulisan.hookOnScreen
    );
  }, [activeDraft]);

  const exactDurationNum = parseOptionalNumber(exactDurationInput) ?? 0;
  const exactDurationVeto = useMemo(
    () => evaluateDurationVeto(exactDurationNum),
    [exactDurationNum]
  );

  // Baseline derived from existing post-release logs (average of previous logs)
  const channelBaseline = useMemo(() => {
    const logs = state.postReleaseLogs;
    if (logs.length === 0) return undefined;
    const avg = (arr: Array<number | null>) => {
      const valid = arr.filter((v): v is number => v !== null && Number.isFinite(v));
      if (valid.length === 0) return null;
      return valid.reduce((s, n) => s + n, 0) / valid.length;
    };
    const processedList = logs.map((l) => processPostReleaseMetrics(l));
    return {
      views24h: avg(logs.map((l) => l.views24h)),
      retentionScorePct: avg(processedList.map((p) => p.retentionScorePct)),
      likeToViewPct: avg(processedList.map((p) => p.likeToViewPct)),
      subConversionPct: avg(processedList.map((p) => p.subConversionPct)),
      ctrPct: avg(logs.map((l) => l.ctrPct)),
    };
  }, [state.postReleaseLogs]);

  // Live preview of current form OR selected saved log
  const activeRawLog: RawPostReleaseMetrics | null = useMemo(() => {
    if (selectedLogId) {
      return state.postReleaseLogs.find((l) => l.id === selectedLogId) ?? null;
    }
    const views = parseOptionalNumber(logViews);
    if (views === null && !logTitle.trim()) return null;
    return {
      id: 'preview',
      title: logTitle.trim() || activeDraft?.topic || 'Draft Rilis Baru',
      recordedAt: new Date().toISOString().slice(0, 10),
      durationSec: parseOptionalNumber(logDuration),
      views24h: views,
      likes: parseOptionalNumber(logLikes),
      comments: parseOptionalNumber(logComments),
      shares: parseOptionalNumber(logShares),
      newSubscribers: parseOptionalNumber(logSubs),
      stayedToWatchPct: parseOptionalNumber(logStayed),
      ctrPct: parseOptionalNumber(logCtr),
      avgWatchSec: parseOptionalNumber(logAvd),
    };
  }, [
    selectedLogId,
    state.postReleaseLogs,
    logTitle,
    logDuration,
    logViews,
    logLikes,
    logComments,
    logShares,
    logSubs,
    logStayed,
    logCtr,
    logAvd,
    activeDraft,
  ]);

  const activeProcessed = useMemo(() => {
    if (!activeRawLog) return null;
    return processPostReleaseMetrics(activeRawLog, channelBaseline);
  }, [activeRawLog, channelBaseline]);

  const activeDiagnosis = useMemo(() => {
    if (!activeRawLog || !activeProcessed) return null;
    return diagnosePostRelease(activeRawLog, activeProcessed, channelBaseline?.views24h);
  }, [activeRawLog, activeProcessed, channelBaseline]);

  const copyText = (text: string, label: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => setNotice(`${label} disalin ke clipboard.`))
      .catch(() => setNotice(`Gagal menyalin ${label}.`));
  };

  const buildChannelContext = (): string => {
    const topBreakout = deepReport.outliers.find((o) => o.bucket === 'Breakout');
    const topFix = deepReport.outliers.find(
      (o) => o.bucket === 'Packaging Fix' || o.bucket === 'Retention Fix'
    );
    return [
      `Nama channel: ${channel.name} (${defaultHandle}), niche: ${channel.niche}.`,
      `Median CTR: ${deepReport.medianCtrPct.toFixed(1)}%, Median Retensi: ${deepReport.medianRetentionPct.toFixed(1)}%, Skor Kesehatan: ${evaluation.overallScore}/100.`,
      topBreakout
        ? `Video pemenang terakhir: "${topBreakout.video.title}" (${topBreakout.video.views.toLocaleString('en-US')} views).`
        : '',
      topFix
        ? `Video perlu diperbaiki (${topFix.bucket}): "${topFix.video.title}" (${topFix.reason}).`
        : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  const handleRunRedaksi = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanTopic = topicInput.trim();
    if (cleanTopic.length < 4) {
      setApiError('Masukkan ide/topik mentah minimal 4 karakter.');
      return;
    }

    setApiError(null);
    setGeneratingDraft(true);
    try {
      const res = await fetch('/api/studio/redaksi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cleanTopic,
          channelHandle: defaultHandle,
          channelContext: buildChannelContext(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiError(data?.error || 'Gagal menjalankan Tim Redaksi.');
        return;
      }

      const newDraft: RedaksiDraft = {
        id: `draft-${Date.now()}`,
        topic: cleanTopic,
        sourceChannelId: channel.id,
        createdAt: new Date().toISOString().slice(0, 10),
        producerNote: data.producerNote,
        yppOriginalityNote: data.yppOriginalityNote,
        partSplitAdvice: data.partSplitAdvice || null,
        estimatedDurationSec: Number(data.estimatedDurationSec) || 38,
        kajian: data.kajian,
        penulisan: data.penulisan,
      };

      setState((prev) => ({
        ...prev,
        drafts: [newDraft, ...prev.drafts],
        activeDraftId: newDraft.id,
      }));
      setExactDurationInput(String(newDraft.estimatedDurationSec));
      setLogTitle(newDraft.topic);
      setActiveTab('kajian');
      setNotice('Tim Redaksi selesai membedah ide & menyusun naskah 6 babak.');
    } catch {
      setApiError('Tidak dapat terhubung ke server Tim Redaksi.');
    } finally {
      setGeneratingDraft(false);
    }
  };

  const handleRunDistribusi = async () => {
    if (!activeDraft) return;
    if (exactDurationNum <= 0) {
      setApiError('Masukkan durasi eksak audio ElevenLabs dalam detik (contoh: 38.5).');
      return;
    }
    setApiError(null);
    setGeneratingDist(true);
    try {
      const res = await fetch('/api/studio/distribusi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: activeDraft.topic,
          channelHandle: defaultHandle,
          hookVo: activeDraft.penulisan.hookVo,
          visualAnalogy: activeDraft.kajian.visualAnalogy,
          voScript: activeDraft.penulisan.voScriptElevenLabs,
          exactDurationSec: exactDurationNum,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiError(data?.error || 'Gagal menyusun Paket Rilis Distribusi.');
        return;
      }

      setState((prev) => ({
        ...prev,
        distributionByDraft: {
          ...prev.distributionByDraft,
          [activeDraft.id]: data as DistributionPackage,
        },
      }));
      setNotice('Paket rilis CTR, caption, dan brief visual 3-detik siap digunakan.');
    } catch {
      setApiError('Tidak dapat terhubung ke server Divisi Distribusi.');
    } finally {
      setGeneratingDist(false);
    }
  };

  const handleUpdateVoScript = (nextScript: string) => {
    if (!activeDraft) return;
    setState((prev) => ({
      ...prev,
      drafts: prev.drafts.map((d) =>
        d.id === activeDraft.id
          ? { ...d, penulisan: { ...d.penulisan, voScriptElevenLabs: nextScript } }
          : d
      ),
    }));
  };

  const handleSelectVoPreset = (nextPresetId: string) => {
    setVoPresetId(nextPresetId);
    const preset = SUARAREELS_VOICES.find((p) => p.id === nextPresetId);
    if (preset) setVoStyle(preset.defaultStyle);
  };

  const handleGenerateVo = async () => {
    if (!activeDraft) return;
    const scriptText = activeDraft.penulisan.voScriptElevenLabs.trim();
    if (!scriptText) {
      setApiError('Naskah VO masih kosong.');
      return;
    }

    setApiError(null);
    setGeneratingVo(true);
    try {
      const res = await fetch('/api/studio/vo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: scriptText,
          voice: selectedVoPreset.voiceId,
          style: voStyle,
          language: voLanguage,
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        setApiError(data?.error || 'Gagal membuat VO lewat SuaraReels Studio.');
        return;
      }

      const mimeType = data.mimeType || 'audio/mpeg';
      const dataUrl = `data:${mimeType};base64,${data.audioBase64}`;
      const binaryStr = window.atob(data.audioBase64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i += 1) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      const url = URL.createObjectURL(blob);
      voUrlsRef.current.push(url);

      const durationSec = await new Promise<number | null>((resolve) => {
        const probe = new Audio();
        probe.preload = 'metadata';
        const done = (val: number | null) => {
          probe.onloadedmetadata = null;
          probe.onerror = null;
          resolve(val);
        };
        probe.onloadedmetadata = () => {
          done(
            Number.isFinite(probe.duration) && probe.duration > 0
              ? Number(probe.duration.toFixed(1))
              : null
          );
        };
        probe.onerror = () => done(null);
        probe.src = url;
      });

      const slug =
        activeDraft.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36) || 'vo-vethink';

      setVoAudioByDraft((prev) => ({
        ...prev,
        [activeDraft.id]: {
          url,
          dataUrl,
          mimeType,
          durationSec,
          voiceName: `${selectedVoPreset.name} (${selectedVoPreset.voiceId})`,
          name: `${slug}.mp3`,
        },
      }));

      if (durationSec !== null) {
        setExactDurationInput(String(durationSec));
        setLogDuration(String(durationSec));
        setNotice(
          `Audio VO dari SuaraReels Studio siap (${durationSec.toFixed(1)}s) & durasi otomatis disalin ke Distribusi.`
        );
      } else {
        setNotice('Audio VO dari SuaraReels Studio siap diputar dan diunduh.');
      }
    } catch {
      setApiError('Tidak dapat terhubung ke proxy SuaraReels Studio.');
    } finally {
      setGeneratingVo(false);
    }
  };

  const handleSavePostReleaseLog = (e: React.FormEvent) => {
    e.preventDefault();
    const views = parseOptionalNumber(logViews);
    if (!logTitle.trim() && !activeDraft?.topic) {
      setApiError('Isi judul video rilis terlebih dahulu.');
      return;
    }
    if (views === null) {
      setApiError('Minimal isi angka Views 24 jam untuk menyimpan evaluasi.');
      return;
    }
    setApiError(null);
    const entry: RawPostReleaseMetrics = {
      id: `log-${Date.now()}`,
      draftId: activeDraft?.id,
      title: logTitle.trim() || activeDraft?.topic || 'Rilis Tanpa Judul',
      recordedAt: new Date().toISOString().slice(0, 10),
      durationSec: parseOptionalNumber(logDuration),
      views24h: views,
      likes: parseOptionalNumber(logLikes),
      comments: parseOptionalNumber(logComments),
      shares: parseOptionalNumber(logShares),
      newSubscribers: parseOptionalNumber(logSubs),
      stayedToWatchPct: parseOptionalNumber(logStayed),
      ctrPct: parseOptionalNumber(logCtr),
      avgWatchSec: parseOptionalNumber(logAvd),
    };
    setState((prev) => ({
      ...prev,
      postReleaseLogs: [entry, ...prev.postReleaseLogs],
    }));
    setSelectedLogId(entry.id);
    setNotice(`Data performa "${entry.title}" disimpan ke log channel.`);
  };

  const handleDeleteLog = (id: string) => {
    setState((prev) => ({
      ...prev,
      postReleaseLogs: prev.postReleaseLogs.filter((l) => l.id !== id),
    }));
    if (selectedLogId === id) setSelectedLogId(null);
  };

  const handleDeleteDraft = (id: string) => {
    setState((prev) => {
      const next = prev.drafts.filter((d) => d.id !== id);
      return {
        ...prev,
        drafts: next,
        activeDraftId: prev.activeDraftId === id ? next[0]?.id ?? '' : prev.activeDraftId,
      };
    });
    setNotice('Draf dihapus.');
  };

  const toggleEditorCheck = (id: string) => {
    setState((prev) => ({
      ...prev,
      checkedEditorIds: prev.checkedEditorIds.includes(id)
        ? prev.checkedEditorIds.filter((x) => x !== id)
        : [...prev.checkedEditorIds, id],
    }));
  };

  const editorDoneCount = state.checkedEditorIds.length;
  const editorTotalCount = FINISHING_EDITOR_CHECKLIST.length;

  const diagnosticSeedIdeas = useMemo(() => {
    return deepReport.outliers.slice(0, 4).map((o) => ({
      label: `${o.bucket}: ${o.video.title}`,
      prompt:
        o.bucket === 'Breakout'
          ? `Sekuel sudut pandang baru dari "${o.video.title}" dengan taruhan emosional lebih tajam`
          : `Versi perbaikan (${o.bucket}) dari "${o.video.title}" agar retensi dan CTR melonjak`,
    }));
  }, [deepReport.outliers]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E4E7EC] pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#101828]">
            Tim Redaksi @vethink
          </h1>
          <p className="text-sm text-[#475467]">
            Alur produksi perusahaan media ramping: diagnostik channel → kajian &amp; veto durasi → naskah ElevenLabs → paket rilis → evaluasi pasca-rilis.
          </p>
        </div>

        <div className="text-xs text-[#667085] flex items-center gap-2 shrink-0">
          <Users className="h-3.5 w-3.5 text-[#C42B27]" aria-hidden="true" />
          <span>{aiConfigured ? 'Tim Redaksi Aktif · YPP 1 Feb 2027' : 'Standar YPP 1 Feb 2027'}</span>
        </div>
      </div>

      {/* Organigram / Division Handoff Pipeline */}
      <nav
        aria-label="Alur divisi vethink-konten"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2"
      >
        {(
          [
            {
              id: 'kajian',
              step: 'Divisi Kajian',
              role: 'Kepala Redaksi · Riset & Veto',
              icon: Sparkles,
              status: activeDraft ? 'Siap' : 'Menunggu topik',
            },
            {
              id: 'penulisan',
              step: 'Divisi Penulisan',
              role: 'Scriptwriter · Hook & VO',
              icon: PenTool,
              status: activeDraft ? `${scriptAudit?.wordCount ?? 0} kata` : 'Belum ada draf',
            },
            {
              id: 'distribusi',
              step: 'Divisi Distribusi',
              role: 'CTR · Caption · Brief 3s',
              icon: Megaphone,
              status: activeDist ? 'Paket siap' : `${editorDoneCount}/${editorTotalCount} QC`,
            },
            {
              id: 'analitik',
              step: 'Pengolah Data',
              role: 'Metrics · Performance Analyst',
              icon: LineChart,
              status: `${state.postReleaseLogs.length} rilis tercatat`,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`rounded-lg border p-3.5 text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                active
                  ? 'border-[#101828] bg-white shadow-xs'
                  : 'border-[#E4E7EC] bg-white hover:border-[#D0D5DD]'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`text-xs font-semibold flex items-center gap-1.5 ${
                    active ? 'text-[#C42B27]' : 'text-[#101828]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.step}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#667085] truncate">{item.role}</p>
                <p className="mt-1.5 font-mono text-[11px] text-[#344054] tabular-nums">
                  {item.status}
                </p>
              </div>
              <ArrowRight
                className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                  active ? 'text-[#C42B27]' : 'text-[#CBD5E1]'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </nav>

      {/* Active Draft Selector Bar (when drafts exist) */}
      {state.drafts.length > 0 && (activeTab === 'kajian' || activeTab === 'penulisan' || activeTab === 'distribusi') && (
        <div className="rounded-md border border-[#E4E7EC] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-[#667085] whitespace-nowrap shrink-0">Proyek aktif:</span>
            <select
              aria-label="Pilih proyek naskah aktif"
              value={activeDraft?.id ?? ''}
              onChange={(e) => {
                const nextId = e.target.value;
                setState((prev) => ({ ...prev, activeDraftId: nextId }));
                const chosen = state.drafts.find((d) => d.id === nextId);
                if (chosen) {
                  setExactDurationInput(String(chosen.estimatedDurationSec));
                  setLogTitle(chosen.topic);
                }
              }}
              className="min-w-0 flex-1 max-w-md rounded border border-[#D0D5DD] bg-white px-2.5 py-1 text-xs font-medium text-[#101828]"
            >
              {state.drafts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.topic} ({d.createdAt})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeDraft && (
              <button
                type="button"
                onClick={() =>
                  onSendToReelsLab(
                    activeDraft,
                    activeVoAudio
                      ? {
                          url: activeVoAudio.dataUrl,
                          dataUrl: activeVoAudio.dataUrl,
                          mimeType: activeVoAudio.mimeType,
                          name: activeVoAudio.name,
                          durationSec: activeVoAudio.durationSec,
                          voiceName: activeVoAudio.voiceName,
                        }
                      : null
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer whitespace-nowrap"
              >
                <Clapperboard className="h-3.5 w-3.5 text-[#C42B27]" aria-hidden="true" />
                {activeVoAudio ? 'Transfer VO ke Reels Lab' : 'Preview 360×640'}
              </button>
            )}
            {activeDraft && (
              <button
                type="button"
                onClick={() => handleDeleteDraft(activeDraft.id)}
                aria-label="Hapus draf aktif"
                className="p-1.5 rounded text-[#98A2B3] hover:bg-[#FEE4E2] hover:text-[#991B1B] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Alerts */}
      {apiError && (
        <div
          role="alert"
          className="rounded-md border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-xs text-[#912018] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{apiError}</span>
          </div>
          <button
            type="button"
            onClick={() => setApiError(null)}
            className="text-[#912018] font-medium hover:underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-md border border-[#E4E7EC] bg-[#101828] px-4 py-2.5 text-xs font-medium text-white flex items-center justify-between gap-2"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[#CBD5E1] hover:text-white cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* DIVISION 1: DIVISI KAJIAN & KEPALA REDAKSI */}
      {activeTab === 'kajian' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#101828]">
                Brief dari Direktur Kreatif
              </h2>
              <p className="text-xs text-[#667085]">
                Masukkan topik mentah atau ambil langsung dari hasil diagnostik channel {channel.name}.
              </p>
            </div>

            <form onSubmit={handleRunRedaksi} className="space-y-3">
              <div>
                <label htmlFor="redaksi-topic" className="block text-xs font-medium text-[#344054] mb-1">
                  Topik / Perintah Mentah (/fyp4)
                </label>
                <textarea
                  id="redaksi-topic"
                  rows={3}
                  value={topicInput}
                  onChange={(e) => setTopicInput(e.target.value)}
                  placeholder="Contoh: kenapa kucing panik saat mendengar suara petir dan kesalahan umum pemilik"
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
                />
              </div>

              <button
                type="submit"
                disabled={generatingDraft}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#C42B27] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#A8231F] disabled:opacity-60 cursor-pointer"
              >
                {generatingDraft ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Tim Redaksi sedang membedah &amp; menulis…
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    Jalankan Kajian &amp; Tulis Naskah
                  </>
                )}
              </button>
            </form>

            {diagnosticSeedIdeas.length > 0 && (
              <div className="pt-4 border-t border-[#ECEEF2] space-y-2">
                <p className="text-[11px] font-medium text-[#667085]">
                  Ambil dari Diagnostik YouTube Channel ({channel.name}):
                </p>
                <div className="space-y-1.5">
                  {diagnosticSeedIdeas.map((seed) => (
                    <button
                      key={seed.label}
                      type="button"
                      onClick={() => setTopicInput(seed.prompt)}
                      className="w-full text-left rounded-md border border-[#E4E7EC] px-3 py-2 text-xs text-[#344054] hover:border-[#101828] hover:bg-[#F9FAFB] transition-colors cursor-pointer"
                    >
                      <span className="line-clamp-1 font-medium text-[#101828]">{seed.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#ECEEF2] text-[11px] text-[#667085] space-y-1">
              <p>
                <span className="font-semibold text-[#101828]">Standar Tim:</span> Normal 30–42 dtk · Optimal 35–42 dtk · Maks 45 dtk (~112 kata).
              </p>
              <p>
                <span className="font-semibold text-[#991B1B]">Veto Keras:</span> Dilarang ultra-short &lt;25 detik maupun naskah &gt;45 detik.
              </p>
            </div>
          </section>

          <section className="lg:col-span-7 space-y-4">
            {!activeDraft ? (
              <div className="rounded-lg border border-[#E4E7EC] bg-white p-10 text-center space-y-2">
                <Users className="h-8 w-8 text-[#CBD5E1] mx-auto" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-[#101828]">
                  Belum ada brief yang diproses
                </h3>
                <p className="text-xs text-[#667085] max-w-md mx-auto">
                  Masukkan topik di sebelah kiri atau pilih salah satu outlier dari diagnostik channel untuk menjalankan serah terima Kepala Redaksi → Divisi Kajian → Divisi Penulisan.
                </p>
              </div>
            ) : (
              <>
                {/* Kepala Redaksi Card */}
                <article className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-[#101828]">
                      Kepala Redaksi / Producer
                    </h2>
                    <span className="font-mono text-xs font-medium text-[#101828] tabular-nums">
                      Estimasi ~{scriptAudit?.estimatedSec ?? activeDraft.estimatedDurationSec} dtk
                    </span>
                  </div>
                  <p className="text-sm text-[#344054] leading-relaxed">
                    {activeDraft.producerNote}
                  </p>
                  <p className="text-xs text-[#475467] pt-2 border-t border-[#ECEEF2]">
                    <span className="font-semibold text-[#101828]">Orisinalitas YPP 1 Feb 2027:</span>{' '}
                    {activeDraft.yppOriginalityNote}
                  </p>
                  {activeDraft.partSplitAdvice && (
                    <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E] flex items-start gap-2">
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        <strong>Saran Pemecahan Seri:</strong> {activeDraft.partSplitAdvice}
                      </span>
                    </div>
                  )}
                </article>

                {/* Divisi Kajian Validation Card */}
                <article className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-[#101828]">
                      Divisi Kajian — Validasi Angle &amp; Alasan Share
                    </h2>
                    <span
                      className={`text-xs font-semibold ${
                        activeDraft.kajian.shareTriggerPassed
                          ? 'text-[#166534]'
                          : 'text-[#991B1B]'
                      }`}
                    >
                      {activeDraft.kajian.shareTriggerPassed
                        ? 'Lulus Uji Alasan Share'
                        : 'Perlu Revisi Angle'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1">
                      <p className="font-medium text-[#667085]">Angle Unik (Anti-AI Generik)</p>
                      <p className="text-sm text-[#101828] leading-relaxed">
                        {activeDraft.kajian.uniqueAngle}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-medium text-[#667085]">Uji &ldquo;Alasan Share&rdquo; (Dikirim ke siapa?)</p>
                      <p className="text-sm text-[#101828] leading-relaxed">
                        {activeDraft.kajian.shareTarget}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-medium text-[#667085]">Hybrid Formula — Fakta Sains</p>
                      <p className="text-[#344054] leading-relaxed">
                        {activeDraft.kajian.scienceFact}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-medium text-[#667085]">Hybrid Formula — Taruhan Emosional</p>
                      <p className="text-[#344054] leading-relaxed">
                        {activeDraft.kajian.emotionalStake}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#ECEEF2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs">
                      <span className="font-medium text-[#667085]">1 Analogi Visual Utama:</span>{' '}
                      <span className="font-medium text-[#101828]">
                        {activeDraft.kajian.visualAnalogy}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('penulisan')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#101828] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D2939] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Lanjut ke Divisi Penulisan
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              </>
            )}
          </section>
        </div>
      )}

      {/* DIVISION 2: DIVISI PENULISAN & COPYWRITING */}
      {activeTab === 'penulisan' && (
        !activeDraft || !scriptAudit ? (
          <div className="rounded-lg border border-[#E4E7EC] bg-white p-10 text-center space-y-2">
            <PenTool className="h-8 w-8 text-[#CBD5E1] mx-auto" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#101828]">
              Belum ada draf dari Divisi Kajian
            </h2>
            <p className="text-xs text-[#667085]">
              Jalankan brief di Divisi Kajian terlebih dahulu untuk mendapatkan naskah VO ElevenLabs &amp; storyboard 6 babak bernomor.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('kajian')}
              className="mt-2 rounded-md bg-[#101828] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D2939] cursor-pointer"
            >
              Ke Divisi Kajian
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Numbered 6-Act Storyboard (NO Markdown table!) */}
            <div className="lg:col-span-7 space-y-5">
              {/* Hook 3 Lapis + 2 Alternatif */}
              <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3">
                <h2 className="font-display text-base font-semibold text-[#101828]">
                  Hook 3 Lapis (00:00–00:03 · Mute-Proof)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-md bg-[#F9FAFB] border border-[#ECEEF2] p-3">
                    <p className="text-[#667085] mb-1">Audio Hook VO ({scriptAudit.hookWordCount} kata)</p>
                    <p className="font-medium text-[#101828] leading-snug">
                      {activeDraft.penulisan.hookVo}
                    </p>
                  </div>
                  <div className="rounded-md bg-[#F9FAFB] border border-[#ECEEF2] p-3">
                    <p className="text-[#667085] mb-1">Teks Layar ({scriptAudit.onScreenHookWordCount} kata)</p>
                    <p className="font-display font-bold text-[#C42B27] tracking-tight">
                      {activeDraft.penulisan.hookOnScreen}
                    </p>
                  </div>
                  <div className="rounded-md bg-[#F9FAFB] border border-[#ECEEF2] p-3">
                    <p className="text-[#667085] mb-1">Visual Pattern Interrupt</p>
                    <p className="text-[#344054] leading-snug">
                      {activeDraft.penulisan.hookVisualInterrupt}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#ECEEF2] space-y-1.5 text-xs">
                  <p className="font-medium text-[#667085]">2 Alternatif Hook 3 Detik (Clickbait Jujur / Kontra-Intuitif):</p>
                  <ol className="list-decimal list-inside space-y-1 text-[#344054]">
                    {activeDraft.penulisan.altHooks.map((alt, i) => (
                      <li key={i}>{alt}</li>
                    ))}
                  </ol>
                </div>
              </section>

              {/* Storyboard 6 Babak — Numbered Blocks (NEVER table!) */}
              <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#101828]">
                      Storyboard 6 Babak (Format Blok HP)
                    </h2>
                    <p className="text-xs text-[#667085]">
                      Formula 3 Tahap · Anti-Drop Detik 10–22 · Pergeseran visual tiap ~3 detik.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(formatStoryboardBlocksAsText(activeDraft), 'Storyboard')}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Salin Blok
                  </button>
                </div>

                <ol className="space-y-3">
                  {activeDraft.penulisan.storyboardActs.map((act) => (
                    <li
                      key={act.actNumber}
                      className="rounded-md border border-[#ECEEF2] bg-[#F9FAFB] p-4 space-y-1.5 text-xs"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-display text-sm font-semibold text-[#101828]">
                          {act.actNumber}. {act.stage} — {act.title}
                        </p>
                        <span className="font-mono text-[11px] text-[#C42B27] font-medium tabular-nums">
                          {act.timeRange}
                        </span>
                      </div>
                      <p className="text-[#344054] leading-relaxed">
                        <span className="font-semibold text-[#101828]">Visual:</span>{' '}
                        {act.visualDirection}
                      </p>
                      <p className="text-[#344054] leading-relaxed">
                        <span className="font-semibold text-[#101828]">Inti VO:</span>{' '}
                        &ldquo;{act.keyLine}&rdquo;
                      </p>
                      <p className="text-[#667085]">
                        <span className="font-medium">Tempo/SFX:</span> {act.audioNotes}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            {/* Right: ElevenLabs VO Script + Live Veto Guardrail Checker */}
            <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
              <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-[#101828]">
                    Naskah VO ElevenLabs
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(activeDraft.penulisan.voScriptElevenLabs, 'Naskah VO ElevenLabs')
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-[#101828] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D2939] cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Salin Naskah
                  </button>
                </div>

                <textarea
                  aria-label="Naskah VO ElevenLabs siap tempel"
                  rows={10}
                  value={activeDraft.penulisan.voScriptElevenLabs}
                  onChange={(e) => handleUpdateVoScript(e.target.value)}
                  className="w-full rounded-md border border-[#D0D5DD] bg-[#101828] text-[#F9FAFB] font-mono text-xs leading-relaxed p-3.5 focus:outline-none focus:ring-2 focus:ring-[#C42B27]/40"
                />

                <p className="font-mono text-[11px] text-[#344054] bg-[#F9FAFB] border border-[#ECEEF2] rounded px-3 py-2">
                  {ELEVENLABS_SETTINGS_LINE}
                </p>

                {/* Live Veto & Guardrail Audit */}
                <div className="pt-2 border-t border-[#ECEEF2] space-y-2 text-xs">
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="font-sans text-[#667085]">Panjang naskah (target 85–105 kata)</span>
                    <span
                      className={`font-semibold ${
                        scriptAudit.durationStatus === 'OPTIMAL'
                          ? 'text-[#166534]'
                          : scriptAudit.durationStatus === 'SAFE'
                          ? 'text-[#92400E]'
                          : 'text-[#991B1B]'
                      }`}
                    >
                      {scriptAudit.wordCount} kata · ~{scriptAudit.estimatedSec}s
                    </span>
                  </div>

                  {scriptAudit.vetoReason && (
                    <p className="rounded border border-[#FECDCA] bg-[#FEF3F2] px-2.5 py-2 text-[11px] text-[#912018]">
                      {scriptAudit.vetoReason}
                    </p>
                  )}

                  <ul className="space-y-1 text-[11px]">
                    <li className="flex items-center gap-2">
                      {scriptAudit.hookHasBannedPhrase ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-[#991B1B] shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#166534] shrink-0" />
                      )}
                      <span>
                        {scriptAudit.hookHasBannedPhrase
                          ? `Terdeteksi frase basa-basi: "${scriptAudit.hookHasBannedPhrase}"`
                          : 'Zero warm-up hook lolos (tanpa frase klise)'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      {scriptAudit.hasRawDigits ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-[#92400E] shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#166534] shrink-0" />
                      )}
                      <span>
                        {scriptAudit.hasRawDigits
                          ? 'Masih ada angka digit (0–9) — eja menjadi huruf untuk ElevenLabs'
                          : 'Semua angka & satuan sudah dieja huruf'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      {scriptAudit.hasBreakTags ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#166534] shrink-0" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-[#92400E] shrink-0" />
                      )}
                      <span>
                        {scriptAudit.hasBreakTags
                          ? 'Tag jeda <break time="0.15s" /> terpasang'
                          : 'Tag jeda <break time="0.15s" /> belum ditemukan'}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      {scriptAudit.ctaBeforeLoop ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#166534] shrink-0" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-[#92400E] shrink-0" />
                      )}
                      <span>
                        {scriptAudit.ctaBeforeLoop
                          ? 'CTA berada sebelum kalimat seamless loop'
                          : 'Pastikan "Follow dan serap semua ilmunya!" ditaruh sebelum loop bridge'}
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="pt-3 border-t border-[#ECEEF2] space-y-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('distribusi')}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#C42B27] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#A8231F] cursor-pointer"
                  >
                    Lanjut ke Divisi Distribusi (Setor Durasi VO)
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToReelsLab(
                        activeDraft,
                        activeVoAudio
                          ? {
                              url: activeVoAudio.dataUrl,
                              dataUrl: activeVoAudio.dataUrl,
                              mimeType: activeVoAudio.mimeType,
                              name: activeVoAudio.name,
                              durationSec: activeVoAudio.durationSec,
                              voiceName: activeVoAudio.voiceName,
                            }
                          : null
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-[#D0D5DD] bg-white px-3.5 py-2 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer"
                  >
                    <Clapperboard className="h-3.5 w-3.5 text-[#C42B27]" aria-hidden="true" />
                    {activeVoAudio
                      ? 'Transfer VO & Naskah ke Content & Reels Lab'
                      : 'Kirim ke Content & Reels Lab (360×640)'}
                  </button>
                </div>

                <p className="text-[11px] text-[#667085] leading-relaxed">
                  Outro default memakai identitas <strong className="text-[#101828]">{defaultHandle}</strong>. Anda bisa langsung generate VO lewat SuaraReels Studio di bawah ini atau salin naskah ke ElevenLabs eksternal.
                </p>
              </section>

              {/* SuaraReels Studio Direct VO Generator */}
              <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#101828] flex items-center gap-1.5">
                      <Mic className="h-4 w-4 text-[#C42B27]" aria-hidden="true" />
                      SuaraReels Studio (VO Langsung)
                    </h3>
                    <p className="text-[11px] text-[#667085]">
                      Terhubung ke suarareels-studio.ai.studio — otomatis membersihkan tag &lt;break&gt; &amp; membaca durasi eksak MP3.
                    </p>
                  </div>
                  <a
                    href={SUARAREELS_STUDIO_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#475467] hover:text-[#101828] whitespace-nowrap shrink-0"
                    title="Buka SuaraReels Studio"
                  >
                    Buka Studio
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label htmlFor="vo-preset" className="block text-[11px] font-medium text-[#344054] mb-1">
                      Karakter Suara
                    </label>
                    <select
                      id="vo-preset"
                      value={voPresetId}
                      onChange={(e) => handleSelectVoPreset(e.target.value)}
                      className="w-full rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#101828]"
                    >
                      {SUARAREELS_VOICES.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.name} — {preset.character}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="vo-lang" className="block text-[11px] font-medium text-[#344054] mb-1">
                      Bahasa
                    </label>
                    <select
                      id="vo-lang"
                      value={voLanguage}
                      onChange={(e) => setVoLanguage(e.target.value as 'id-ID' | 'auto' | 'en-US')}
                      className="w-full rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#101828]"
                    >
                      <option value="id-ID">Bahasa Indonesia (id-ID)</option>
                      <option value="auto">Otomatis</option>
                      <option value="en-US">English (en-US)</option>
                    </select>
                  </div>
                </div>

                <div className="text-xs">
                  <label htmlFor="vo-style" className="block text-[11px] font-medium text-[#344054] mb-1">
                    Gaya / Intonasi Bicara
                  </label>
                  <input
                    id="vo-style"
                    type="text"
                    value={voStyle}
                    onChange={(e) => setVoStyle(e.target.value)}
                    placeholder="Contoh: Hangat, tegas, tempo lincah"
                    className="w-full rounded-md border border-[#D0D5DD] px-2.5 py-1.5 text-xs text-[#101828]"
                  />
                </div>

                <button
                  type="button"
                  disabled={generatingVo}
                  onClick={handleGenerateVo}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#101828] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D2939] disabled:opacity-60 cursor-pointer"
                >
                  {generatingVo ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Membuat audio di SuaraReels Studio…
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {activeVoAudio ? 'Buat Ulang Audio VO' : 'Generate Audio VO (MP3)'}
                    </>
                  )}
                </button>

                {activeVoAudio && (
                  <div className="rounded-md border border-[#E4E7EC] bg-[#F9FAFB] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-[#101828]">{activeVoAudio.voiceName}</span>
                      {activeVoAudio.durationSec !== null && (
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            evaluateDurationVeto(activeVoAudio.durationSec).status === 'OPTIMAL'
                              ? 'text-[#166534]'
                              : evaluateDurationVeto(activeVoAudio.durationSec).status === 'SAFE'
                              ? 'text-[#92400E]'
                              : 'text-[#991B1B]'
                          }`}
                        >
                          {activeVoAudio.durationSec.toFixed(1)}s ·{' '}
                          {evaluateDurationVeto(activeVoAudio.durationSec).status}
                        </span>
                      )}
                    </div>

                    <audio controls src={activeVoAudio.url} className="w-full h-9" />

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={activeVoAudio.url}
                        download={activeVoAudio.name}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#101828] hover:bg-[#F2F4F7]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Unduh MP3
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          onSendToReelsLab(activeDraft, {
                            url: activeVoAudio.dataUrl,
                            dataUrl: activeVoAudio.dataUrl,
                            mimeType: activeVoAudio.mimeType,
                            name: activeVoAudio.name,
                            durationSec: activeVoAudio.durationSec,
                            voiceName: activeVoAudio.voiceName,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#101828] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1D2939] cursor-pointer"
                      >
                        <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                        Transfer ke Reels Lab
                      </button>
                      {activeVoAudio.durationSec !== null && (
                        <button
                          type="button"
                          onClick={() => {
                            setExactDurationInput(String(activeVoAudio.durationSec));
                            setLogDuration(String(activeVoAudio.durationSec));
                            setActiveTab('distribusi');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#C42B27] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#A8231F] cursor-pointer"
                        >
                          Pakai {activeVoAudio.durationSec.toFixed(1)}s di Distribusi
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>
            </aside>
          </div>
        )
      )}

      {/* DIVISION 3: DIVISI DISTRIBUSI & ANALITIK — PAKET RILIS */}
      {activeTab === 'distribusi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-5">
            <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#101828]">
                  Paket Rilis CTR, Caption &amp; Brief Visual 3-Detik
                </h2>
                <p className="text-xs text-[#667085]">
                  Masukkan durasi eksak MP3/WAV hasil SuaraReels Studio atau ElevenLabs agar prompt visual &amp; audit veto durasi presisi.
                </p>
              </div>

              {!activeDraft ? (
                <p className="text-xs text-[#667085] py-4">
                  Buat draf terlebih dahulu di <strong>Divisi Kajian</strong> sebelum menyusun paket distribusi.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="flex-1">
                      <label htmlFor="exact-vo-duration" className="block text-xs font-medium text-[#344054] mb-1">
                        Durasi Eksak Audio ElevenLabs (detik)
                      </label>
                      <input
                        id="exact-vo-duration"
                        type="number"
                        step="0.1"
                        min="5"
                        max="120"
                        value={exactDurationInput}
                        onChange={(e) => setExactDurationInput(e.target.value)}
                        className="w-full rounded-md border border-[#D0D5DD] px-3 py-2 text-sm font-mono tabular-nums text-[#101828]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={generatingDist}
                      onClick={handleRunDistribusi}
                      className="inline-flex items-center justify-center gap-2 rounded-md bg-[#C42B27] px-4 py-2 text-xs font-medium text-white hover:bg-[#A8231F] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {generatingDist ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Menyusun Paket Rilis…
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          {activeDist ? 'Perbarui Paket Rilis' : 'Susun Paket Rilis'}
                        </>
                      )}
                    </button>
                  </div>

                  {exactDurationVeto.reason ? (
                    <div className="rounded-md border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-xs text-[#912018] flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{exactDurationVeto.reason}</span>
                    </div>
                  ) : (
                    <p className="text-xs text-[#166534] font-medium">
                      Lolos Veto Durasi: {exactDurationNum.toFixed(1)}s ({exactDurationVeto.status === 'OPTIMAL' ? 'zona optimal 35–42s' : 'zona aman 30–45s'}).
                    </p>
                  )}
                </div>
              )}
            </section>

            {activeDist && (
              <>
                {/* CTR & Thumbnail Specialist */}
                <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#101828]">
                      CTR &amp; Thumbnail Specialist — Judul Cover Open-Loop
                    </h3>
                    <p className="text-xs text-[#667085]">{activeDist.durationAuditNote}</p>
                  </div>
                  <ol className="space-y-2.5">
                    {activeDist.coverTitles.map((item, i) => (
                      <li
                        key={i}
                        className="rounded-md border border-[#ECEEF2] bg-[#F9FAFB] p-3 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-display text-sm font-semibold text-[#101828]">
                            {i + 1}. {item.title}
                          </p>
                          <p className="text-xs text-[#667085] mt-0.5">{item.angleNote}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(item.title, 'Judul cover')}
                          className="p-1.5 rounded text-[#667085] hover:text-[#101828] hover:bg-white cursor-pointer shrink-0"
                          aria-label={`Salin judul cover ${i + 1}`}
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ol>
                  <div className="pt-3 border-t border-[#ECEEF2] text-xs">
                    <p className="font-medium text-[#667085] mb-1">Arahan Visual Thumbnail</p>
                    <p className="text-[#101828] leading-relaxed">{activeDist.thumbnailBrief}</p>
                  </div>
                </section>

                {/* Caption Final */}
                <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-[#101828]">
                      Caption Final Siap Unggah
                    </h3>
                    <button
                      type="button"
                      onClick={() => copyText(activeDist.captionFinal, 'Caption')}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D0D5DD] px-2.5 py-1 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Salin Caption
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-[#344054] leading-relaxed rounded-md border border-[#ECEEF2] bg-[#F9FAFB] p-3.5">
                    {activeDist.captionFinal}
                  </pre>
                </section>

                {/* Brief Visual 3-detik */}
                <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-[#101828]">
                      Brief Prompt Visual (~3 Detik / Adegan)
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          activeDist.visualBriefs
                            .map((b, i) => `${i + 1}. [${b.timeRange}] ${b.prompt}\n   Catatan: ${b.note}`)
                            .join('\n\n'),
                          'Brief visual'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#D0D5DD] px-2.5 py-1 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      Salin Semua
                    </button>
                  </div>
                  <ol className="space-y-2.5">
                    {activeDist.visualBriefs.map((b, i) => (
                      <li
                        key={i}
                        className="rounded-md border border-[#ECEEF2] bg-[#F9FAFB] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[#C42B27] tabular-nums">
                            {i + 1}. {b.timeRange}
                          </span>
                          <span className="text-[11px] text-[#667085]">{b.note}</span>
                        </div>
                        <p className="font-mono text-[11px] text-[#101828] leading-relaxed">
                          {b.prompt}
                        </p>
                      </li>
                    ))}
                  </ol>
                </section>
              </>
            )}
          </div>

          {/* Right: Checklist Finishing Editor */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#101828]">
                    Checklist Finishing Editor
                  </h2>
                  <p className="text-[11px] text-[#667085]">
                    CapCut / Premiere / aplikasi eksternal sebelum unggah.
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#101828] tabular-nums">
                  {editorDoneCount}/{editorTotalCount}
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[#ECEEF2] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#166534] transition-all"
                  style={{ width: `${(editorDoneCount / editorTotalCount) * 100}%` }}
                />
              </div>

              <div className="divide-y divide-[#ECEEF2]">
                {FINISHING_EDITOR_CHECKLIST.map((item) => {
                  const checked = state.checkedEditorIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleEditorCheck(item.id)}
                      className="w-full py-2.5 flex items-start gap-2.5 text-left hover:bg-[#F9FAFB] -mx-2 px-2 rounded cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#166534] border-[#166534] text-white'
                            : 'border-[#D0D5DD] bg-white'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" aria-hidden="true" />}
                      </span>
                      <span
                        className={`text-xs leading-snug ${
                          checked ? 'line-through text-[#667085]' : 'text-[#101828]'
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('analitik')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#101828] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D2939] cursor-pointer"
              >
                Sudah Tayang → Setor Data Performa
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </section>
          </aside>
        </div>
      )}

      {/* DIVISION 4: DATA & METRICS PROCESSOR + PERFORMANCE ANALYST */}
      {activeTab === 'analitik' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Raw Data Input Form + Saved History */}
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={handleSavePostReleaseLog}
              className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-3"
              noValidate
            >
              <div>
                <h2 className="font-display text-lg font-semibold text-[#101828]">
                  Data &amp; Metrics Processor
                </h2>
                <p className="text-xs text-[#667085]">
                  Masukkan angka mentah pasca-rilis. Biarkan kosong atau isi <code>-</code> jika data belum keluar dari YouTube Studio (24–48 jam).
                </p>
              </div>

              <div>
                <label htmlFor="log-title" className="block text-[11px] font-medium text-[#344054] mb-1">
                  Judul Video Rilis
                </label>
                <input
                  id="log-title"
                  type="text"
                  value={logTitle}
                  onChange={(e) => {
                    setSelectedLogId(null);
                    setLogTitle(e.target.value);
                  }}
                  placeholder={activeDraft?.topic || 'Mis. Bukan Anak Ayam, Terus Apa?'}
                  className="w-full rounded-md border border-[#D0D5DD] px-3 py-1.5 text-xs text-[#101828]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label htmlFor="log-duration" className="block text-[11px] text-[#667085] mb-1">
                    Durasi (dtk)
                  </label>
                  <input
                    id="log-duration"
                    type="text"
                    value={logDuration}
                    onChange={(e) => {
                      setSelectedLogId(null);
                      setLogDuration(e.target.value);
                    }}
                    placeholder="38.5"
                    className="w-full rounded border border-[#D0D5DD] px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="log-views" className="block text-[11px] text-[#667085] mb-1">
                    Views 24 jam
                  </label>
                  <input
                    id="log-views"
                    type="text"
                    value={logViews}
                    onChange={(e) => {
                      setSelectedLogId(null);
                      setLogViews(e.target.value);
                    }}
                    placeholder="1000"
                    className="w-full rounded border border-[#D0D5DD] px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="log-likes" className="block text-[11px] text-[#667085] mb-1">
                    Like
                  </label>
                  <input
                    id="log-likes"
                    type="text"
                    value={logLikes}
                    onChange={(e) => {
                      setSelectedLogId(null);
                      setLogLikes(e.target.value);
                    }}
                    placeholder="-"
                    className="w-full rounded border border-[#D0D5DD] px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="log-comments" className="block text-[11px] text-[#667085] mb-1">
                    Komentar
                  </label>
                  <input
                    id="log-comments"
                    type="text"
                    value={logComments}
                    onChange={(e) => {
                      setSelectedLogId(null);
                      setLogComments(e.target.value);
                    }}
                    placeholder="-"
                    className="w-full rounded border border-[#D0D5DD] px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="log-shares" className="block text-[11px] text-[#667085] mb-1">
                    Share
                  </label>
                  <input
                    id="log-shares"
                    type="text"
                    value={logShares}
                    onChange={(e) => {
                      setSelectedLogId(null);
                      setLogShares(e.target.value);
                    }}
                    placeholder="-"
                    className="w-full rounded border border-[#D0D5DD] px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="log-subs" className="block text-[11px] text-[#667085] mb-1">
                    Subscribe Baru
                  </label>
                  <input
                    id="log-subs"
                    type="text"
                    value={logSubs}
                    onChange={(e) => {
                      setSelectedLogId(null);
                      setLogSubs(e.target.value);
                    }}
                    placeholder="-"
                    className="w-full rounded border border-[#D0D5DD] px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="log-stayed" className="block text-[11px] text-[#667085] mb-1">
                    Stayed to Watch (%)
                  </label>
                  <input
                    id="log-stayed"
                    type="text"
                    value={logStayed}
                    onChange={(e) => {
                      setSelectedLogId(null);
                      setLogStayed(e.target.value);
                    }}
                    placeholder="68"
                    className="w-full rounded border border-[#D0D5DD] px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="log-ctr" className="block text-[11px] text-[#667085] mb-1">
                    CTR Cover (%)
                  </label>
                  <input
                    id="log-ctr"
                    type="text"
                    value={logCtr}
                    onChange={(e) => {
                      setSelectedLogId(null);
                      setLogCtr(e.target.value);
                    }}
                    placeholder="12.5"
                    className="w-full rounded border border-[#D0D5DD] px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </div>
                <div className="col-span-2">
                  <label htmlFor="log-avd" className="block text-[11px] text-[#667085] mb-1">
                    Rata-rata Durasi Tonton / AVD (detik)
                  </label>
                  <input
                    id="log-avd"
                    type="text"
                    value={logAvd}
                    onChange={(e) => {
                      setSelectedLogId(null);
                      setLogAvd(e.target.value);
                    }}
                    placeholder="28.4"
                    className="w-full rounded border border-[#D0D5DD] px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-md bg-[#101828] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D2939] cursor-pointer"
              >
                Simpan ke Log Evaluasi Channel
              </button>
            </form>

            {/* Saved History */}
            {state.postReleaseLogs.length > 0 && (
              <section className="rounded-lg border border-[#E4E7EC] bg-white p-4 space-y-2">
                <h3 className="font-display text-sm font-semibold text-[#101828]">
                  Riwayat Rilis ({state.postReleaseLogs.length})
                </h3>
                <div className="divide-y divide-[#ECEEF2]">
                  {state.postReleaseLogs.map((log) => (
                    <div key={log.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedLogId(log.id)}
                        className={`text-left min-w-0 flex-1 cursor-pointer ${
                          selectedLogId === log.id ? 'font-semibold text-[#C42B27]' : 'text-[#101828]'
                        }`}
                      >
                        <p className="truncate">{log.title}</p>
                        <p className="font-mono text-[10px] text-[#667085] tabular-nums">
                          {log.recordedAt} · {log.views24h?.toLocaleString('en-US') ?? '-'} views
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLog(log.id)}
                        aria-label={`Hapus log ${log.title}`}
                        className="p-1 text-[#98A2B3] hover:text-[#991B1B] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right: Processed Ratios + Performance Analyst Matrix */}
          <div className="lg:col-span-7 space-y-5">
            {!activeRawLog || !activeProcessed || !activeDiagnosis ? (
              <div className="rounded-lg border border-[#E4E7EC] bg-white p-10 text-center space-y-2">
                <LineChart className="h-8 w-8 text-[#CBD5E1] mx-auto" aria-hidden="true" />
                <h3 className="font-display text-base font-semibold text-[#101828]">
                  Masukkan angka pasca-rilis untuk analisis otomatis
                </h3>
                <p className="text-xs text-[#667085] max-w-md mx-auto">
                  Tim Pengolah Data akan menghitung rasio keterlibatan, konversi subscribe (target ≥0,40%), skor retensi (target ≥70%), serta menentukan keputusan <strong>SCALE</strong> atau <strong>PIVOT</strong>.
                </p>
              </div>
            ) : (
              <>
                <section className="rounded-lg border border-[#E4E7EC] bg-white p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#667085]">
                        Keputusan Performance Analyst · {activeRawLog.title}
                      </p>
                      <h2 className="font-display text-xl font-semibold text-[#101828] mt-0.5">
                        {activeDiagnosis.headline}
                      </h2>
                    </div>
                    <span
                      className={`font-mono text-xs font-bold px-3 py-1 rounded-md border shrink-0 whitespace-nowrap ${
                        activeDiagnosis.decision === 'SCALE'
                          ? 'text-[#166534] border-[#BBF7D0] bg-[#F0FDF4]'
                          : activeDiagnosis.decision === 'PIVOT'
                          ? 'text-[#991B1B] border-[#FECACA] bg-[#FEF2F2]'
                          : 'text-[#92400E] border-[#FDE68A] bg-[#FFFBEB]'
                      }`}
                    >
                      {activeDiagnosis.decision}
                    </span>
                  </div>

                  {/* 6 Derived Ratios Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-[#ECEEF2]">
                    {[
                      {
                        label: 'Engagement Rate',
                        val: activeProcessed.engagementRatePct,
                        target: 'Like+Komen+Share / Views',
                      },
                      {
                        label: 'Like-to-View',
                        val: activeProcessed.likeToViewPct,
                        target: `Target ≥${TARGETS.likeToViewPct}%`,
                        pass:
                          activeProcessed.likeToViewPct !== null &&
                          activeProcessed.likeToViewPct >= TARGETS.likeToViewPct,
                      },
                      {
                        label: 'Comment-to-View',
                        val: activeProcessed.commentToViewPct,
                        target: 'Diskusi komentar',
                      },
                      {
                        label: 'Share-to-View',
                        val: activeProcessed.shareToViewPct,
                        target: 'Uji alasan share',
                      },
                      {
                        label: 'Sub Conversion',
                        val: activeProcessed.subConversionPct,
                        target: `Target ≥${TARGETS.subConversionPct}%`,
                        pass:
                          activeProcessed.subConversionPct !== null &&
                          activeProcessed.subConversionPct >= TARGETS.subConversionPct,
                      },
                      {
                        label: 'Retention Score',
                        val: activeProcessed.retentionScorePct,
                        target: `Target ≥${TARGETS.retentionScorePct}%`,
                        pass:
                          activeProcessed.retentionScorePct !== null &&
                          activeProcessed.retentionScorePct >= TARGETS.retentionScorePct,
                      },
                    ].map((metric) => (
                      <div key={metric.label} className="rounded-md bg-[#F9FAFB] border border-[#ECEEF2] p-3">
                        <p className="text-[11px] text-[#667085]">{metric.label}</p>
                        <p
                          className={`font-mono text-lg font-semibold tabular-nums mt-0.5 ${
                            metric.pass === true
                              ? 'text-[#166534]'
                              : metric.pass === false
                              ? 'text-[#991B1B]'
                              : 'text-[#101828]'
                          }`}
                        >
                          {metric.val === null ? '-' : `${metric.val}%`}
                        </p>
                        <p className="text-[10px] text-[#667085]">{metric.target}</p>
                      </div>
                    ))}
                  </div>

                  {activeProcessed.missingFields.length > 0 && (
                    <p className="text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded px-3 py-2">
                      Data belum lengkap (tugas lanjutan 24–48 jam): {activeProcessed.missingFields.join(', ')}.
                    </p>
                  )}

                  {/* Matriks Solusi */}
                  <div className="divide-y divide-[#ECEEF2] pt-2 border-t border-[#ECEEF2]">
                    {activeDiagnosis.findings.map((f, idx) => (
                      <div key={idx} className="py-3 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#101828]">{f.area}</span>
                          <span
                            className={`text-[11px] font-medium ${
                              f.severity === 'Critical'
                                ? 'text-[#991B1B]'
                                : f.severity === 'Warning'
                                ? 'text-[#92400E]'
                                : 'text-[#166534]'
                            }`}
                          >
                            {f.severity}
                          </span>
                        </div>
                        <p className="text-[#475467]">{f.diagnosis}</p>
                        <p className="text-[#101828] font-medium">Aksi: {f.action}</p>
                      </div>
                    ))}
                  </div>

                  {/* Loop Back to Divisi Kajian + Copy Sheet Row */}
                  <div className="pt-3 border-t border-[#ECEEF2] flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          exportPostReleaseRow(activeRawLog, activeProcessed, activeDiagnosis.decision),
                          'Baris rekap Sheets/Notion'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D0D5DD] bg-white px-3 py-2 text-xs font-medium text-[#101828] hover:bg-[#F9FAFB] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Salin Baris Rekap (Sheets/Notion)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTopicInput(activeDiagnosis.handoffPrompt);
                        setActiveTab('kajian');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#C42B27] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#A8231F] cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      {activeDiagnosis.decision === 'SCALE'
                        ? 'Buat Sekuel di Divisi Kajian'
                        : 'Kirim Revisi ke Divisi Kajian'}
                    </button>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
