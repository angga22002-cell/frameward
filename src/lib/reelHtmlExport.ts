import type { ContentIdea } from './contentLab';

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
  logoDataUrl?: string | null
): string {
  const totalSec = idea.acts.reduce((s, a) => s + a.durationSec, 0);
  const safeData = JSON.stringify({
    title: idea.title,
    watermark: watermarkHandle,
    totalSec,
    logoDataUrl: logoDataUrl || '',
    acts: idea.acts,
  }).replace(/</g, '\\u003c');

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
  @keyframes fadeUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
  .anim-breathe { animation: breathe 2.4s ease-in-out infinite; }
  .anim-float { animation: floatY 3s ease-in-out infinite; }
  .anim-ring { animation: pulseRing 2.2s ease-out infinite; }
  .anim-drift { animation: drift 6s ease-in-out infinite; }
  .anim-in { animation: fadeUp 0.45s cubic-bezier(0.16,1,0.3,1) both; }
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
  <div class="stage-wrap">
    <svg id="stage" viewBox="0 0 360 640" xmlns="http://www.w3.org/2000/svg"></svg>
  </div>
  <div class="controls">
    <button id="toggle">Pause</button>
    <input id="scrub" type="range" min="0" max="${totalSec}" step="0.1" value="0" />
    <span id="clock" class="mono">0.0s</span>
  </div>
<script>
const DATA = ${safeData};
const svg = document.getElementById('stage');
const scrub = document.getElementById('scrub');
const clock = document.getElementById('clock');
const toggleBtn = document.getElementById('toggle');
let playing = true;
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
  const progress = Math.min(1, local / Math.max(1, act.durationSec));
  const bg = ['#F8FAFC','#F1F5F9','#F8FAFC','#FEF2F2','#FFFBEB','#101828'][idx] || '#F8FAFC';
  const dark = idx === 5;
  const ink = dark ? '#FFFFFF' : '#101828';
  const chipBg = dark ? '#FFFFFF' : '#C42B27';
  const chipInk = dark ? '#101828' : '#FFFFFF';
  const chipW = Math.min(306, Math.max(120, (act.chipText || '').length * 8.2 + 34));

  let scene = '';
  if (idx === 0) {
    scene = '<g transform="translate(180,295)"><g class="fb anim-ring"><circle r="72" fill="none" stroke="#C42B27" stroke-width="2.5"/></g><g class="fb anim-float"><rect x="-64" y="-44" width="128" height="88" rx="14" fill="#101828"/><polygon points="-12,-18 -12,18 22,0" fill="#FFFFFF"/></g></g>';
  } else if (idx === 1) {
    scene = '<g transform="translate(105,305)"><g class="fb anim-breathe"><rect x="-46" y="-46" width="92" height="92" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/><text y="6" text-anchor="middle" font-size="13" font-weight="700" fill="#475467">Lama</text></g></g>' +
            '<g transform="translate(255,305)"><g class="fb anim-float"><rect x="-46" y="-46" width="92" height="92" rx="12" fill="#101828"/><text y="6" text-anchor="middle" font-size="13" font-weight="700" fill="#FFFFFF">Baru</text></g></g>';
  } else if (idx === 2) {
    [0,1,2].forEach((n) => {
      const y = 210 + n * 74;
      const done = progress > n * 0.25;
      scene += '<g transform="translate(36,'+y+')"><rect width="288" height="54" rx="10" fill="'+(done ? '#101828' : '#E2E8F0')+'"/><text x="20" y="33" font-size="14" font-weight="700" fill="'+(done ? '#FFFFFF' : '#475467')+'">0'+(n+1)+'. '+(['Hook 3 detik','Ritme visual','Bukti nyata'][n])+'</text></g>';
    });
  } else if (idx === 3) {
    const h1 = Math.round(60 + progress * 90);
    const h2 = Math.round(90 + progress * 125);
    scene = '<g transform="translate(60,395)"><rect x="20" y="'+(-h1)+'" width="72" height="'+h1+'" rx="8" fill="#64748B"/><rect x="148" y="'+(-h2)+'" width="72" height="'+h2+'" rx="8" fill="#C42B27"/><line x1="0" y1="0" x2="240" y2="0" stroke="#101828" stroke-width="2"/></g>';
  } else if (idx === 4) {
    scene = '<g transform="translate(180,295)"><g class="fb anim-float"><polygon points="0,-64 68,54 -68,54" fill="#D97706"/><text y="32" text-anchor="middle" font-size="48" font-weight="800" fill="#FFFFFF">!</text></g></g>';
  } else {
    const logoMarkup = DATA.logoDataUrl
      ? '<image href="'+DATA.logoDataUrl+'" x="-52" y="-52" width="104" height="104" preserveAspectRatio="xMidYMid meet"/>'
      : '<circle r="50" fill="#C42B27"/><text y="10" text-anchor="middle" font-size="24" font-weight="800" fill="#FFFFFF">'+esc((DATA.watermark||'').replace('@','').slice(0,2).toUpperCase())+'</text>';
    scene = '<g transform="translate(180,270)"><g class="fb anim-breathe">'+logoMarkup+'</g></g>' +
            '<text x="180" y="365" text-anchor="middle" font-size="22" font-weight="800" fill="#FFFFFF">'+esc(DATA.watermark)+'</text>';
  }

  const lines = [];
  const words = (act.voiceOverLine || '').split(/\\s+/);
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 36) { if (cur) lines.push(cur.trim()); cur = w; }
    else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 4);
  const lh = shown.length >= 4 ? 21 : 24;
  const fs = shown.length >= 4 ? 12.5 : 13.5;
  const sy = (118 - (shown.length - 1) * lh) / 2 + 4;

  svg.innerHTML =
    '<rect width="360" height="640" fill="'+bg+'"/>' +
    '<g class="fb anim-drift" opacity="'+(dark ? '0.12' : '0.35')+'"><circle cx="70" cy="180" r="46" fill="#CBD5E1"/><circle cx="300" cy="360" r="64" fill="#E2E8F0"/></g>' +
    '<text x="18" y="36" font-size="13" font-weight="700" fill="'+ink+'">'+esc(DATA.watermark)+'</text>' +
    '<g transform="translate(180,100)"><rect x="'+(-chipW/2)+'" y="-16" width="'+chipW+'" height="32" rx="16" fill="'+chipBg+'"/><text y="5" text-anchor="middle" font-size="12" font-weight="700" fill="'+chipInk+'">'+esc(act.chipText || '')+'</text></g>' +
    scene +
    '<g transform="translate(16,494)"><rect width="328" height="118" rx="12" fill="rgba(16,24,40,0.9)"/>' +
    shown.map((ln, i) => '<text x="164" y="'+(sy + i*lh)+'" text-anchor="middle" font-size="'+fs+'" font-weight="600" fill="#FFFFFF">'+esc(ln)+'</text>').join('') +
    '</g>';
}

function tick(now) {
  const dt = Math.min(0.1, (now - lastTs) / 1000);
  lastTs = now;
  if (playing) {
    t += dt;
    if (t >= DATA.totalSec) t = 0;
    scrub.value = t.toFixed(1);
  }
  clock.textContent = t.toFixed(1) + 's';
  render(t);
  requestAnimationFrame(tick);
}

toggleBtn.addEventListener('click', () => {
  playing = !playing;
  toggleBtn.textContent = playing ? 'Pause' : 'Play';
});
scrub.addEventListener('input', (e) => {
  t = Number(e.target.value);
  render(t);
});
render(0);
requestAnimationFrame(tick);
</script>
</body>
</html>`;
}
