import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Shield, Volume2 } from 'lucide-react';
import type { ContentIdea } from '../lib/contentLab';
import {
  DEFAULT_VETHINK_LOGO_URL,
  DEFAULT_VETHINK_NAME,
  drawReelFrame,
  resolveSceneTheme,
  SCENE_THEME_OPTIONS,
} from '../lib/reelVideoExport';

interface ReelPreviewPlayerProps {
  idea: ContentIdea;
  watermarkHandle: string;
  logoUrl?: string | null;
  audioUrl?: string | null;
  audioLabel?: string | null;
}

export function ReelPreviewPlayer({
  idea,
  watermarkHandle,
  logoUrl,
  audioUrl,
  audioLabel,
}: ReelPreviewPlayerProps) {
  const totalSec = useMemo(
    () => Number(Math.max(6, idea.acts.reduce((s, a) => s + a.durationSec, 0)).toFixed(1)),
    [idea.acts]
  );

  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(!audioUrl);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [logoLoadedTick, setLogoLoadedTick] = useState(0);
  const [videoReadyTick, setVideoReadyTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoPoolRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const lastFrameRef = useRef<number>(performance.now());

  // Preload end-card logo image for Canvas 2D renderer
  useEffect(() => {
    const src = logoUrl || DEFAULT_VETHINK_LOGO_URL;
    if (!src) {
      logoImgRef.current = null;
      setLogoLoadedTick((t) => t + 1);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      logoImgRef.current = img;
      setLogoLoadedTick((t) => t + 1);
    };
    img.onerror = () => {
      if (cancelled) return;
      logoImgRef.current = null;
      setLogoLoadedTick((t) => t + 1);
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [logoUrl]);

  // Preload & maintain muted looping Pexels <video> pool keyed by proxyVideoUrl
  const activeVideoUrlsKey = useMemo(
    () =>
      idea.acts
        .map((a) => `${a.key}:${a.visualMode ?? 'auto'}:${a.pexelsClip?.proxyVideoUrl ?? ''}`)
        .join('|'),
    [idea.acts]
  );

  useEffect(() => {
    const pool = videoPoolRef.current;
    const neededUrls = new Set<string>();

    for (const act of idea.acts) {
      const mode = act.visualMode ?? (act.pexelsClip ? 'hybrid' : 'animation');
      const url = act.pexelsClip?.proxyVideoUrl;
      if (mode !== 'animation' && url) {
        neededUrls.add(url);
        if (!pool.has(url)) {
          const video = document.createElement('video');
          video.crossOrigin = 'anonymous';
          video.muted = true;
          video.loop = true;
          video.playsInline = true;
          video.preload = 'auto';
          video.onloadeddata = () => setVideoReadyTick((t) => t + 1);
          video.oncanplay = () => setVideoReadyTick((t) => t + 1);
          video.src = url;
          video.load();
          pool.set(url, video);
        }
      }
    }

    // Dispose videos no longer referenced
    Array.from(pool.entries()).forEach(([url, video]) => {
      if (!neededUrls.has(url)) {
        video.pause();
        video.removeAttribute('src');
        video.load();
        pool.delete(url);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoUrlsKey]);

  useEffect(() => {
    return () => {
      const pool = videoPoolRef.current;
      pool.forEach((v) => {
        v.pause();
        v.removeAttribute('src');
        v.load();
      });
      pool.clear();
    };
  }, []);

  useEffect(() => {
    setCurrentTime(0);
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
    }
  }, [idea.id, audioUrl]);

  useEffect(() => {
    if (!playing) {
      audioRef.current?.pause();
      videoPoolRef.current.forEach((v) => v.pause());
      return;
    }
    if (audioUrl && audioRef.current) {
      audioRef.current.play().catch(() => {
        // Browser may require explicit user gesture before unmuted audio playback
      });
    }
    lastFrameRef.current = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      const audioEl = audioRef.current;

      if (audioUrl && audioEl && !audioEl.paused && Number.isFinite(audioEl.currentTime)) {
        setCurrentTime(audioEl.currentTime);
      } else {
        setCurrentTime((prev) => {
          const next = prev + dt;
          if (next >= totalSec) {
            if (audioEl) audioEl.currentTime = 0;
            return 0;
          }
          return next;
        });
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, totalSec, audioUrl]);

  const { act, actIdx } = useMemo(() => {
    for (let i = idea.acts.length - 1; i >= 0; i -= 1) {
      if (currentTime >= idea.acts[i].startSec) {
        return { act: idea.acts[i], actIdx: i };
      }
    }
    return { act: idea.acts[0], actIdx: 0 };
  }, [idea.acts, currentTime]);

  const resolvedTheme = useMemo(
    () => resolveSceneTheme(act, actIdx, idea.acts.length, idea.title),
    [act, actIdx, idea.acts.length, idea.title]
  );

  const resolvedThemeLabel = useMemo(
    () => SCENE_THEME_OPTIONS.find((opt) => opt.value === resolvedTheme)?.label ?? resolvedTheme,
    [resolvedTheme]
  );

  const activeMode = act.visualMode ?? (act.pexelsClip && resolvedTheme !== 'endcard' ? 'hybrid' : 'animation');
  const activeVideoUrl = activeMode !== 'animation' ? act.pexelsClip?.proxyVideoUrl ?? null : null;

  // Keep only the active act's Pexels video playing while preview runs
  useEffect(() => {
    videoPoolRef.current.forEach((video, url) => {
      if (url === activeVideoUrl) {
        if (playing) {
          if (video.paused) video.play().catch(() => {});
        } else {
          video.pause();
        }
      } else if (!video.paused) {
        video.pause();
      }
    });
  }, [activeVideoUrl, playing, videoReadyTick]);

  // Render pixel-identical animated Canvas 2D scene + Pexels video shared with video export
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const bgVideo = activeVideoUrl ? videoPoolRef.current.get(activeVideoUrl) ?? null : null;
    drawReelFrame(
      ctx,
      idea,
      watermarkHandle || DEFAULT_VETHINK_NAME,
      logoImgRef.current,
      currentTime,
      playing,
      bgVideo
    );
  }, [idea, watermarkHandle, currentTime, playing, logoLoadedTick, videoReadyTick, activeVideoUrl]);

  const handleScrub = (nextSec: number) => {
    setCurrentTime(nextSec);
    if (audioRef.current) {
      audioRef.current.currentTime = Math.min(
        Number.isFinite(audioRef.current.duration) ? audioRef.current.duration : nextSec,
        nextSec
      );
    }
  };

  const handleTogglePlay = () => {
    setPlaying((prev) => {
      const next = !prev;
      if (audioRef.current) {
        if (next) {
          audioRef.current.play().catch(() => {});
        } else {
          audioRef.current.pause();
        }
      }
      return next;
    });
  };

  const hasVethinkScene = Boolean(resolvedTheme !== 'endcard' && act.vethinkScene && act.vethinkScene.parts.length > 0);
  const modeBadge =
    activeVideoUrl && activeMode === 'hybrid'
      ? hasVethinkScene
        ? 'Hybrid Vethink+Pexels'
        : 'Hybrid Pexels'
      : activeVideoUrl && activeMode === 'pexels'
      ? 'Video Pexels'
      : hasVethinkScene
      ? 'Animasi Vethink'
      : 'Animasi 2D';

  return (
    <div className="space-y-3">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="auto"
          onEnded={() => {
            if (audioRef.current) {
              audioRef.current.currentTime = 0;
              if (playing) {
                audioRef.current.play().catch(() => {});
              }
            }
            setCurrentTime(0);
          }}
        />
      )}

      <div className="relative mx-auto w-full max-w-[252px] aspect-[9/16] rounded-xl overflow-hidden border border-[#D0D5DD] bg-[#101828] shadow-sm">
        <canvas
          ref={canvasRef}
          width={720}
          height={1280}
          className="w-full h-full block"
          role="img"
          aria-label={`Live 360x640 reel preview showing ${act.label} (${modeBadge}, ${resolvedThemeLabel})`}
        />

        {showSafeZone && (
          <svg
            viewBox="0 0 360 640"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <rect
              x="14"
              y="14"
              width="332"
              height="456"
              fill="none"
              stroke="#16A34A"
              strokeDasharray="6 4"
              strokeWidth="1.5"
            />
            <rect x="0" y="470" width="360" height="170" fill="rgba(220,38,38,0.16)" />
            <text
              x="180"
              y="484"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              fill="#FFFFFF"
            >
              Area Subtitle (y ≥ 470)
            </text>
          </svg>
        )}
      </div>

      {/* Transport Controls */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={playing ? 'Pause preview' : 'Play preview'}
            className="inline-flex items-center gap-1 rounded-md bg-[#101828] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D2939] cursor-pointer whitespace-nowrap"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => handleScrub(0)}
            aria-label="Restart preview"
            className="rounded-md border border-[#D0D5DD] bg-white p-1.5 text-[#344054] hover:bg-[#F9FAFB] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            aria-label="Timeline scrubber"
            min={0}
            max={totalSec}
            step={0.1}
            value={Math.min(totalSec, currentTime)}
            onChange={(e) => handleScrub(Number(e.target.value))}
            className="flex-1 h-1.5 bg-[#E4E7EC] rounded-lg appearance-none cursor-pointer accent-[#C42B27]"
          />
          <span className="font-mono text-[11px] text-[#475467] tabular-nums w-12 text-right">
            {currentTime.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[#667085]">
          <span className="font-mono tabular-nums truncate">
            {act.label} · {modeBadge} · {resolvedThemeLabel} · {totalSec.toFixed(1)}s
          </span>
          <button
            type="button"
            onClick={() => setShowSafeZone((s) => !s)}
            className={`inline-flex items-center gap-1 font-medium cursor-pointer shrink-0 ${
              showSafeZone ? 'text-[#C42B27]' : 'text-[#475467] hover:text-[#101828]'
            }`}
          >
            <Shield className="h-3 w-3" aria-hidden="true" />
            {showSafeZone ? 'Hide Safe Zone' : 'Safe Zone'}
          </button>
        </div>

        {audioUrl && (
          <p className="text-[11px] text-[#166534] font-medium flex items-center gap-1.5 truncate">
            <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Sinkron audio VO: {audioLabel || 'Voice-over aktif'}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
