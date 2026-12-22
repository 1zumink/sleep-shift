// Sleep-Shift: маска → вход → полёт сквозь текст.
// Сглаженная позиция скролла решает, какая сцена на экране. Ролики внутри сцен играют сами (dream.js).

import { CLIPS, place, fileOf } from './clips.js?v=15';
import { createOverlays } from './overlays.js?v=15';

// ===== Тайминги (в высотах экрана) =====
const MASK_SCREENS = 5;     // облёт маски и вход
const TRAVEL = 0.9;         // перелёт между карточками
const HOLD = 0.45;          // короткая остановка у текстовой карточки
const GAP = 1800;           // расстояние между карточками по Z, px
const FADE_IN = 0.45;       // сколько экранов после входа гаснет вспышка

const params = new URLSearchParams(location.search);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isStatic = reduceMotion || params.has('static');
const mobile = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (t) => t * t * (3 - 2 * t);

const cards = $$('#flight .card');
const cardIds = cards.map((c) => c.id);
const veil = $('#veil');
const hero = $('#hero');
const callouts = $$('.callout');
const track = $('#track');
const peek = $('#peek');
const clock = $('#clock');
const navLinks = $$('.nav a');

if (isStatic) document.documentElement.classList.add('static');

// ===== WebGL =====
let gl = null, dream = null;
try {
  const [{ createGL }, { createDream }] = await Promise.all([import('./mask.js?v=15'), import('./dream.js?v=15')]);
  gl = createGL($('#gl'), { mobile, onMask: (ok) => { document.body.classList.add(ok ? 'mask-ready' : 'mask-none'); if (isStatic) dispatchEvent(new Event('resize')); } });
  // Быстрая проверка одного ролика без правки кода: index.html?video=video/01.mp4
  const test = params.get('video');
  if (!isStatic) dream = createDream(test ? [{ src: test, scenes: cardIds, whole: true }] : CLIPS, cardIds, { mobile });
} catch (e) {
  console.warn('WebGL недоступен, статичный режим', e);
  document.documentElement.classList.add('static');
}

// Белые ролики — графитовый текст.
for (const { clip, from, to } of place(CLIPS, cardIds)) {
  for (const card of cards.slice(from, to)) {
    card.classList.toggle('on-paper', !!clip.paper);
  }
}

// ===== Раскладка скролла =====
// segs: участки скролла → глубина камеры. Плато (hold) — камера стоит у карточки.
let vh = innerHeight, maskLen = 0, segs = [], focusScroll = {}, totalLen = 0;
const cardZ = cards.map((_, i) => (i + 1) * GAP);

function layout() {
  vh = innerHeight;
  maskLen = MASK_SCREENS * vh;
  segs = [];
  const sceneEnd = [];
  let s = maskLen, z = 0;
  cards.forEach((card, i) => {
    const travel = TRAVEL * vh;
    segs.push({ s0: s, s1: s + travel, z0: z, z1: cardZ[i] });
    s += travel; z = cardZ[i];
    const hold = (parseFloat(card.dataset.hold) || HOLD) * vh;
    focusScroll[card.id] = s + hold * 0.35;
    segs.push({ s0: s, s1: s + hold, z0: z, z1: z });
    s += hold;
    sceneEnd.push(s);
  });
  totalLen = s;
  dream?.layout({ start: maskLen * 0.985, sceneEnd, travel: TRAVEL * vh, vh });
  track.style.height = `${totalLen + vh}px`;
  focusScroll.top = 0;
}

function camZAt(scroll) {
  if (scroll <= maskLen) return 0;
  for (const g of segs) {
    if (scroll <= g.s1) return g.z0 + (g.z1 - g.z0) * smooth(clamp01((scroll - g.s0) / (g.s1 - g.s0)));
  }
  return cardZ[cardZ.length - 1];
}

// ===== Навигация =====
function goTo(id) {
  if (isStatic) { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); return; }
  const y = focusScroll[id];
  if (y == null) return;
  stopSettle();
  window.scrollTo({ top: y, behavior: 'instant' });
  // Далеко — не листаем все ролики насквозь, а переносимся через короткую вспышку
  if (Math.abs(y - sm) > vh * 1.5) { sm = y; flash = 1; }
}
$$('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  goTo(a.dataset.go);
}));

// ===== Мягкая доводка: остановились между сценами — доезжаем до ближайшей =====
const IDLE = 250, SETTLE = 800; // мс
let settle = null, idleTimer = 0, touching = false, dir = 1, prevY = scrollY;
function stopSettle() { settle = null; clearTimeout(idleTimer); }
function planSettle() {
  if (touching || debugAt != null || scrollY <= maskLen) return;
  const i = segs.findIndex((g) => scrollY <= g.s1), g = segs[i];
  if (!g || g.z0 === g.z1) return; // уже стоим у сцены
  const k = (scrollY - g.s0) / (g.s1 - g.s0), forward = dir > 0 ? k > 0.25 : k > 0.75;
  const card = cards[(i >> 1) - (forward ? 0 : 1)];
  if (card) settle = { from: scrollY, to: forward ? focusScroll[card.id] : g.s0 - 2, t0: performance.now(), y: scrollY };
}
function runSettle() {
  if (!settle) return;
  if (Math.abs(scrollY - settle.y) > 3) return stopSettle(); // человек листает сам
  const k = clamp01((performance.now() - settle.t0) / SETTLE);
  scrollTo(0, settle.from + (settle.to - settle.from) * (1 - (1 - k) ** 3));
  settle.y = scrollY;
  if (k >= 1) settle = null;
}
addEventListener('scroll', () => {
  if (scrollY !== prevY) { dir = scrollY > prevY ? 1 : -1; prevY = scrollY; }
  clearTimeout(idleTimer);
  if (!settle) idleTimer = setTimeout(planSettle, IDLE);
}, { passive: true });
for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(type, stopSettle, { passive: true });
addEventListener('touchstart', () => { touching = true; }, { passive: true });
for (const type of ['touchend', 'touchcancel']) addEventListener(type, () => { touching = false; clearTimeout(idleTimer); idleTimer = setTimeout(planSettle, IDLE); }, { passive: true });

// ===== Мышь для параллакса =====
const mouse = { x: 0, y: 0 }, mouseT = { x: 0, y: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  mouseT.x = (e.clientX / innerWidth) * 2 - 1;
  mouseT.y = -((e.clientY / innerHeight) * 2 - 1);
});

// ===== Выноски на маске =====
const CALLOUT_WIN = { temple: [0.2, 0.09], clasp: [0.4, 0.09], ear: [0.6, 0.09], eyes: [0.79, 0.07] };
const narrow = window.matchMedia('(max-width: 820px)');
function updateCallouts(m) {
  for (const el of callouts) {
    const name = el.dataset.anchor;
    const [c, w] = CALLOUT_WIN[name];
    const o = clamp01((1 - Math.abs(m - c) / w) * 2.2);
    if (o <= 0 || !gl) { el.style.opacity = 0; continue; }
    el.style.opacity = 1;
    const p = gl.project(name), text = $('.callout-text', el);
    const x0 = text.offsetLeft, x1 = x0 + text.offsetWidth, y = text.offsetTop;
    // Излом 45°, дальше линия ложится чертой над текстом
    let d;
    if (narrow.matches) {
      const k = Math.max(0, Math.min(p.x - x0, y - p.y));
      d = `M${p.x} ${p.y}L${p.x - k} ${p.y + k}V${y}H${p.x - k > (x0 + x1) / 2 ? x0 : x1}`;
    } else {
      const toRight = x0 > p.x;
      const near = toRight ? x0 : x1, far = toRight ? x1 : x0, dir = toRight ? 1 : -1;
      const bend = p.x + dir * Math.min(Math.abs(y - p.y), Math.abs(near - p.x));
      d = `M${p.x} ${p.y}L${bend} ${y}H${far}`;
    }
    const path = $('.lead-line path', el), marker = $('.marker', el);
    path.setAttribute('d', d);
    path.style.strokeDashoffset = 1 - smooth(clamp01(o * 1.3));
    marker.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    marker.style.opacity = clamp01(o * 4);
    text.style.opacity = smooth(clamp01((o - 0.35) / 0.5));
  }
}

// ===== Окна в сон на первом экране =====
function updatePeek(m) {
  const o = 1 - smooth(clamp01(m / 0.06));
  peek.style.opacity = o.toFixed(3);
  if (o <= 0 || !gl) return;
  const p = gl.project('window');
  peek.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  peek.style.setProperty('--px', `${(mouse.x * -10).toFixed(1)}px`);
  peek.style.setProperty('--py', `${(mouse.y * 8).toFixed(1)}px`);
}

// ===== Часы сна и активный раздел =====
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return (h < 12 ? h + 24 : h) * 60 + m; };
const cardMin = [];
cards.forEach((card, i) => {
  const t = $('.kicker', card)?.dataset.time;
  cardMin.push(t ? toMin(t) : cardMin[i - 1]); // у сцены без времени — предыдущее
});
// Раздел сцены: data-nav, свой пункт меню или «Ночь» для всего, что до покупки
const buyAt = cards.findIndex((c) => c.id === 'buy');
const cardNav = cards.map((card, i) => card.dataset.nav ?? (navLinks.some((a) => a.dataset.go === card.id) ? card.id : i < buyAt ? 'night' : ''));
let shownMin = -1, shownNav = null, world = '';
function updateTop(camZ, inFlight, covered) {
  const pos = Math.max(0, camZ / GAP - 1), i = Math.min(cards.length - 1, Math.floor(pos)), j = Math.min(cards.length - 1, i + 1);
  const min = Math.round(cardMin[i] + (cardMin[j] - cardMin[i]) * (pos - i));
  if (min !== shownMin) {
    shownMin = min;
    clock.textContent = `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  }
  const nav = inFlight ? cardNav[Math.round(pos)] : '';
  if (nav !== shownNav) {
    shownNav = nav;
    for (const a of navLinks) a.dataset.go === nav ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  }
  const next = inFlight && !covered ? 'in' : 'out';
  if (next !== world) document.body.dataset.world = world = next;
}

// ===== Карточки в полёте =====
function updateCards(camZ, active) {
  let nearest = null, nearestD = Infinity;
  cards.forEach((card, i) => {
    const dist = cardZ[i] - camZ;
    let o;
    if (!active) o = 0;
    else if (dist >= 0) o = Math.pow(clamp01(1 - (dist - 150) / (GAP - 250)), 1.4); // следующая проявляется, только когда текущая улетела
    else o = clamp01(1 + dist / 420);
    if (o < 0.01) {
      if (card.style.visibility !== 'hidden') { card.style.visibility = 'hidden'; card.style.opacity = 0; }
      card.classList.remove('is-focus', 'is-near');
      return;
    }
    card.style.visibility = 'visible';
    card.style.opacity = o.toFixed(3);
    card.style.transform = `translate3d(0, 0, ${(-dist).toFixed(1)}px)`; // место на экране задаёт CSS
    card.style.setProperty('--draw', clamp01(1.25 - Math.max(0, dist) / 700).toFixed(3)); // линии прорисовываются на подлёте
    card.classList.toggle('is-focus', Math.abs(dist) < 60);
    card.classList.toggle('is-near', Math.abs(dist) < 900);
    if (Math.abs(dist) < nearestD) { nearestD = Math.abs(dist); nearest = card; }
  });
  return { nearest, nearestD };
}

const overlays = createOverlays($('#stage'));

// ===== Строка сравнения планов: одна на все четыре сцены =====
const planBar = $('#planbar'), planLinks = $$('a', planBar);
let shownPlan = null;
function updatePlans(nearest, nearestD) {
  const on = nearest?.classList.contains('plan');
  const o = on ? clamp01(1.6 - nearestD / 700) : 0, edge = nearest?.id === 'plans' || nearest?.id === 'plan-stream';
  const shown = on && !edge ? 1 : o; // между планами строка стоит на месте, исчезает только по краям
  planBar.style.opacity = shown.toFixed(3);
  planBar.style.visibility = shown > 0.01 ? 'visible' : 'hidden';
  const id = on ? nearest.id : null;
  if (id === shownPlan) return;
  shownPlan = id;
  for (const a of planLinks) a.dataset.go === id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
}

// ===== Главный цикл =====
const breachCard = $('#breach');
let sm = scrollY, debugAt = null, flash = 0, lastT = 0;
function tick(t = 0) {
  flash = Math.max(0, flash - Math.min(100, t - lastT) / 700); lastT = t;
  runSettle();
  const target = debugAt != null ? debugAt * vh : scrollY;
  if (debugAt != null) sm = target;
  sm += (target - sm) * (Math.abs(target - sm) > vh * 6 ? 0.2 : 0.11);
  if (Math.abs(target - sm) < 0.3) sm = target;
  mouse.x += (mouseT.x - mouse.x) * 0.05;
  mouse.y += (mouseT.y - mouse.y) * 0.05;

  const m = clamp01(sm / maskLen);
  const inFlight = sm > maskLen * 0.985;
  const camZ = camZAt(sm);

  // Вспышка входа: нарастает в конце облёта, гаснет в начале полёта
  const vin = smooth(clamp01((m - 0.86) / 0.13));
  const vout = 1 - smooth(clamp01((sm - maskLen) / (FADE_IN * vh)));
  const white = Math.max(sm <= maskLen ? vin : vout, smooth(flash));
  veil.style.opacity = white.toFixed(3);
  const now = dream?.update(sm) || null;
  updateTop(camZ, inFlight, white > 0.5 || !!now?.paper);

  hero.style.opacity = (1 - clamp01(m / 0.1)).toFixed(3);
  hero.style.visibility = m > 0.1 ? 'hidden' : 'visible';
  updatePeek(m);
  updateCallouts(m);

  const { nearest, nearestD } = updateCards(camZ, inFlight);
  const breach = nearest === breachCard ? clamp01(1 - nearestD / 1200) * 0.7 : 0;

  updatePlans(nearest, nearestD);
  overlays.update(inFlight ? now : null);
  gl?.frame({ mode: inFlight ? 'flight' : 'mask', m, travel: camZ, breach, mouse, dream: now });

  requestAnimationFrame(tick);
}

if (!document.documentElement.classList.contains('static')) {
  layout();
  addEventListener('resize', layout);
  // Ссылка вида …#plans открывает сразу нужную сцену; ?at=3.5 — отладка, позиция в экранах
  const startId = location.hash.slice(1);
  const atRaw = params.get('at');
  const at = focusScroll[atRaw] != null ? focusScroll[atRaw] / vh : parseFloat(atRaw); // ?at=plans или ?at=3.5
  if (focusScroll[startId] != null) { history.scrollRestoration = 'manual'; scrollTo(0, focusScroll[startId]); }
  else if (!Number.isNaN(at)) debugAt = at; // без реального скролла — для скриншотов
  addEventListener('hashchange', () => goTo(location.hash.slice(1)));
  sm = debugAt != null ? debugAt * vh : scrollY;
  requestAnimationFrame(tick);
} else {
  // Без полёта: постер каждого ролика стоит перед своей первой сценой
  for (const { from, clip } of place(CLIPS, cardIds)) {
    const file = fileOf(clip);
    if (!file) continue;
    const img = new Image();
    img.src = `video/${file}.jpg`; img.alt = ''; img.className = clip.paper ? 'still on-white' : 'still'; img.loading = 'lazy';
    cards[from].before(img);
  }
  hero.style.opacity = 1;
}
if (gl && document.documentElement.classList.contains('static')) {
  // Статичный режим: маска стоит на первом кадре, без полёта
  const still = () => { gl.frame({ mode: 'mask', m: 0, travel: 0, mouse: { x: 0, y: 0 } }); updatePeek(0); };
  still(); addEventListener('resize', still);
}
