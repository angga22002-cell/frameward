import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clapperboard,
  Download,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Music,
  Plus,
  RefreshCw,
  Trash2,
  Users,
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
  UPGRADE_BACKLOG_ITEMS,
  type ClaimConfidence,
  type ContentIdea,
  type StoryboardAct,
} from '../lib/contentLab';
import { buildStandaloneReelHtml } from '../lib/reelHtmlExport';
import { ReelPreviewPlayer } from './ReelPreviewPlayer';

interface ContentLabViewProps {
  channel: CreatorChannel;
  summary: ChannelSummary;
  evaluation: ChannelEvaluation;
  incomingIdea?: ContentIdea | null;
  onClearIncomingIdea?: () => void;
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
        return {
          ideas: parsed.ideas,
          activeIdeaId: activeId,
          watermarkHandle:
            typeof parsed.watermarkHandle === 'string' && parsed.watermarkHandle.trim()
              ? parsed.watermarkHandle
              : defaultHandle,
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
  onClearIncomingIdea,
  onSendToRedaksi,
}: ContentLabViewProps) {
  const storageKey = `frameward_content_lab_v1_${channel.id}`;
  const defaultHandle = channel.handle?.trim() || '@vethink.id';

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
  const [audioName, setAudioName] = useState<string | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoName, setLogoName] = useState<string | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);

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
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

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

  const activeIdea =
    labState.ideas.find((i) => i.id === labState.activeIdeaId) ?? labState.ideas[0];

  const totalSec = activeIdea
    ? activeIdea.acts.reduce((s, a) => s + a.durationSec, 0)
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
    setNotice(`Attached voice-over "${file.name}" for live sync.`);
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

  const handleExportHtml = () => {
    if (!activeIdea) return;
    const html = buildStandaloneReelHtml(
      activeIdea,
      labState.watermarkHandle || defaultHandle,
      logoDataUrl
    );
    const slug = activeIdea.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36);
    downloadTextFile(`${slug || 'reel'}-360x640.html`, html, 'text/html;charset=utf-8');
    setNotice('Exported standalone 360×640 animated Reel HTML.');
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
                    placeholder="@vethink.id"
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
                          min={3}
                          max={30}
                          value={act.durationSec}
                          onChange={(e) =>
                            handleActChange(
                              idx,
                              { durationSec: Math.max(3, Number(e.target.value) || 3) },
                              true
                            )
                          }
                          className="w-14 rounded border border-[#D0D5DD] px-2 py-1 text-xs font-mono text-[#101828] tabular-nums"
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

                  <div>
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
              />

              <div className="pt-3 border-t border-[#ECEEF2] space-y-2">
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
                  Single-file HTML export includes no external scripts or assets and uses transform-box safe CSS animation wrappers.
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
