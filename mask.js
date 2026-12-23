// WebGL-часть: маска для сна (models/mask.glb, собирает tools/build-mask.py), ролики внутри неё и тёмный фон со звёздами про запас.
// script.js каждый кадр вызывает gl.frame({ mode, m, travel, breach, mouse, dream }).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const TAU = Math.PI * 2;
const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- Маска ----------
// θ = 0 — лицо (+z), ±π/2 — уши, π — затылок. Свет уже запечён в текстурах, поэтому ламп в сцене нет.
// Якоря выносок лежат в самой модели; эти числа — их копия на время загрузки.
const ANCHORS = { temple: [0.914, 0.13, 0.602], ear: [-1.119, -0.085, -0.061], eyes: [0.494, 0.075, 1.167], window: [0.555, 0.06, 1.13], clasp: [-0.188, 0, -1.169] };

function loadMask(url, onReady) {
  const group = new THREE.Group();
  const anchors = Object.fromEntries(Object.entries(ANCHORS).map(([k, v]) => [k, new THREE.Vector3(...v)]));
  new GLTFLoader().load(url, ({ scene }) => {
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (anchors[o.name]) o.getWorldPosition(anchors[o.name]);
      if (!o.isMesh) return;
      const map = o.material.map;
      if (map) map.anisotropy = 8;
      const vertexColors = !!o.geometry.attributes.color;     // мелкие детали: свет в цвете вершин
      o.material = map || vertexColors
        ? new THREE.MeshBasicMaterial({ map, vertexColors, side: THREE.DoubleSide })
        : new THREE.MeshBasicMaterial({ color: '#f41c12', side: THREE.DoubleSide }); // тёплая точка — единственный цвет на маске
    });
    group.add(scene);
    onReady(true);
  }, undefined, (e) => { console.warn('Модель маски не загрузилась', e); onReady(false); });
  return { group, anchors };
}

// ---------- Звёзды: фон для сцен, которым не досталось ролика ----------
const L = 120; // длина «петли» фона в юнитах

const pointsVert = /* glsl */`
  attribute float aSize; attribute vec3 aColor;
  uniform float uOff, uL, uSpeed, uPx;
  varying vec3 vColor; varying float vA;
  void main() {
    vec3 p = position;
    p.z = -(uL - mod(p.z + uOff * uSpeed, uL));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float d = -mv.z;
    vA = smoothstep(uL, uL * 0.6, -p.z) * smoothstep(0.3, 4.0, d);
    vColor = aColor;
    gl_PointSize = aSize * uPx / max(d, 0.1);
    gl_Position = projectionMatrix * mv;
  }`;
const pointsFrag = /* glsl */`
  uniform float uOpacity;
  varying vec3 vColor; varying float vA;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, r);
    gl_FragColor = vec4(vColor, a * a * vA * uOpacity);
  }`;

function makePoints({ n, rMin, rMax, colors, size, speed }) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
  const pal = colors.map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, r = rMin + Math.sqrt(Math.random()) * (rMax - rMin);
    pos.set([Math.cos(a) * r, Math.sin(a) * r, Math.random() * L], i * 3);
    const c = pal[(Math.random() * pal.length) | 0];
    col.set([c.r, c.g, c.b], i * 3);
    sz[i] = size * (0.4 + Math.random() * 1.2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({
    vertexShader: pointsVert, fragmentShader: pointsFrag,
    uniforms: { uOff: { value: 0 }, uL: { value: L }, uSpeed: { value: speed }, uPx: { value: 300 }, uOpacity: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

// ---------- Видео сна: два ролика и рябь между ними ----------
const PAPER = [244 / 255, 245 / 255, 244 / 255];
const dreamFrag = /* glsl */`
  uniform sampler2D uA, uB;
  uniform vec2 uHas; uniform vec3 uAspect; // экран, ролик A, ролик B
  uniform float uMix, uTime, uShake; uniform vec2 uDim, uPaper, uIsland, uZoom, uMouse, uFocus;
  uniform vec3 uGainA, uGainB;
  varying vec2 vUv;
  const vec3 PAPER = vec3(${PAPER.map((v) => v.toFixed(5)).join(', ')});
  vec3 clip(sampler2D tex, vec2 uv, float aspect, float island, float zoom, vec3 gain, float focus) {
    vec2 k = uAspect.x > aspect ? vec2(1.0, aspect / uAspect.x) : vec2(uAspect.x / aspect, 1.0);
    k *= mix(1.0, max(1.0, 0.6 / k.x), island);          // узкий экран: остров на белом отодвигаем, чтобы влез целиком
    float cx = k.x < 1.0 ? clamp(focus, k.x * 0.5, 1.0 - k.x * 0.5) : 0.5; // узкий экран: какая часть кадра видна
    uv = (uv - 0.5) * k * 0.97 / zoom + vec2(cx, 0.5) + uMouse;    // запас по краям, чтобы рябь не вытянула кромку
    vec3 c = min(texture2D(tex, uv).rgb * gain, vec3(1.0));
    float w = min(c.r, min(c.g, c.b));                   // следы сжатия на белом: почти белое сводим в цвет сайта
    c = mix(c, PAPER, island * smoothstep(0.925, 0.948, w));
    vec2 e = smoothstep(vec2(0.0), vec2(0.14), uv) * smoothstep(vec2(0.0), vec2(0.14), 1.0 - uv);
    return mix(c, PAPER, island * (1.0 - e.x * e.y));
  }
  void main() {
    vec2 p = (vUv - 0.5) * vec2(uAspect.x, 1.0);
    float d = length(p), far = length(vec2(uAspect.x, 1.0)) * 0.5;
    const float SOFT = 0.38;
    float front = mix(-SOFT, far + SOFT, uMix);          // волна идёт от центра к краям
    float local = smoothstep(-SOFT, SOFT, front - d);
    float env = sin(3.14159 * uMix);
    float x = (d - front) * 3.0;
    float ring = sin((d - front) * 26.0) * exp(-x * x);
    vec2 off = (p / max(d, 1e-3)) * ring * env * 0.016;
    vec2 wob = vec2(sin(p.y * 9.0 + uTime * 1.3), cos(p.x * 8.0 + uTime * 1.1));
    off += wob * (env * 0.004 + uShake * 0.006);
    vec2 uv = vUv + off;
    // Кадры сна приглушаем, а низ и верх — сильнее: там текст и меню. Белые кадры не трогаем
    float shade = 0.88 * mix(0.42, 1.0, smoothstep(0.0, 0.6, vUv.y)) * mix(1.0, 0.62, smoothstep(0.8, 1.0, vUv.y));
    vec3 a = clip(uA, uv, uAspect.y, uIsland.x, uZoom.x, uGainA, uFocus.x) * mix(uDim.x * shade, 1.0, uPaper.x);
    vec3 b = clip(uB, uv, uAspect.z, uIsland.y, uZoom.y, uGainB, uFocus.y) * mix(uDim.y * shade, 1.0, uPaper.y);
    float m = uHas.x < 0.5 ? 1.0 : (uHas.y < 0.5 ? 0.0 : local);
    float alpha = mix(uHas.x, uHas.y, local);
    vec3 c = mix(a, b, m);
    c += ring * env * 0.05 * (1.0 - uPaper.x * uPaper.y); // блик на гребне
    gl_FragColor = vec4(c, alpha);
  }`;
function makeDream() {
  const blank = new THREE.DataTexture(new Uint8Array([14, 15, 15, 255]), 1, 1);
  blank.needsUpdate = true;
  const v2 = (x = 0) => ({ value: new THREE.Vector2(x, x) }), v3 = () => ({ value: new THREE.Vector3(1, 1, 1) });
  const m = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: dreamFrag, transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      uA: { value: blank }, uB: { value: blank }, uHas: v2(), uAspect: v3(),
      uMix: { value: 0 }, uTime: { value: 0 }, uShake: { value: 0 },
      uDim: v2(1), uPaper: v2(), uIsland: v2(), uZoom: v2(1), uMouse: v2(), uFocus: v2(0.5), uGainA: v3(), uGainB: v3(),
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.visible = false;
  return { mesh, u: m.uniforms, blank };
}

// ---------- Камера облёта маски ----------
// m — прогресс фазы маски 0..1. az — угол вокруг маски, y — высота, d — дистанция, t — куда смотрим,
// sx — сдвиг камеры вбок: маска уходит в другую сторону и освобождает место выноске.
const KEYS = [
  { m: 0.00, az: 0.5, y: 0.5, d: 4.5, t: [0, -0.02, 0], sx: 0 },
  { m: 0.20, az: 1.15, y: 0.35, d: 4, t: [0, 0, 0], sx: 0.9 },
  { m: 0.40, az: 2.75, y: 0.6, d: 3.9, t: [0, 0, 0], sx: -0.9 },
  { m: 0.60, az: 4.45, y: 0.05, d: 4, t: [0, -0.05, 0], sx: 0.9 },
  { m: 0.78, az: TAU + 0.18, y: 0.2, d: 3.9, t: [0, 0, 0], sx: -0.9 },
  { m: 1.00, az: TAU + 0.4, y: 0.08, d: 1.05, t: [0.42, 0.08, 1.0], sx: 0 },
];
function camAt(m, out, look) {
  let i = 0;
  while (i < KEYS.length - 2 && m > KEYS[i + 1].m) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = smooth(clamp01((m - a.m) / (b.m - a.m)));
  const az = lerp(a.az, b.az, t), d = lerp(a.d, b.d, t), y = lerp(a.y, b.y, t);
  out.set(Math.sin(az) * d, y, Math.cos(az) * d);
  look.set(lerp(a.t[0], b.t[0], t), lerp(a.t[1], b.t[1], t), lerp(a.t[2], b.t[2], t));
  return lerp(a.sx, b.sx, t);
}

// ---------- Публичный API ----------
export function createGL(canvas, { mobile = false, onMask = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 400);

  const mask = loadMask('models/mask.glb?v=15', onMask);
  scene.add(mask.group);

  const stars = makePoints({ n: mobile ? 900 : 1800, rMin: 4, rMax: 40, colors: ['#ffffff', '#c9cecb'], size: 0.1, speed: 0.35 });
  scene.add(stars);

  const dreamPlane = makeDream();
  scene.add(dreamPlane.mesh);

  const bgPaper = new THREE.Color('#f4f5f4'), bgDream = new THREE.Color('#0e0f0f');

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 58 : 42;
    camera.updateProjectionMatrix();
    const px = h * renderer.getPixelRatio() * 0.9;
    stars.material.uniforms.uPx.value = px;
  }
  resize();
  window.addEventListener('resize', resize);

  const tmp = new THREE.Vector3(), look = new THREE.Vector3(), wp = new THREE.Vector3();
  let time = 0, last = performance.now();

  // Позиции якорей выносок в пикселях
  function project(name) {
    wp.copy(mask.anchors[name]);
    mask.group.localToWorld(wp);
    const facing = tmp.copy(wp).sub(camera.position).normalize().dot(wp.clone().normalize()) < 0.15;
    wp.project(camera);
    return { x: (wp.x * 0.5 + 0.5) * canvas.clientWidth, y: (-wp.y * 0.5 + 0.5) * canvas.clientHeight, visible: facing && wp.z < 1 };
  }

  function frame({ mode, m = 0, travel = 0, breach = 0, mouse = { x: 0, y: 0 }, dream = null }) {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    time += dt;

    const inMask = mode === 'mask';
    mask.group.visible = inMask;

    if (inMask) {
      let sx = camAt(m, camera.position, look);
      let sy = 0;
      // На вертикальном экране выноска стоит под маской, поэтому сдвигаем не вбок, а вверх
      if (camera.aspect < 0.9) {
        const near = smooth(clamp01((m - 0.8) / 0.2));       // вход в маску: сдвиги убираем
        const start = 1 - smooth(clamp01(m / 0.2));
        camera.position.multiplyScalar(1 + (0.12 + 0.28 * start) * (1 - near));
        sx = 0; sy = -0.42 * (1 - near) * (1 - start) - 0.02 * start;
      } else if (camera.aspect < 1.7) {
        // Узкое окно: отходим, чтобы маска не заходила под текст
        const k = 1 + (1.7 / camera.aspect - 1) * (1 - smooth(clamp01((m - 0.8) / 0.2)));
        camera.position.multiplyScalar(k); sx *= k;
      }
      camera.lookAt(look);
      camera.translateX(sx); camera.translateY(sy);
      mask.group.rotation.y = Math.sin(time * 0.35) * 0.05 + mouse.x * 0.12 * (1 - m);
      mask.group.rotation.x = Math.sin(time * 0.27) * 0.02 + mouse.y * 0.06 * (1 - m);
    } else {
      camera.position.set(mouse.x * 0.25, mouse.y * 0.15, 0);
      camera.lookAt(mouse.x * 0.1, mouse.y * 0.05, -10);
    }

    // Фон
    const space = inMask || dream?.a || dream?.b ? 0 : 1; // ролик есть — звёзд не видно

    const du = dreamPlane.u;
    dreamPlane.mesh.visible = !inMask && !!dream && !!(dream.a || dream.b);
    if (dreamPlane.mesh.visible) {
      const { a, b } = dream;
      // Замерший кадр чуть приближается; остров на белом при уходе пролетает мимо камеры
      const zoom = (it, leaving) => it ? 1 + it.still * 0.045 + (it.island ? leaving * leaving * 1.6 : 0) : 1;
      du.uA.value = a ? a.tex : dreamPlane.blank; du.uB.value = b ? b.tex : dreamPlane.blank;
      du.uHas.value.set(a ? 1 : 0, b ? 1 : 0);
      du.uAspect.value.set(camera.aspect, a ? a.aspect : 1, b ? b.aspect : 1);
      du.uDim.value.set(a?.dim ?? 1, b?.dim ?? 1);
      du.uFocus.value.set(a?.focus ?? 0.5, b?.focus ?? 0.5);
      du.uPaper.value.set(a?.paper ? 1 : 0, b?.paper ? 1 : 0);
      du.uIsland.value.set(a?.island ? 1 : 0, b?.island ? 1 : 0);
      du.uZoom.value.set(zoom(a, dream.solo || !b ? 0 : dream.mix), zoom(b, 0));
      du.uGainA.value.fromArray(a?.gain || [1, 1, 1]); du.uGainB.value.fromArray(b?.gain || [1, 1, 1]);
      du.uMouse.value.set(mouse.x * 0.007, mouse.y * 0.007);
      du.uMix.value = dream.mix; du.uTime.value = time; du.uShake.value = breach;
    }

    stars.visible = space > 0.001;
    stars.material.uniforms.uOff.value = travel * 0.01 + time * 0.35;
    stars.material.uniforms.uOpacity.value = 0.7 * space;

    renderer.setClearColor(inMask ? bgPaper : bgDream, 1);
    renderer.render(scene, camera);
  }

  return { frame, project, resize };
}
