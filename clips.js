// Ролики внутри сна. Порядок в списке = порядок на сайте.
// Новый ролик: tools/add-clip.sh ~/Downloads/ролик.mp4 15 — готовит файлы и снимает с него пометку soon.
//   scenes  — id сцен из index.html, которые идут на ролике. Каждой достаётся свой кусок: он играет сам и замирает
//   parts   — доли кусков, если нужны неравные (без него поровну)
//   soon    — ролика ещё нет: вместо него stand (другой готовый ролик) или чистый белый лист
//   paper   — белый кадр: без затемнения, фон подтягивается к цвету сайта, текст графитовый
//   focus   — какая часть кадра видна на узком экране: 0 слева, 1 справа, без поля середина
//   island  — предмет на белом: на телефоне виден целиком, при уходе пролетает мимо камеры
//   overlay — 'stream' (чат и лайки), 'edit' (дорожка монтажа) или ничего
//   overlayFrom — с какой доли ролика показывать слой, 0..1
//   chat    — реплики для 'stream': [доля ролика, кто, что]; без него — реплики про дракона
//   dim     — яркость светлого ролика, 0..1 (без него 1)
export const CLIPS = [
  { id: '06', scenes: ['night', 'asleep'], dim: 0.72 },                              // школьный коридор в цветах
  { id: '10', scenes: ['house'] },                                                   // дом под водой
  { id: '01', scenes: ['coop', 'stream'], overlay: 'stream', overlayFrom: 0.52 },    // дракон в лесу
  { id: '05', scenes: ['dragon'], dim: 0.95 },                                       // полёт на драконе над замком
  { id: '11', scenes: ['kitchen'], dim: 0.85 },                                      // кухня великанов
  { id: '02', scenes: ['dream', 'montage'], overlay: 'edit', overlayFrom: 0.52 },                       // полёт по городу
  { id: '08', scenes: ['change'] },                                                  // водопад с неба
  { id: '12', scenes: ['train'], focus: 0.63 },                                                   // поезд по морю
  { id: '24', scenes: ['roofs'], dim: 0.68, focus: 0.2 },                                        // крыши и бельё
  { id: '03', scenes: ['disobey'] },                                                 // поле на рассвете
  { id: '14', scenes: ['station'], focus: 0.62 },                                                 // вокзал
  { id: '13', scenes: ['hospital'] },                                                // больничный коридор
  { id: '07', scenes: ['law'] },                                                     // красное затмение
  { id: '09', scenes: ['breach'], overlay: 'stream', overlayFrom: 0.2,               // планета падает на город
    chat: [
      [0.26, 'тимур', 'это по сценарию??'],
      [0.4, 'аня', 'нет'],
      [0.54, 'тимур', 'маша, выходи оттуда'],
      [0.68, 'аня', 'это не вырежешь'],
    ] },
  { id: '04', scenes: ['report'] },                                                  // пустой офис
  { id: 'buy', scenes: ['buy'], soon: true, paper: true },                            // чистый лист: маска стоит картинкой в index.html
  { id: '15', scenes: ['plans'], paper: true, island: true },                          // Dream Lite: остров с васильками
  { id: '16', scenes: ['plan-pro'], paper: true, island: true },                       // Shift Pro: остров-город
  { id: '17', scenes: ['plan-coop'], paper: true, island: true },                      // Coop: остров с костром
  { id: '18', scenes: ['plan-stream'], paper: true, island: true },                    // Stream: остров-замок
  { id: '19', scenes: ['cup'], focus: 0.2 },                            // турнир: зал со спящими
  { id: '20', scenes: ['arena'] },                          // турнир: арена внутри сна
  { id: '21', scenes: ['risks', 'faq'], paper: true },                   // пустая ночь: туман
  { id: '22', scenes: ['morning'] },                        // утро: руки снимают маску
  { id: '23', scenes: ['end'], paper: true },                            // маска на подушке, футер
];

// Какой файл показывать: свой, замену или ничего (белый лист)
export const fileOf = (clip) => (clip.soon ? clip.stand || null : clip.id);

// Ролик → номера его сцен [from, to) и куски, на которые он делится
export function place(clips, ids) {
  return clips.map((clip) => {
    const from = ids.indexOf(clip.scenes[0]), n = clip.scenes.length;
    const parts = clip.parts || clip.scenes.map(() => 1 / n);
    let p = 0;
    return { clip, from, to: from + n, cuts: parts.map((w) => (clip.whole ? [0, 1] : [p, (p += w)])) };
  }).filter((r) => r.from >= 0);
}
