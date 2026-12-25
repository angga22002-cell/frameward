import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Shield } from 'lucide-react';
import type { ContentIdea } from '../lib/contentLab';

interface ReelPreviewPlayerProps {
  idea: ContentIdea;
  watermarkHandle: string;
  logoUrl?: string | null;
  audioUrl?: string | null;
}

function wrapSubtitle(text: string, maxChars = 36): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    if ((cur + ' ' + word).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = word;
    } else {
      cur = (cur + ' ' + word).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
}

export function ReelPreviewPlayer({
  idea,
  watermarkHandle,
  logoUrl,
  audioUrl,
}: ReelPreviewPlayerProps) {
  const totalSec = useMemo(
    () => Math.max(6, idea.acts.reduce((s, a) => s + a.durationSec, 0)),
    [idea.acts]
  );

  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastFrameRef = useRef<number>(performance.now());

  useEffect(() => {
    setCurrentTime(0);
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
    }
  }, [idea.id]);

  useEffect(() => {
    if (!playing) {
      audioRef.current?.pause();
      return;
    }
    audioRef.current?.play().catch(() => {});
    lastFrameRef.current = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= totalSec) {
          if (audioRef.current) audioRef.current.currentTime = 0;
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, totalSec]);

  const { act, actIdx, localSec } = useMemo(() => {
    for (let i = idea.acts.length - 1; i >= 0; i--) {
      if (currentTime >= idea.acts[i].startSec) {
        return {
          act: idea.acts[i],
          actIdx: i,
          localSec: currentTime - idea.acts[i].startSec,
        };
      }
    }
    return { act: idea.acts[0], actIdx: 0, localSec: currentTime };
  }, [idea.acts, currentTime]);

  const actProgress = Math.min(1, localSec / Math.max(1, act.durationSec));
  const darkScene = actIdx === 5;
  const bgColor = ['#F8FAFC', '#F1F5F9', '#F8FAFC', '#FEF2F2', '#FFFBEB', '#101828'][actIdx] ?? '#F8FAFC';
  const ink = darkScene ? '#FFFFFF' : '#101828';
  const chipBg = darkScene ? '#FFFFFF' : '#C42B27';
  const chipInk = darkScene ? '#101828' : '#FFFFFF';
  const chipText = (act.chipText || act.label).slice(0, 32);
  const chipWidth = Math.min(306, Math.max(120, chipText.length * 7.8 + 30));

  const subtitleLines = wrapSubtitle(act.voiceOverLine || '');
  const breathScale = 1 + Math.sin(currentTime * 2.8) * 0.035;
  const floatY = Math.sin(currentTime * 2.3) * 6;
  const driftX = Math.sin(currentTime * 0.7) * 14;
  const ringR = 56 + ((currentTime * 28) % 34);
  const ringOpacity = Math.max(0, 1 - ((currentTime * 28) % 34) / 34) * 0.55;

  const handleScrub = (nextSec: number) => {
    setCurrentTime(nextSec);
    if (audioRef.current) {
      audioRef.current.currentTime = Math.min(audioRef.current.duration || nextSec, nextSec);
    }
  };

  return (
    <div className="space-y-3">
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="metadata" />}

      <div className="mx-auto w-full max-w-[252px] aspect-[9/16] rounded-xl overflow-hidden border border-[#D0D5DD] bg-[#101828] shadow-sm">
        <svg
          viewBox="0 0 360 640"
          className="w-full h-full block"
          role="img"
          aria-label={`Live 360x640 reel preview showing ${act.label}`}
        >
          <rect width="360" height="640" fill={bgColor} />

          {/* Moving Parallax Shapes */}
          <g opacity={darkScene ? 0.14 : 0.45}>
            <circle cx={72 + driftX} cy="168" r="52" fill={darkScene ? '#334155' : '#E2E8F0'} />
            <circle cx={292 - driftX * 0.8} cy="378" r="68" fill={darkScene ? '#1E293B' : '#E5E7EB'} />
            <circle cx={190 + driftX * 0.5} cy="240" r="8" fill="#C42B27" opacity="0.3" />
          </g>

          {/* Watermark: top-left, NO icon per project rules */}
          <text
            x="18"
            y="36"
            fontSize="13"
            fontWeight="700"
            fill={ink}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {watermarkHandle || '@vethink.id'}
          </text>

          {/* Act Progress Dots Bar (quiet hairline top-right) */}
          <g transform="translate(248,29)">
            {idea.acts.map((a, i) => (
              <rect
                key={a.key}
                x={i * 16}
                y={0}
                width={12}
                height={3.5}
                rx="1.75"
                fill={i === actIdx ? '#C42B27' : i < actIdx ? (darkScene ? '#94A3B8' : '#101828') : (darkScene ? '#334155' : '#CBD5E1')}
              />
            ))}
          </g>

          {/* Auto-sized Text Chip at y=100 */}
          <g transform="translate(180,100)">
            <rect
              x={-chipWidth / 2}
              y={-15}
              width={chipWidth}
              height={30}
              rx="15"
              fill={chipBg}
            />
            <text
              y={4.5}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill={chipInk}
            >
              {chipText}
            </text>
          </g>

          {/* Dynamic Animated Act Visuals (all safe above y=470) */}
          {actIdx === 0 && (
            <g transform={`translate(180, ${292 + floatY})`}>
              <circle r={ringR} fill="none" stroke="#C42B27" strokeWidth="2.5" opacity={ringOpacity} />
              <g transform={`scale(${breathScale})`}>
                <rect x="-66" y="-44" width="132" height="88" rx="14" fill="#101828" />
                <polygon points="-11,-19 -11,19 22,0" fill="#FFFFFF" />
              </g>
              <text y="78" textAnchor="middle" fontSize="11" fontWeight="600" fill="#475467">
                {idea.strategyType}
              </text>
            </g>
          )}

          {actIdx === 1 && (
            <g>
              <g transform={`translate(106, ${292 - floatY * 0.6})`}>
                <rect x="-50" y="-52" width="100" height="104" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="2" />
                <text y="-8" textAnchor="middle" fontSize="11" fill="#667085">SEBELUM</text>
                <text y="16" textAnchor="middle" fontSize="14" fontWeight="700" fill="#475467">Lama</text>
              </g>
              <g transform={`translate(254, ${292 + floatY * 0.6})`}>
                <rect x="-50" y="-52" width="100" height="104" rx="12" fill="#101828" />
                <text y="-8" textAnchor="middle" fontSize="11" fill="#94A3B8">SESUDAH</text>
                <text y="16" textAnchor="middle" fontSize="14" fontWeight="700" fill="#FFFFFF">Terstruktur</text>
              </g>
              <path d="M164 292 L196 292" stroke="#C42B27" strokeWidth="3" strokeLinecap="round" />
            </g>
          )}

          {actIdx === 2 && (
            <g>
              {[
                '01. Pembuka 3 detik',
                '02. Ritme & gerak visual',
                '03. Bukti angka nyata',
              ].map((stepLabel, n) => {
                const active = actProgress >= n * 0.25;
                return (
                  <g key={stepLabel} transform={`translate(34, ${202 + n * 72})`}>
                    <rect
                      width="292"
                      height="52"
                      rx="10"
                      fill={active ? '#101828' : '#E2E8F0'}
                    />
                    <circle cx="26" cy="26" r="10" fill={active ? '#C42B27' : '#CBD5E1'} />
                    {active && (
                      <path
                        d="M21 26 L24.5 29.5 L31 22.5"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    <text
                      x="48"
                      y="31"
                      fontSize="13.5"
                      fontWeight="600"
                      fill={active ? '#FFFFFF' : '#475467'}
                    >
                      {stepLabel}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {actIdx === 3 && (
            <g transform="translate(56,396)">
              {(() => {
                const h1 = 56 + actProgress * 82;
                const h2 = 84 + actProgress * 124;
                return (
                  <>
                    <rect x="24" y={-h1} width="76" height={h1} rx="8" fill="#64748B" />
                    <rect x="148" y={-h2} width="76" height={h2} rx="8" fill="#C42B27" />
                    <text x="62" y={-h1 - 10} textAnchor="middle" fontSize="11" fontWeight="700" fill="#475467">
                      Baseline
                    </text>
                    <text x="186" y={-h2 - 10} textAnchor="middle" fontSize="11" fontWeight="700" fill="#C42B27">
                      Target +{Math.round(actProgress * 100)}%
                    </text>
                    <line x1="0" y1="0" x2="248" y2="0" stroke="#101828" strokeWidth="2" />
                  </>
                );
              })()}
            </g>
          )}

          {actIdx === 4 && (
            <g transform={`translate(180, ${295 + floatY * 0.7})`}>
              <polygon points="0,-66 72,56 -72,56" fill="#D97706" />
              <text y="34" textAnchor="middle" fontSize="50" fontWeight="800" fill="#FFFFFF">
                !
              </text>
              <text y="86" textAnchor="middle" fontSize="12" fontWeight="600" fill="#92400E">
                Hindari intro terlalu lama
              </text>
            </g>
          )}

          {actIdx === 5 && (
            <g transform="translate(180,272)">
              <g transform={`scale(${breathScale})`}>
                {logoUrl ? (
                  <image
                    href={logoUrl}
                    x="-54"
                    y="-54"
                    width="108"
                    height="108"
                    preserveAspectRatio="xMidYMid meet"
                  />
                ) : (
                  <>
                    <circle r="50" fill="#C42B27" />
                    <text y="11" textAnchor="middle" fontSize="24" fontWeight="800" fill="#FFFFFF">
                      {(watermarkHandle || '@VT').replace('@', '').slice(0, 2).toUpperCase()}
                    </text>
                  </>
                )}
              </g>
              <text y="86" textAnchor="middle" fontSize="20" fontWeight="700" fill="#FFFFFF">
                {watermarkHandle || '@vethink.id'}
              </text>
              <text y="110" textAnchor="middle" fontSize="11.5" fill="#94A3B8">
                Simpan & terapkan untuk video berikutnya
              </text>
            </g>
          )}

          {/* Optional Safe-Zone Overlay */}
          {showSafeZone && (
            <g pointerEvents="none">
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
              <text x="180" y="484" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#991B1B">
                Area Subtitle (y ≥ 470)
              </text>
            </g>
          )}

          {/* Subtitle Box inside y >= 470 */}
          <g transform="translate(16,494)">
            <rect width="328" height="118" rx="12" fill="rgba(16, 24, 40, 0.9)" />
            {subtitleLines.map((line, i) => {
              const lineHeight = subtitleLines.length >= 4 ? 21 : 24;
              const startY = (118 - (subtitleLines.length - 1) * lineHeight) / 2 + 4;
              return (
                <text
                  key={i}
                  x="164"
                  y={startY + i * lineHeight}
                  textAnchor="middle"
                  fontSize={subtitleLines.length >= 4 ? '12.5' : '13.5'}
                  fontWeight="600"
                  fill="#FFFFFF"
                >
                  {line}
                </text>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Transport Controls */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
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
            value={currentTime}
            onChange={(e) => handleScrub(Number(e.target.value))}
            className="flex-1 h-1.5 bg-[#E4E7EC] rounded-lg appearance-none cursor-pointer accent-[#C42B27]"
          />
          <span className="font-mono text-[11px] text-[#475467] tabular-nums w-12 text-right">
            {currentTime.toFixed(1)}s
          </span>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#667085]">
          <span className="font-mono tabular-nums">
            {act.label} · {Math.round(totalSec * 30)} frames @ 30fps
          </span>
          <button
            type="button"
            onClick={() => setShowSafeZone((s) => !s)}
            className={`inline-flex items-center gap-1 font-medium cursor-pointer ${
              showSafeZone ? 'text-[#C42B27]' : 'text-[#475467] hover:text-[#101828]'
            }`}
          >
            <Shield className="h-3 w-3" aria-hidden="true" />
            {showSafeZone ? 'Hide Safe Zone' : 'Safe Zone'}
          </button>
        </div>
      </div>
    </div>
  );
}
