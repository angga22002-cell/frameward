import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Clapperboard,
  ClipboardCheck,
  Download,
  LayoutDashboard,
  Link2,
  Menu,
  PlaySquare,
  RotateCcw,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActionStatus,
  AuditActionItem,
  CreatorChannel,
  DateRangeDays,
  NavSection,
  SavedStrategy,
  VideoMetric,
} from './types/studio';
import {
  computeChannelSummary,
  evaluateChannelHealth,
  exportChannelReportCsv,
  formatCompactNumber,
} from './lib/analytics';
import { loadWorkspace, resetWorkspace, saveWorkspace } from './lib/storage';
import { OverviewView } from './components/OverviewView';
import { VideosView } from './components/VideosView';
import { EvaluationView } from './components/EvaluationView';
import { RedaksiTeamView } from './components/RedaksiTeamView';
import { MonetizationView } from './components/MonetizationView';
import { ContentLabView } from './components/ContentLabView';
import { ConnectStudioView } from './components/ConnectStudioView';
import {
  recalcActStarts,
  syncActsToVoDuration,
  UPGRADE_BACKLOG_ITEMS,
  type ContentIdea,
  type ReelActKey,
  type TransferredVoAudio,
} from './lib/contentLab';
import type { RedaksiDraft } from './lib/vethinkPipeline';

const ACT_KEYS: ReelActKey[] = ['hook', 'analogy', 'mechanism', 'climax', 'twist', 'payoff'];

function convertRedaksiDraftToContentIdea(
  draft: RedaksiDraft,
  voDurationSec?: number | null
): ContentIdea {
  const baseActs = recalcActStarts(
    draft.penulisan.storyboardActs.slice(0, 6).map((act, idx) => ({
      key: ACT_KEYS[idx] ?? 'payoff',
      label: `${act.actNumber}. ${act.stage}`,
      startSec: 0,
      durationSec: idx === 0 ? 4 : idx === 1 ? 5 : idx === 2 ? 9 : idx === 3 ? 9 : idx === 4 ? 7 : 6,
      visualPrompt: act.visualDirection,
      voiceOverLine: act.keyLine,
      chipText: idx === 0 ? draft.penulisan.hookOnScreen : act.title.slice(0, 26).toUpperCase(),
      claimConfidence: idx === 0 || idx === 4 ? 'Medium' : 'High',
      claimNote: idx === 4 ? draft.kajian.scienceFact : undefined,
    }))
  );

  const targetSec =
    voDurationSec && Number.isFinite(voDurationSec) && voDurationSec > 0
      ? voDurationSec
      : draft.estimatedDurationSec;
  const mappedActs = syncActsToVoDuration(baseActs, targetSec);

  return {
    id: `redaksi-idea-${draft.id}`,
    sourceVideoTitle: draft.topic,
    strategyType: 'Breakout Sequel',
    title: draft.topic,
    hookLine: draft.penulisan.hookVo,
    targetFormat: 'Reel / Short 9:16 (35–42s)',
    rationale: draft.kajian.uniqueAngle,
    expectedLift: `Target retensi ≥70% · share ke: ${draft.kajian.shareTarget}`,
    upgrades: [UPGRADE_BACKLOG_ITEMS[1], UPGRADE_BACKLOG_ITEMS[5]],
    acts: mappedActs,
    createdAt: draft.createdAt,
  };
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'videos', label: 'Video Analytics', icon: PlaySquare },
  { id: 'evaluation', label: 'Growth Evaluation', icon: ClipboardCheck },
  { id: 'redaksi', label: 'Tim Redaksi @vethink', icon: Users },
  { id: 'content', label: 'Content & Reels Lab', icon: Clapperboard },
  { id: 'monetization', label: 'Monetization Lab', icon: Wallet },
  { id: 'connect', label: 'Connect Studio', icon: Link2 },
];

export default function App() {
  const [workspace, setWorkspace] = useState(() => loadWorkspace());
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [rangeDays, setRangeDays] = useState<DateRangeDays>(90);
  const [selectedVideo, setSelectedVideo] = useState<VideoMetric | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [redaksiSeedTopic, setRedaksiSeedTopic] = useState<string | null>(null);
  const [incomingReelIdea, setIncomingReelIdea] = useState<ContentIdea | null>(null);
  const [incomingVoAudio, setIncomingVoAudio] = useState<TransferredVoAudio | null>(null);

  useEffect(() => {
    saveWorkspace(workspace);
  }, [workspace]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedVideo(null);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeChannel = useMemo(() => {
    return (
      workspace.channels.find((c) => c.id === workspace.activeChannelId) ??
      workspace.channels[0]
    );
  }, [workspace]);

  const summary = useMemo(
    () => computeChannelSummary(activeChannel, rangeDays),
    [activeChannel, rangeDays]
  );

  const evaluation = useMemo(
    () => evaluateChannelHealth(activeChannel),
    [activeChannel]
  );

  const updateActiveChannel = (updater: (ch: CreatorChannel) => CreatorChannel) => {
    setWorkspace((prev) => ({
      ...prev,
      channels: prev.channels.map((ch) =>
        ch.id === activeChannel.id ? updater(ch) : ch
      ),
    }));
  };

  const handleSelectChannel = (channelId: string) => {
    setWorkspace((prev) => ({ ...prev, activeChannelId: channelId }));
    setSelectedVideo(null);
  };

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
  };

  const handleAddVideo = (video: VideoMetric) => {
    updateActiveChannel((ch) => ({
      ...ch,
      videos: [video, ...ch.videos],
    }));
    setToast(`Added "${video.title}" to ${activeChannel.name}.`);
  };

  const handleUpdateActionStatus = (actionId: string, status: ActionStatus) => {
    updateActiveChannel((ch) => ({
      ...ch,
      auditActions: ch.auditActions.map((a) =>
        a.id === actionId ? { ...a, status } : a
      ),
    }));
  };

  const handleAddAction = (action: AuditActionItem) => {
    updateActiveChannel((ch) => ({
      ...ch,
      auditActions: [action, ...ch.auditActions],
    }));
    setToast('Added audit action item.');
  };

  const handleDeleteAction = (actionId: string) => {
    updateActiveChannel((ch) => ({
      ...ch,
      auditActions: ch.auditActions.filter((a) => a.id !== actionId),
    }));
    setToast('Removed audit action item.');
  };

  const handleSaveStrategy = (strategy: SavedStrategy) => {
    updateActiveChannel((ch) => ({
      ...ch,
      savedStrategies: [strategy, ...ch.savedStrategies],
    }));
    setToast(`Saved strategy "${strategy.name}".`);
  };

  const handleDeleteStrategy = (strategyId: string) => {
    updateActiveChannel((ch) => ({
      ...ch,
      savedStrategies: ch.savedStrategies.filter((s) => s.id !== strategyId),
    }));
    setToast('Removed saved strategy.');
  };

  const handleUpdateStrategyStatus = (strategyId: string, status: ActionStatus) => {
    updateActiveChannel((ch) => ({
      ...ch,
      savedStrategies: ch.savedStrategies.map((s) =>
        s.id === strategyId ? { ...s, status } : s
      ),
    }));
  };

  const handleImportChannel = (newChannel: CreatorChannel) => {
    setWorkspace((prev) => {
      const exists = prev.channels.some((c) => c.id === newChannel.id);
      const nextChannels = exists
        ? prev.channels.map((c) => (c.id === newChannel.id ? newChannel : c))
        : [newChannel, ...prev.channels];
      return {
        channels: nextChannels,
        activeChannelId: newChannel.id,
      };
    });
    setActiveSection('evaluation');
    setToast(`Connected "${newChannel.name}" — opening Analysis Report.`);
  };

  const handleReplaceActiveVideos = (videos: VideoMetric[], label: string) => {
    updateActiveChannel((ch) => ({
      ...ch,
      source: 'YouTube Studio CSV',
      lastSyncedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      videos: [...videos, ...ch.videos],
    }));
    setToast(label);
  };

  const handleExportReport = () => {
    const csv = exportChannelReportCsv(activeChannel, evaluation);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `frameward-${activeChannel.id}-report.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setToast(`Exported CSV report for ${activeChannel.name}.`);
  };

  const handleResetDemo = () => {
    const fresh = resetWorkspace();
    setWorkspace(fresh);
    setSelectedVideo(null);
    setToast('Workspace reset to default partner channels.');
  };

  const currentSectionLabel =
    NAV_ITEMS.find((i) => i.id === activeSection)?.label ?? 'Overview';

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        {/* Brand Wordmark */}
        <div className="flex items-center justify-between px-4 pt-5">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="flex items-center gap-2 text-left cursor-pointer whitespace-nowrap shrink-0"
          >
            <BarChart3 className="h-5 w-5 text-[#C42B27]" aria-hidden="true" />
            <span className="font-display text-xl font-bold tracking-tight text-[#101828]">
              Frameward
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden rounded p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Channel Switcher */}
        <div className="px-4">
          <label
            htmlFor="channel-switcher"
            className="block text-[11px] font-medium text-[#667085] mb-1.5"
          >
            Connected Channel
          </label>
          <select
            id="channel-switcher"
            value={activeChannel.id}
            onChange={(e) => handleSelectChannel(e.target.value)}
            className="w-full rounded-md border border-[#D0D5DD] bg-white px-3 py-2 text-sm font-medium text-[#101828] focus:outline-none focus:ring-2 focus:ring-[#C42B27]/25 focus:border-[#C42B27]"
          >
            {workspace.channels.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.name}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-[#667085] truncate font-mono tabular-nums">
            {formatCompactNumber(activeChannel.subscribers)} subs · {activeChannel.videos.length} videos
          </p>
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Workspace sections" className="px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#F2F4F7] text-[#C42B27]'
                    : 'text-[#344054] hover:bg-[#F9FAFB] hover:text-[#101828]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Footer Actions */}
      <div className="border-t border-[#E4E7EC] px-4 py-4 space-y-2 text-xs">
        <button
          type="button"
          onClick={handleExportReport}
          className="w-full flex items-center justify-center gap-1.5 rounded-md border border-[#D0D5DD] bg-white px-3 py-2 font-medium text-[#101828] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export Report (CSV)
        </button>
        <button
          type="button"
          onClick={handleResetDemo}
          className="w-full flex items-center justify-center gap-1.5 py-1.5 text-[#667085] hover:text-[#101828] transition-colors cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset Sample Data
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F7F9] text-[#101828]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[248px] lg:shrink-0 lg:flex-col border-r border-[#E4E7EC] bg-white sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#101828]/35"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-white h-full border-r border-[#E4E7EC]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-[#E4E7EC] bg-white/95 backdrop-blur-xs px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md p-2 text-[#344054] hover:bg-[#F2F4F7] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#667085] whitespace-nowrap shrink-0">
                {activeChannel.name}
              </span>
              <span className="hidden sm:inline text-[#98A2B3]" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#101828] truncate">
                {currentSectionLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className="hidden sm:inline-flex items-center rounded-md bg-[#F2F4F7] p-0.5"
              role="tablist"
              aria-label="Reporting window"
            >
              {([30, 90, 365] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  role="tab"
                  aria-selected={rangeDays === days}
                  onClick={() => setRangeDays(days)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    rangeDays === days
                      ? 'bg-white text-[#101828] shadow-xs'
                      : 'text-[#475467] hover:text-[#101828]'
                  }`}
                >
                  {days === 365 ? '12m' : `${days}d`}
                </button>
              ))}
            </div>

            {activeSection === 'connect' ? (
              <button
                type="button"
                onClick={handleExportReport}
                className="rounded-md bg-[#101828] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1D2939] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Export CSV
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNavigate('connect')}
                className="rounded-md bg-[#C42B27] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#A8231F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Connect Studio
              </button>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1360px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              channel={activeChannel}
              summary={summary}
              evaluation={evaluation}
              onNavigate={handleNavigate}
              onImportChannel={handleImportChannel}
              onSelectVideo={(video) => {
                setSelectedVideo(video);
                setActiveSection('videos');
              }}
            />
          )}

          {activeSection === 'videos' && (
            <VideosView
              videos={activeChannel.videos}
              selectedVideo={selectedVideo}
              onSelectVideo={setSelectedVideo}
              onAddVideo={handleAddVideo}
            />
          )}

          {activeSection === 'evaluation' && (
            <EvaluationView
              channel={activeChannel}
              summary={summary}
              evaluation={evaluation}
              onUpdateActionStatus={handleUpdateActionStatus}
              onAddAction={handleAddAction}
              onDeleteAction={handleDeleteAction}
              onSelectVideo={(video) => {
                setSelectedVideo(video);
                setActiveSection('videos');
              }}
              onOpenContentLab={() => handleNavigate('content')}
              onOpenRedaksi={(topic) => {
                setRedaksiSeedTopic(topic);
                handleNavigate('redaksi');
              }}
            />
          )}

          {activeSection === 'redaksi' && (
            <RedaksiTeamView
              key={activeChannel.id}
              channel={activeChannel}
              summary={summary}
              evaluation={evaluation}
              seedTopic={redaksiSeedTopic}
              onClearSeedTopic={() => setRedaksiSeedTopic(null)}
              onSendToReelsLab={(draft, voAudio) => {
                const converted = convertRedaksiDraftToContentIdea(
                  draft,
                  voAudio?.durationSec ?? null
                );
                setIncomingReelIdea(converted);
                setIncomingVoAudio(voAudio ?? null);
                handleNavigate('content');
                setToast(
                  voAudio?.durationSec
                    ? `VO (${voAudio.durationSec.toFixed(1)}s) & naskah dikirim ke Content & Reels Lab — animasi disesuaikan.`
                    : 'Naskah Tim Redaksi dikirim ke Content & Reels Lab (360×640).'
                );
              }}
            />
          )}

          {activeSection === 'content' && (
            <ContentLabView
              key={activeChannel.id}
              channel={activeChannel}
              summary={summary}
              evaluation={evaluation}
              incomingIdea={incomingReelIdea}
              incomingVoAudio={incomingVoAudio}
              onClearIncomingIdea={() => setIncomingReelIdea(null)}
              onClearIncomingVoAudio={() => setIncomingVoAudio(null)}
              onSendToRedaksi={(topic) => {
                setRedaksiSeedTopic(topic);
                handleNavigate('redaksi');
              }}
            />
          )}

          {activeSection === 'monetization' && (
            <MonetizationView
              channel={activeChannel}
              onSaveStrategy={handleSaveStrategy}
              onDeleteStrategy={handleDeleteStrategy}
              onUpdateStrategyStatus={handleUpdateStrategyStatus}
            />
          )}

          {activeSection === 'connect' && (
            <ConnectStudioView
              activeChannelName={activeChannel.name}
              onImportChannel={handleImportChannel}
              onReplaceActiveVideos={handleReplaceActiveVideos}
            />
          )}
        </main>
      </div>

      {/* Transient Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-md bg-[#101828] text-white px-4 py-2.5 text-xs font-medium shadow-md"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
