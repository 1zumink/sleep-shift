// Слои поверх роликов: «стрим» (чат и лайки) и «монтаж» (дорожка с бегунком).
// Какой слой у ролика — поле overlay в clips.js. Всё привязано к времени ролика: ролик играет — слой живёт.
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const FPS = 24, SECONDS = 6;

// [когда появляется (доля ролика), кто, что]
const CHAT = [
  [0.58, 'тимур', 'маша, это ты светишься?'],
  [0.69, 'аня', 'он проснулся'],
  [0.8, 'тимур', 'кто-то ещё зашёл в сон'],
  [0.9, 'аня', 'не шевелитесь!!'],
];
const HEART = '<path d="M12 20.5S3.5 15.4 3.5 9.3A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.5 2.9c0 6.1-8.5 11.2-8.5 11.2z"/>';
const ICONS = [
  '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.8 20 18M8 16.2 20 6"/>',          // ножницы
  '<path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4"/>',                                                             // отмена
  '<path d="M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',                                  // звук
  '<path d="m12 4 8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4"/>',                                                      // слои
];
const svg = (body) => `<svg viewBox="0 0 24 24">${body}</svg>`;

export function createOverlays(stage) {
  const make = (cls, html) => {
    const el = document.createElement('div');
    el.className = `overlay ${cls}`; el.setAttribute('aria-hidden', 'true'); el.innerHTML = html;
    stage.querySelector('#flight').before(el);
    return el;
  };
  const stream = make('ov-stream', `
    <div class="ov-head"><span class="ov-live">эфир</span><span>3 зрителя</span></div>
    <ul class="ov-chat"></ul>
    <div class="ov-likes">${svg(HEART)}<span></span></div>`);
  const edit = make('ov-edit', `
    <div class="ov-bar">${ICONS.map((i) => svg(i)).join('')}<span></span></div>
    <div class="ov-track"><div class="ov-strip"></div><div class="ov-cut"></div><div class="ov-head-line"></div></div>`);

  const list = stream.querySelector('.ov-chat'), likes = stream.querySelector('.ov-likes span');
  const strip = edit.querySelector('.ov-strip'), head = edit.querySelector('.ov-head-line'), code = edit.querySelector('.ov-bar span');
  let stripId = null, chat = null, lines = [];

  function setChat(next) {
    chat = next;
    lines = chat.map(([, who, text]) => {
      const li = document.createElement('li'), b = document.createElement('b');
      li.className = 'off'; b.textContent = who; li.append(b, text);
      return li;
    });
    list.replaceChildren(...lines);
  }

  const show = (el, o) => { el.style.opacity = o.toFixed(3); el.style.visibility = o > 0.01 ? 'visible' : 'hidden'; };

  function update(dream) {
    const it = dream?.main, kind = it?.clip.overlay;
    let o = 0;
    if (kind) {
      const from = it.clip.overlayFrom || 0;
      o = clamp01((dream.mainWeight - 0.7) / 0.3) * (from ? clamp01((it.t - from) / 0.04) : 1);
    }
    show(stream, kind === 'stream' ? o : 0);
    show(edit, kind === 'edit' ? o : 0);
    if (o <= 0.01) return;
    if (kind === 'stream') {
      const next = it.clip.chat || CHAT;
      if (next !== chat) setChat(next);
      lines.forEach((li, i) => li.classList.toggle('off', it.t < chat[i][0]));
      likes.textContent = Math.round(12 + 116 * clamp01((it.t - (it.clip.overlayFrom || 0)) / (1 - (it.clip.overlayFrom || 0))));
    } else if (kind === 'edit') {
      if (stripId !== it.file) { stripId = it.file; strip.style.backgroundImage = `url(video/${stripId}-strip.jpg)`; }
      head.style.transform = `translateX(${(it.t * edit.clientWidth).toFixed(1)}px)`;
      const f = Math.round(it.t * SECONDS * FPS);
      code.textContent = `01:50:${String(Math.floor(f / FPS)).padStart(2, '0')}:${String(f % FPS).padStart(2, '0')}`;
    }
  }
  return { update };
}
