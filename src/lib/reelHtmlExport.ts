import { extractScriptVisuals, type ContentIdea } from './contentLab';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildStandaloneReelHtml(
  idea: ContentIdea,
  watermarkHandle: string,
  logoDataUrl?: string | null,
  audioDataUrl?: string | null
): string {
  const totalSec = Number(idea.acts.reduce((s, a) => s + a.durationSec, 0).toFixed(1));
  const enrichedActs = idea.acts.map((act) => ({
    ...act,
    visuals: extractScriptVisuals(idea, act),
  }));
  const safeData = JSON.stringify({
    title: idea.title,
    watermark: watermarkHandle,
    totalSec,
    logoDataUrl: logoDataUrl || '',
    hasAudio: Boolean(audioDataUrl),
    acts: enrichedActs,
  }).replace(/</g, '\\u003c');

  const audioTag = audioDataUrl
    ? `<audio id="vo" src="${audioDataUrl}" preload="auto"></audio>`
    : '';

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(idea.title)} — ${escapeHtml(watermarkHandle)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    background: #101828;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #fff;
    padding: 16px;
  }
  .stage-wrap {
    width: min(360px, 92vw);
    aspect-ratio: 9 / 16;
    border-radius: 16px;
    overflow: hidden;
    background: #f6f7f9;
    box-shadow: 0 24px 60px rgba(0,0,0,0.45);
    position: relative;
  }
  svg { width: 100%; height: 100%; display: block; }
  .fb { transform-box: fill-box; transform-origin: center; }
  @keyframes breathe { 0%,100% { transform: scaleY(1); } 50% { transform: scaleY(1.04); } }
  @keyframes floatY { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-7px); } }
  @keyframes pulseRing { 0% { transform: scale(0.92); opacity: .7; } 100% { transform: scale(1.22); opacity: 0; } }
  @keyframes drift { 0% { transform: translateX(-8px); } 50% { transform: translateX(8px); } 100% { transform: translateX(-8px); } }
  .anim-breathe { animation: breathe 2.4s ease-in-out infinite; }
  .anim-float { animation: floatY 3s ease-in-out infinite; }
  .anim-ring { animation: pulseRing 2.2s ease-out infinite; }
  .anim-drift { animation: drift 6s ease-in-out infinite; }
  .controls {
    width: min(360px, 92vw);
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 12px;
  }
  button {
    background: #c42b27;
    color: #fff;
    border: none;
    border-radius: 6px;
    padding: 7px 14px;
    font-weight: 600;
    cursor: pointer;
  }
  input[type="range"] { flex: 1; accent-color: #c42b27; }
  .mono { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, monospace; }
</style>
</head>
<body>
  ${audioTag}
  <div class="stage-wrap">
    <svg id="stage" viewBox="0 0 360 640" xmlns="http://www.w3.org/2000/svg"></svg>
  </div>
  <div class="controls">
    <button id="toggle">${audioDataUrl ? 'Play' : 'Pause'}</button>
    <input id="scrub" type="range" min="0" max="${totalSec}" step="0.1" value="0" />
    <span id="clock" class="mono">0.0s</span>
  </div>
<script>
const DATA = ${safeData};
const svg = document.getElementById('stage');
const scrub = document.getElementById('scrub');
const clock = document.getElementById('clock');
const toggleBtn = document.getElementById('toggle');
const vo = document.getElementById('vo');
let playing = !DATA.hasAudio;
let t = 0;
let lastTs = performance.now();

function esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function getAct(time) {
  for (let i = DATA.acts.length - 1; i >= 0; i--) {
    if (time >= DATA.acts[i].startSec) return { act: DATA.acts[i], idx: i, local: time - DATA.acts[i].startSec };
  }
  return { act: DATA.acts[0], idx: 0, local: time };
}

function render(time) {
  const { act, idx, local } = getAct(time);
  const progress = Math.min(1, local / Math.max(0.5, act.durationSec));
  const bg = ['#F7F5EE','#EEF2F3','#F7F5EE','#FEF2F2','#FFFBEB','#142834'][idx] || '#F7F5EE';
  const dark = idx === DATA.acts.length - 1;
  const ink = dark ? '#F7F5EE' : '#142834';
  const chipBg = dark ? '#F7F5EE' : '#C42B27';
  const chipInk = dark ? '#142834' : '#FFFFFF';
  const chipText = (act.chipText || act.label).slice(0, 32);
  const chipW = Math.min(306, Math.max(120, chipText.length * 8.0 + 32));
  const v = act.visuals || {};

  let bars = '';
  for (let b = 0; b < 9; b++) {
    const h = playing ? 6 + Math.abs(Math.sin(time * 9 + b * 0.9)) * 18 : 6;
    bars += '<rect x="'+(b*10-44)+'" y="'+(-h/2)+'" width="5" height="'+h+'" rx="2.5" fill="'+(dark ? '#94A3B8' : '#C42B27')+'" opacity="0.85"/>';
  }

  let scene = '';
  if (idx === 0) {
    scene = '<g transform="translate(180,285)"><g class="fb anim-ring"><circle r="72" fill="none" stroke="#C42B27" stroke-width="2.5"/></g><g class="fb anim-float"><rect x="-76" y="-48" width="152" height="96" rx="16" fill="#142834"/><g transform="translate(0,0)">'+bars+'</g></g><text y="82" text-anchor="middle" font-size="11.5" font-weight="600" fill="#475467">'+esc((v.hookSub||'').slice(0,44))+'</text></g>';
  } else if (idx === 1) {
    scene = '<g transform="translate(96,292)"><g class="fb anim-breathe"><rect x="-66" y="-58" width="132" height="116" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/><text y="-18" text-anchor="middle" font-size="10" font-weight="700" fill="#667085">SEBELUM</text><text y="12" text-anchor="middle" font-size="12.5" font-weight="700" fill="#142834">'+esc((v.compareLeftText||'').slice(0,18))+'</text></g></g>' +
            '<g transform="translate(264,292)"><g class="fb anim-float"><rect x="-66" y="-58" width="132" height="116" rx="14" fill="#142834"/><text y="-18" text-anchor="middle" font-size="10" font-weight="700" fill="#94A3B8">SESUDAH</text><text y="12" text-anchor="middle" font-size="12.5" font-weight="700" fill="#F7F5EE">'+esc((v.compareRightText||'').slice(0,18))+'</text></g></g>';
  } else if (idx === 2) {
    (v.beats || ['Poin 1','Poin 2','Poin 3']).forEach((lbl, n) => {
      const y = 200 + n * 74;
      const done = progress >= n * 0.3;
      scene += '<g transform="translate(28,'+y+')"><rect width="304" height="54" rx="10" fill="'+(done ? '#142834' : '#DCE4E8')+'"/><text x="20" y="32" font-size="12" font-weight="600" fill="'+(done ? '#F7F5EE' : '#334155')+'">0'+(n+1)+'. '+esc(String(lbl).slice(0,32))+'</text></g>';
    });
  } else if (idx === 3) {
    const h1 = Math.round(52 + progress * 76);
    const h2 = Math.round(84 + progress * 124);
    scene = '<g transform="translate(56,398)"><rect x="20" y="'+(-h1)+'" width="80" height="'+h1+'" rx="8" fill="#64748B"/><rect x="148" y="'+(-h2)+'" width="80" height="'+h2+'" rx="8" fill="#C42B27"/><text x="60" y="'+(-h1-10)+'" text-anchor="middle" font-size="11" font-weight="700" fill="#475467">Awal</text><text x="188" y="'+(-h2-10)+'" text-anchor="middle" font-size="11" font-weight="700" fill="#C42B27">'+esc((v.metricValueText||'')).slice(0,16)+'</text><line x1="0" y1="0" x2="248" y2="0" stroke="#142834" stroke-width="2"/></g>';
  } else if (idx === 4) {
    scene = '<g transform="translate(180,278)"><g class="fb anim-float"><polygon points="0,-60 66,50 -66,50" fill="#D97706"/><text y="28" text-anchor="middle" font-size="44" font-weight="800" fill="#FFFFFF">!</text></g><text y="88" text-anchor="middle" font-size="12" font-weight="600" fill="#92400E">'+esc((v.twistText||'').slice(0,42))+'</text></g>';
  } else {
    const logoMarkup = DATA.logoDataUrl
      ? '<image href="'+DATA.logoDataUrl+'" x="-54" y="-54" width="108" height="108" clip-path="url(#logoClip)" preserveAspectRatio="xMidYMid slice"/>'
      : '<circle r="50" fill="#C42B27"/><text y="10" text-anchor="middle" font-size="24" font-weight="800" fill="#FFFFFF">'+esc((DATA.watermark||'VT').replace('@','').slice(0,2).toUpperCase())+'</text>';
    scene = '<g transform="translate(180,262)"><g class="fb anim-breathe">'+logoMarkup+'</g></g>' +
            '<text x="180" y="356" text-anchor="middle" font-size="22" font-weight="800" fill="#F7F5EE">'+esc(DATA.watermark)+'</text>' +
            '<text x="180" y="382" text-anchor="middle" font-size="11.5" fill="#CBD5E1">'+esc((v.ctaText||'').slice(0,42))+'</text>';
  }

  const words = (act.voiceOverLine || '').split(/\\s+/).filter(Boolean);
  const activeWordIdx = Math.floor(progress * words.length);
  const lines = [];
  let cur = [];
  let len = 0;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (len + w.length + 1 > 36 && cur.length) { lines.push(cur); cur = []; len = 0; }
    cur.push({ w, active: i <= activeWordIdx });
    len += w.length + 1;
  }
  if (cur.length) lines.push(cur);
  const shown = lines.slice(0, 4);
  const lh = shown.length >= 4 ? 21 : 24;
  const fs = shown.length >= 4 ? 12.5 : 13.5;
  const sy = (118 - (shown.length - 1) * lh) / 2 + 4;

  const subMarkup = shown.map((row, i) =>
    '<text x="164" y="'+(sy + i*lh)+'" text-anchor="middle" font-size="'+fs+'" font-weight="600">' +
    row.map((tok) => '<tspan fill="'+(tok.active ? '#FFFFFF' : '#94A3B8')+'">'+esc(tok.w)+' </tspan>').join('') +
    '</text>'
  ).join('');

  const progressDots = DATA.acts.map((a, i) =>
    '<rect x="'+(i*16)+'" y="0" width="12" height="3.5" rx="1.75" fill="'+(i===idx?'#C42B27':i<idx?(dark?'#94A3B8':'#142834'):(dark?'#334155':'#CBD5E1'))+'"/>'
  ).join('');

  svg.innerHTML =
    '<defs><clipPath id="logoClip"><circle cx="0" cy="0" r="54"/></clipPath></defs>' +
    '<rect width="360" height="640" fill="'+bg+'"/>' +
    '<g class="fb anim-drift" opacity="'+(dark ? '0.12' : '0.35')+'"><circle cx="70" cy="180" r="46" fill="#DCE4E8"/><circle cx="300" cy="360" r="64" fill="#DCE4E8"/></g>' +
    '<text x="18" y="36" font-size="13" font-weight="700" fill="'+ink+'">'+esc(DATA.watermark)+'</text>' +
    '<g transform="translate(248,29)">'+progressDots+'</g>' +
    '<g transform="translate(180,100)"><rect x="'+(-chipW/2)+'" y="-16" width="'+chipW+'" height="32" rx="16" fill="'+chipBg+'"/><text y="5" text-anchor="middle" font-size="12" font-weight="700" fill="'+chipInk+'">'+esc(chipText)+'</text></g>' +
    scene +
    (idx !== 0 ? '<g transform="translate(180,452)">'+bars+'</g>' : '') +
    '<g transform="translate(16,494)"><rect width="328" height="118" rx="12" fill="rgba(20,40,52,0.94)"/>' + subMarkup + '</g>';
}

function tick(now) {
  const dt = Math.min(0.1, (now - lastTs) / 1000);
  lastTs = now;
  if (playing) {
    if (vo && !vo.paused && isFinite(vo.currentTime)) {
      t = vo.currentTime;
    } else {
      t += dt;
      if (t >= DATA.totalSec) t = 0;
    }
    scrub.value = t.toFixed(1);
  }
  clock.textContent = t.toFixed(1) + 's';
  render(t);
  requestAnimationFrame(tick);
}

if (vo) {
  vo.addEventListener('ended', () => {
    vo.currentTime = 0;
    t = 0;
    if (playing) vo.play().catch(() => {});
  });
}

toggleBtn.addEventListener('click', () => {
  playing = !playing;
  toggleBtn.textContent = playing ? 'Pause' : 'Play';
  if (vo) {
    if (playing) vo.play().catch(() => {});
    else vo.pause();
  }
});
scrub.addEventListener('input', (e) => {
  t = Number(e.target.value);
  if (vo && isFinite(vo.duration)) vo.currentTime = Math.min(vo.duration, t);
  render(t);
});
render(0);
requestAnimationFrame(tick);
</script>
</body>
</html>`;
}
