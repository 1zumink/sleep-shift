// Видео внутри сна: раскладка роликов по сценам, загрузка и самостоятельное проигрывание.
// Скролл решает, какая сцена на экране. Время ролика идёт само: кусок сцены играет, замедляется и замирает.
// Рисует mask.js: отсюда он получает две текстуры и степень перехода между ними.
import * as THREE from 'three';
import { place, fileOf } from './clips.js?v=15';

const FPS = 24;
const CROSS = 0.8;        // длина перехода, в экранах
const BRAKE = 1.0;        // за сколько секунд до конца куска начинать тормозить
const SLOWEST = 0.42;     // ниже этой скорости 24 кадра видны поштучно, поэтому дальше сразу стоп
const RIPPLE = 0.9;       // секунд на волну, когда кусок запускается заново
const PAPER = [244, 245, 244];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (t) => t * t * (3 - 2 * t);

export function createDream(clips, ids, { mobile = false } = {}) {
  const sheet = new THREE.DataTexture(new Uint8Array([...PAPER, 255]), 1, 1); // белый лист вместо ролика, которого ещё нет
  sheet.needsUpdate = true;

  const items = place(clips, ids).map((r) => {
    const file = fileOf(r.clip), src = r.clip.src;
    return {
      ...r, file, paper: !!r.clip.paper, s0: 0, s1: 0,
      src: src || (file && `video/${file}${mobile ? '-m' : ''}.mp4`), poster: src || !file ? null : `video/${file}.jpg`,
      video: null, url: null, abort: null, fails: 0, seeking: 0, ready: false,
      tex: null, aspect: 16 / 9, gain: [1, 1, 1],
      head: 0, t: 0, rate: 0, scene: -1, shown: false, manual: false, still: 0, snap: null, snapAt: 0,
    };
  });
  let cross = 0, bounds = [], last = 0;

  function setImage(it, image, w, h) {
    if (it.tex && it.tex !== sheet) it.tex.dispose();
    const t = new THREE.Texture(image);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    it.tex = t; it.aspect = w / h;
  }

  // Белый фон у нейросети чуть серый или жёлтый: меряем углы кадра и подтягиваем их к цвету сайта
  function matchPaper(it, img) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 18;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 32, 18);
    const sum = [0, 0, 0];
    for (const x of [1, 30]) g.getImageData(x, 1, 1, 1).data.slice(0, 3).forEach((v, i) => { sum[i] += v / 2; }); // верхние углы: внизу может лежать предмет
    if (Math.min(...sum) > 170) it.gain = sum.map((v, i) => PAPER[i] / v);
  }

  async function load(it) {
    if (it.abort || !it.src) return;
    const ctl = it.abort = new AbortController();
    if (it.poster) {
      const img = new Image();
      img.onload = () => {
        if (it.abort !== ctl) return;
        if (it.paper) matchPaper(it, img);
        else if (!it.ready) setImage(it, img, img.naturalWidth, img.naturalHeight); // у белых роликов постер не показываем: предмет должен прилететь
      };
      img.src = it.poster;
    }
    try {
      // Целиком в память: старт с любого места не зависит от того, умеет ли сервер отдавать файл по частям
      const res = await fetch(it.src, { signal: ctl.signal });
      if (!res.ok) throw new Error(`${it.src}: ${res.status}`);
      const blob = await res.blob();
      if (it.abort !== ctl) return;
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.addEventListener('loadeddata', () => {
        if (it.video !== v) return;
        v.width = v.videoWidth; v.height = v.videoHeight; // three берёт размер текстуры отсюда
        seek(it, it.head, true);
      }, { once: true });
      v.addEventListener('seeked', () => {
        if (it.video !== v) return;
        it.seeking = 0;
        if (!it.ready) { it.ready = true; setImage(it, v, v.videoWidth, v.videoHeight); }
        else it.tex.needsUpdate = true;
      });
      if (v.requestVideoFrameCallback) {
        const onFrame = () => { if (it.video !== v) return; if (it.ready) it.tex.needsUpdate = true; v.requestVideoFrameCallback(onFrame); };
        v.requestVideoFrameCallback(onFrame);
      } else it.everyFrame = true;
      it.url = URL.createObjectURL(blob);
      it.video = v;
      v.src = it.url; v.load();
    } catch (e) {
      if (e.name === 'AbortError') return;
      console.warn('Ролик не загрузился, пока остаётся постер', e);
      if (++it.fails < 3) setTimeout(() => { if (it.abort === ctl && !it.video) it.abort = null; }, 1500 * it.fails); // обрыв связи: пробуем ещё
    }
  }

  function unload(it) {
    if (!it.abort) return;
    it.abort.abort(); it.abort = null;
    if (it.video) { const v = it.video; it.video = null; v.pause(); v.removeAttribute('src'); v.load(); }
    if (it.url) URL.revokeObjectURL(it.url);
    it.tex?.dispose(); it.snap?.dispose();
    it.url = it.tex = it.snap = null; it.ready = false; it.seeking = 0;
  }

  const length = (it) => (it.video?.duration || 6) - 1.5 / FPS; // чуть раньше конца, чтобы не поймать пустой кадр

  function seek(it, head, force) {
    const v = it.video;
    if (!v || v.readyState < 1 || !v.duration) return;
    const now = performance.now();
    if (!force && it.seeking && now - it.seeking < 600) return;
    const at = (Math.round(head * FPS) + 0.5) / FPS; // середина кадра — без промахов на соседний
    if (!force && Math.abs(v.currentTime - at) < 0.4 / FPS) return;
    it.seeking = now;
    v.currentTime = Math.min(at, v.duration - 0.01);
  }

  // Начать кусок сцены k заново. Если ролик уже на экране, скачок прячем под ту же волну, что между роликами
  function restart(it, k, visible) {
    const head = it.cuts[k][0] * length(it);
    it.still = 0;
    if (Math.abs(head - it.head) < 0.1) return;
    if (visible && it.ready) {
      const c = document.createElement('canvas'); c.width = 960; c.height = Math.round(960 / it.aspect);
      c.getContext('2d').drawImage(it.video, 0, 0, c.width, c.height);
      it.snap?.dispose();
      it.snap = new THREE.CanvasTexture(c); it.snap.colorSpace = THREE.NoColorSpace; it.snap.generateMipmaps = false; it.snap.minFilter = THREE.LinearFilter;
      it.snapAt = performance.now();
    }
    it.head = head;
    seek(it, head, true);
  }

  function run(it, dt, weight, scene) {
    const k = Math.min(it.to, Math.max(it.from, scene)) - it.from, n = it.to - it.from;
    const scenePos = Math.min(n - 1, k);
    if (weight > 0.02 && !it.shown) {
      it.shown = true; it.scene = scenePos;
      if (Math.abs(it.head - it.cuts[scenePos][0] * length(it)) > 0.05) restart(it, scenePos, false);
      it.still = 0;
    } else if (weight <= 0 && it.shown) it.shown = false;
    else if (it.shown && scenePos !== it.scene) {
      const back = scenePos < it.scene;
      it.scene = scenePos;
      if (back) restart(it, scenePos, true); // вперёд ролик просто разгоняется дальше
    }

    const v = it.video, playing = v && !v.paused;
    if (playing && !it.manual && !it.seeking) it.head = v.currentTime;
    const remain = it.cuts[it.scene < 0 ? 0 : it.scene][1] * length(it) - it.head;
    const go = it.shown && weight > 0.12 && remain > 0.03 && it.ready && !document.hidden;
    const want = go ? Math.max(SLOWEST, Math.min(1, remain / BRAKE)) : 0;
    it.rate += (want - it.rate) * Math.min(1, dt * 5);
    if (go) {
      const r = Math.max(SLOWEST, Math.round(it.rate * 20) / 20);
      if (it.manual) { it.head += dt * r; seek(it, it.head); }
      else {
        if (v.playbackRate !== r) v.playbackRate = r;
        if (v.paused && !it.starting) {
          it.starting = true;
          v.play().then(() => { it.starting = false; }).catch((e) => {
            it.starting = false;
            if (e.name === 'NotAllowedError') it.manual = true; // автозапуск запрещён: кадры ведёт таймер
          });
        }
      }
      it.still = Math.max(0, it.still - dt * 0.4);
    } else {
      if (playing) v.pause();
      it.rate = 0;
      if (it.shown && it.ready) it.still = Math.min(1, it.still + dt / 14); // замер, но дышит
    }
    if (it.everyFrame && playing && it.ready) it.tex.needsUpdate = true;
    it.t = clamp01(it.head / length(it));
  }

  // Жест разрешает видео там, где автозапуск был запрещён
  addEventListener('touchend', () => {
    for (const it of items) if (it.manual && it.video) it.video.play().then(() => { it.manual = false; }).catch(() => {});
  }, { passive: true });

  // sceneEnd[i] — где заканчивается остановка у i-й сцены, travel — перелёт между сценами
  function layout({ start, sceneEnd, travel, vh }) {
    cross = CROSS * vh;
    bounds = sceneEnd.map((e) => e + travel / 2);
    items.forEach((it, i) => {
      it.s0 = i ? items[i - 1].s1 : start;
      it.s1 = i === items.length - 1 ? Infinity : bounds[it.to - 1]; // последний ролик держится до конца страницы
    });
  }

  function update(s) {
    if (!items.length) return null;
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    const cur = Math.max(0, items.findIndex((it) => s < it.s1));
    const inside = s > items[0].s0;
    load(items[cur]); // то, что на экране, — вперёд соседей
    items.forEach((it, i) => { const d = i - cur; if (d >= -1 && d <= 2) load(it); else if (d < -2 || d > 3) unload(it); });

    // Граница, у которой мы находимся: вход (0) или между роликами
    let a = null, b = null, mix = 0;
    const edge = (c) => clamp01((s - c) / cross + 0.5);
    if (s < items[0].s0 + cross) { b = items[0]; mix = clamp01((s - items[0].s0) / cross); }
    else {
      a = items[cur];
      if (s > a.s1 - cross / 2) { b = items[cur + 1]; mix = edge(a.s1); }
      else if (cur > 0 && s < items[cur - 1].s1 + cross / 2) { b = a; a = items[cur - 1]; mix = edge(a.s1); }
    }
    const weight = (it) => (it === a ? 1 - mix : 0) + (it === b ? mix : 0);
    let scene = bounds.findIndex((e) => s < e); if (scene < 0) scene = bounds.length - 1;
    items.forEach((it) => run(it, dt, inside ? weight(it) : 0, scene));

    const main = weight(a) >= weight(b) ? a : b;
    const view = (it) => it && (it.tex || it.paper) ? { tex: it.tex || sheet, aspect: it.aspect, paper: it.paper, gain: it.gain, dim: it.clip.dim ?? 1, focus: it.clip.focus ?? 0.5, still: smooth(it.still), island: !!it.clip.island } : null;
    let va = view(a), vb = view(b), solo = false;
    if (a && !b && a.snap) {                                       // кусок запущен заново
      const p = (now - a.snapAt) / 1000 / RIPPLE;
      if (p >= 1) { a.snap.dispose(); a.snap = null; }
      else { vb = va; va = { ...va, tex: a.snap }; mix = smooth(p); solo = true; }
    }
    return { a: va, b: vb, mix, solo, main: main || null, mainWeight: main ? weight(main) : 0, paper: !!main?.paper };
  }

  return { items, layout, update };
}
