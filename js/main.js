// Landing do OpenSpeaking (D-45, D-46): movimento ao rolar, objetos animados, instalação e downloads.
import { RELEASES_REPO, SITE_URL } from './config.js';
import { OS_NAME, detectOs, installCommand, mainAsset, pickAssets, splitReleases, versionOf } from './releases.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const raf = (fn) => requestAnimationFrame(fn);

/* ---------- tema ---------- */
$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('os:theme', next); } catch { /* sem armazenamento */ }
});

/* ---------- entrada ao rolar ---------- */
const revealables = $$('.rv, #hexmap, #critpanel');
if (!('IntersectionObserver' in window) || reduced) {
  revealables.forEach((el) => el.classList.add('in'));
  $('#callcard').classList.add('play');
} else {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
  revealables.forEach((el) => io.observe(el));
  raf(() => $('#callcard').classList.add('play'));
}

/* ---------- onda de voz (objeto animado) ---------- */
const wave = $('#wave');
for (let k = 0; k < 36; k++) {
  const i = document.createElement('i');
  const h = 0.35 + 0.65 * Math.abs(Math.sin(k * 0.9) * Math.cos(k * 0.37));
  i.style.setProperty('--k', k); i.style.setProperty('--h', h.toFixed(2));
  wave.appendChild(i);
}

/* ---------- mapa de hexágonos: seis camadas, A1 no centro (R-70) ---------- */
(() => {
  const svg = $('#hexmap'); const R = 17; const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const pt = (q, r) => [R * 1.732 * (q + r / 2), R * 1.5 * r];
  const poly = (cx, cy) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return `${(cx + (R - 1.6) * Math.cos(a)).toFixed(1)},${(cy + (R - 1.6) * Math.sin(a)).toFixed(1)}`; }).join(' ');
  let out = '';
  for (let ring = 0; ring <= 6; ring++) {
    const cells = [];
    if (ring === 0) cells.push([0, 0]);
    else { let q = -ring, r = ring; // canto inferior esquerdo, andando pelo anel
      for (const [dq, dr] of dirs) for (let s = 0; s < ring; s++) { cells.push([q, r]); q += dq; r += dr; } }
    cells.forEach(([q, r], n) => { const [x, y] = pt(q, r); out += `<polygon points="${poly(x, y)}" class="${ring === 0 ? 'core' : ring === 1 ? 'done' : ''}" style="--r:${ring};--o:${n}"/>`; });
  }
  svg.innerHTML = out;
})();

/* ---------- linha do tempo das seis etapas e barra de progresso ---------- */
const stages = $('#stages'); const stageEls = $$('.stage', stages); const bar = $('#progress');
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  bar.style.setProperty('--p', max > 0 ? (scrollY / max).toFixed(4) : 0);
  const rect = stages.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, (innerHeight * 0.6 - rect.top) / rect.height));
  stages.style.setProperty('--sp', p.toFixed(4));
  stageEls.forEach((s) => { const r = s.getBoundingClientRect(); s.classList.toggle('on', r.top < innerHeight * 0.6); });
  if (!reduced) {
    $$('[data-par]').forEach((el) => el.style.transform = `translateY(${(scrollY * parseFloat(el.dataset.par)).toFixed(1)}px)`);
    $$('[data-par-img]').forEach((img) => { const r = img.parentElement.getBoundingClientRect(); const c = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; img.style.setProperty('--py', `${(c * -22).toFixed(1)}px`); });
  }
}
let ticking = false;
addEventListener('scroll', () => { if (!ticking) { ticking = true; raf(() => { onScroll(); ticking = false; }); } }, { passive: true });
addEventListener('resize', onScroll); onScroll();

/* ---------- integração: a área em foco acende o nó do diagrama (R-182) ---------- */
(() => {
  const areas = $$('#areas .area'); const nodes = $$('.flow .node');
  const set = (n) => { areas.forEach((a) => a.classList.toggle('on', a.dataset.n === n)); nodes.forEach((g) => g.classList.toggle('on', g.dataset.n === n)); };
  set('0');
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) set(e.target.dataset.n); }, { rootMargin: '-45% 0px -45% 0px' });
  areas.forEach((a) => io.observe(a));
})();

/* ---------- instalação por terminal (R-183) ---------- */
const os0 = detectOs(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent) || 'windows';
const TERM = {
  windows: { title: 'PowerShell', hint: `Abra o PowerShell (não precisa ser administrador) e cole o comando. Para uma versão específica: <code>$env:OPENSPEAKING_VERSION='0.2.0'</code> antes do comando.` },
  mac: { title: 'Terminal', hint: `Abra o Terminal e cole o comando. Ele instala em <code>/Applications</code>. Para uma versão específica: <code>OPENSPEAKING_VERSION=0.2.0 curl … | bash</code>.` },
  linux: { title: 'bash', hint: `Cole o comando no terminal. Ele coloca o AppImage em <code>~/.local/share/openspeaking</code> e cria o atalho no menu. Para uma versão específica: <code>OPENSPEAKING_VERSION=0.2.0 curl … | bash</code>.` },
};
const macOff = { value: false }; // true quando a última release não traz .dmg (build do macOS desligado)
function showTerm(os) {
  $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.os === os)));
  $('#term').dataset.os = os;
  const off = os === 'mac' && macOff.value;
  $('#cmd').textContent = off ? 'macOS em breve: a última versão ainda não tem instalador para Mac.' : installCommand(os, SITE_URL);
  $('#term').classList.toggle('is-off', off); $('#copy').disabled = off;
  $('#term-title').textContent = TERM[os].title;
  $('#term-hint').innerHTML = TERM[os].hint;
}
$$('.tabs button').forEach((b) => b.addEventListener('click', () => showTerm(b.dataset.os)));
$$('[data-tab-link]').forEach((a) => a.addEventListener('click', () => showTerm(os0)));
showTerm(os0);
$('#copy').addEventListener('click', async (e) => {
  const btn = e.currentTarget; const label = $('span', btn);
  try { await navigator.clipboard.writeText($('#cmd').textContent); label.textContent = 'Copiado!'; }
  catch { const r = document.createRange(); r.selectNodeContents($('#cmd')); getSelection().removeAllRanges(); getSelection().addRange(r); label.textContent = 'Selecionado, use Ctrl+C'; }
  setTimeout(() => { label.textContent = 'Copiar'; }, 2200);
});

/* ---------- downloads: releases reais do GitHub (R-184) ---------- */
const API = `https://api.github.com/repos/${RELEASES_REPO}/releases?per_page=30`;
const RELEASES_PAGE = `https://github.com/${RELEASES_REPO}/releases`;
const CACHE_KEY = 'openspeaking:releases'; const CACHE_MS = 10 * 60 * 1000;
const mb = (n) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',')} MB`;
const day = (iso) => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });

async function loadReleases() {
  try { const c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null'); if (c && Date.now() - c.at < CACHE_MS) return c.list; } catch { /* sem cache */ }
  const res = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const list = await res.json();
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), list })); } catch { /* sem armazenamento */ }
  return list;
}
async function macArch() {
  try { const v = await navigator.userAgentData?.getHighEntropyValues?.(['architecture']); if (v?.architecture === 'x86') return 'intel'; } catch { /* sem a informação */ }
  return 'arm';
}
function fileLink(f, hint = true) {
  const a = document.createElement('a'); a.className = 'file'; a.href = f.asset.browser_download_url;
  a.innerHTML = '<b></b><span></span><i aria-hidden="true">↓</i>';
  $('b', a).textContent = f.label; $('span', a).textContent = [hint && f.hint, mb(f.asset.size)].filter(Boolean).join(' · ');
  return a;
}
async function renderDownloads() {
  const meta = $('#dl-meta'), best = $('#dl-best'), note = $('#dl-note'), os = detectOs(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent);
  const soon = '<span class="file off"><b>Em breve</b><span>Ainda sem instalador para esta plataforma</span></span>';
  const noRelease = () => {
    $$('#dl-plats .files').forEach((b) => { b.innerHTML = soon; });
    meta.textContent = 'A primeira versão ainda não foi publicada.'; best.removeAttribute('href'); best.setAttribute('aria-disabled', 'true'); best.textContent = 'Em breve';
    best.style.opacity = '.6'; best.style.pointerEvents = 'none';
    $$('.js-download').forEach((a) => { if (a !== best) a.textContent = a.textContent.replace(/^Baixar.*$/, 'Ver como instalar'); });
  };
  let list;
  try { list = await loadReleases(); } catch {
    meta.textContent = 'Não consegui buscar as versões agora.'; best.href = RELEASES_PAGE; best.textContent = 'Ver as versões no GitHub';
    note.hidden = false; note.innerHTML = `Tente de novo em alguns minutos ou abra a <a href="${RELEASES_PAGE}">página de versões</a>.`;
    return;
  }
  const { latest, older } = splitReleases(list);
  if (!latest) { noRelease(); return; }
  const files = pickAssets(latest);
  if (!files.some((f) => f.os === 'mac')) {
    macOff.value = true;
    $('.tabs button[data-os=mac]').textContent = 'macOS (em breve)';
    $('#mac-req').textContent = 'Ainda não há versão para macOS.'; $('#mac-howto').hidden = true;
    showTerm($('#term').dataset.os);
  }
  for (const card of $$('#dl-plats .plat')) {
    const box = $('.files', card); box.replaceChildren(...files.filter((f) => f.os === card.dataset.os).map((f) => fileLink(f)));
    if (!box.children.length) box.innerHTML = soon;
    if (card.dataset.os === os) { card.classList.add('is-you'); $('h3', card).insertAdjacentHTML('beforeend', '<span class="you">SEU SISTEMA</span>'); }
  }
  const main = mainAsset(files, os, os === 'mac' ? await macArch() : 'arm');
  meta.textContent = `Versão ${versionOf(latest)} · ${day(latest.published_at)}`;
  if (main) {
    best.href = main.asset.browser_download_url; best.textContent = `Baixar para ${OS_NAME[os]}`; meta.textContent += ` · ${mb(main.asset.size)}`;
    $$('.js-download').forEach((a) => { a.href = main.asset.browser_download_url; });
  } else { best.href = '#dl-plats'; best.textContent = `Baixar a versão ${versionOf(latest)}`; }
  const box = $('#dl-older'); box.hidden = false;
  for (const rel of older) {
    const d = document.createElement('details'); d.innerHTML = '<summary><span></span> <small></small></summary><div class="files"></div>';
    $('summary span', d).textContent = `Versão ${versionOf(rel)}${rel.prerelease ? ' (prévia)' : ''}`; $('summary small', d).textContent = day(rel.published_at);
    $('.files', d).replaceChildren(...pickAssets(rel).map((f) => { const a = fileLink(f, false); $('b', a).textContent = `${OS_NAME[f.os]} · ${f.label}`; return a; }));
    box.appendChild(d);
  }
  if (!older.length) box.hidden = true;
  note.hidden = false; note.innerHTML = `Notas de cada versão no <a href="${RELEASES_PAGE}">GitHub</a>.`;
}
renderDownloads();

/* ---------- depoimentos: só itens reais (R-185) ---------- */
(async () => {
  try {
    const res = await fetch('data/testimonials.json', { cache: 'no-cache' }); if (!res.ok) return;
    const items = (await res.json()).filter((t) => t && t.name && t.text && t.consent === true);
    if (!items.length) return;
    const box = $('#quotes');
    for (const t of items) {
      const f = document.createElement('figure'); f.className = 'quote rv in';
      f.innerHTML = '<blockquote></blockquote><figcaption><b></b> <span></span></figcaption>';
      $('blockquote', f).textContent = `“${t.text}”`; $('b', f).textContent = t.name; $('span', f).textContent = t.role ? `· ${t.role}` : '';
      box.appendChild(f);
    }
    $('#depoimentos').hidden = false;
  } catch { /* sem arquivo: a seção continua oculta */ }
})();
