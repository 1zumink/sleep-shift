# Промпты роликов Sleep-Shift
Все ролики сделаны через Higgsfield: видео **Kling 4.5 Preview** (1080p, 6 секунд, 16:9, 15 кредитов), кадры **GPT Image 2.6** (2K, 2 кредита).

## Переделать ролик
1. Поправь запрос в `video/new/prompts/vNN.txt` (для кадра `sNN.txt`).
2. Запусти `video/new/gen-video.sh NN` и допиши начальный и конечный кадр, если они указаны ниже: `--start-image frames/… --end-image frames/…`. `TAKE=b` перед командой сохранит второй дубль рядом.
3. Подключи: `tools/add-clip.sh video/new/NN.mp4 NN`.

Для сайта 21 и 23 чуть обработаны: `21-site.mp4` без голубого оттенка, `23-site.mp4` с ровным белым фоном. Подключать нужно их.

Номера генераций записаны в `video/new/log.md`. Кадры лежат в `video/new/frames/`.

## Что сработало
- Для предмета на белом: первый кадр чистый белый, последний готовая картинка. Предмет прилетает сам и встаёт точно на место.
- Последняя секунда почти неподвижна: на ней сайт замирает.
- Главное держать в центре: на телефоне видна середина кадра.

## Планы: 4 куска сна на белом

**15 · Dream Lite** (начало `white.jpg`, конец `15-end.jpg`)
> Single continuous shot, locked camera, pure seamless white studio void. The frame starts completely empty and white. A tiny floating island appears far away in the exact center, drifts straight toward the camera, turning slowly, grows larger, slows down softly and comes to rest hovering in the center. It is a chunk of dark rock with hanging roots, carrying a torn piece of a school corridor with checkered tiles, a wall fragment with an old locker and wild grass. All cornflower buds are closed; as the island settles, exactly two blue cornflowers slowly open. The grass breathes in a light breeze. The white background stays perfectly clean. In the final second everything is almost perfectly still. Photorealistic, macro detail.

**16 · Shift Pro** (начало `white.jpg`, конец `16-end.jpg`)
> Single continuous shot, locked camera, pure seamless white studio void. The frame starts completely empty and white. A tiny floating island appears far away in the exact center, drifts straight toward the camera, turning slowly, grows larger, slows down softly and comes to rest hovering in the center. It carries a dense miniature city of grey concrete towers with warm lit windows; as it approaches, the towers keep rising taller, floor by floor. The rock below is a thin pale hollow shell, and fine dust pours down from it in a slow thin stream. The white background stays perfectly clean. In the final second everything is almost perfectly still. Photorealistic, macro detail.

**17 · Coop** (начало `white.jpg`, конец `17-end.jpg`)
> Single continuous shot, locked camera, pure seamless white studio void. The frame starts completely empty and white. A tiny floating island appears far away in the exact center, drifts straight toward the camera, turning slowly, grows larger, slows down softly and comes to rest hovering in the center. It carries a pine forest clearing with a campfire and six flat sitting stones, thin mist between the trees. A deep crack in the dark rock below shines with orange firelight that pulses slowly like breath; the flames flicker softly. The white background stays perfectly clean. In the final second everything is almost perfectly still. Photorealistic, macro detail.

**18 · Stream** (начало `white.jpg`, конец `18-end.jpg`)
> Single continuous shot, locked camera, pure seamless white studio void. The frame starts completely empty and white. A tiny floating island appears far away in the exact center, drifts straight toward the camera, turning slowly, grows larger, slows down softly and comes to rest hovering in the center. It is a small white stone castle with blue roofs on a chunk of dark rock with hanging roots. As it settles, hundreds of tiny windows light up warmly one after another. The white background stays perfectly clean. In the final second everything is almost perfectly still. Photorealistic, macro detail.

## Турнир

**20 · Арена внутри сна** (начало `20-start.jpg`, конец `20-end.jpg`)
> Single continuous first-person shot, locked camera, inside a vast dream arena of dark still water and concrete. My hand rises into the frame from the lower right, and heavy concrete slabs lift out of the water and lock together into a bridge under my feet, block by block; at the same time a second bridge assembles from the far side, where five figures of white light stand. The two bridges grow toward each other and freeze a moment before contact. Water ripples calm down. In the final second everything is still. Photorealistic, epic scale, graphite, white and grey.

**19 · Зал снаружи** (начало `19-end.jpg`)
> Single continuous shot, slow smooth camera glide forward through the center aisle of a large minimal white hall. Ten people sleep motionless on low white beds, breathing gently, wearing graphite fabric sleep masks. The small orange-red dots at the temples pulse softly one after another. The silent audience in shadow barely moves. The camera slows down and stops; in the final second everything is still. Photorealistic, calm, soft diffused light.

## Сны в истории ночи

**10 · Дом под водой**
> Single continuous first-person shot, slowly floating forward underwater through a cozy old apartment completely filled with clear turquoise water. Sunbeams fall through the windows and draw moving light patterns on patterned wallpaper. A lamp glows softly, books and a teacup drift weightless, small silver fish pass through a doorway. My own hand reaches forward and gently pushes a floating chair aside. The movement slows down and settles in front of a large bright window. Photorealistic, cinematic, dreamlike calm.

**11 · Кухня великанов**
> Single continuous first-person shot from the height of a tiny child, slowly walking across a wooden kitchen table that is as large as a town square. Giant porcelain cups rise like towers, steam drifts above them like clouds, a sugar cube is the size of a car, morning sun shines through a lace curtain high above. An enormous kind elderly hand carefully places a cherry pie on the horizon. The camera stops and looks up at it. Photorealistic, warm light, shallow haze, strong sense of scale.

**12 · Поезд по морю**
> Single continuous first-person shot from the open front of an old train gliding along rails hidden just under the surface of a perfectly calm shallow sea. The water mirrors a pastel sunrise sky, a line of lonely street lamps stands in the water and passes by on both sides. Gentle ripples spread from the wheels. The train slows down smoothly and stops beside a small empty platform standing in the sea. Photorealistic, quiet, vast, soft pink and blue light.

**24 · Крыши и бельё**
> Single continuous first-person shot, running fast across sunny old city rooftops among long lines of white bed sheets blowing in the wind. My hands push the sheets aside one by one, light flashes through the fabric. At the edge of the roof I jump and glide in slow motion over a narrow street, weightless, with rooftops stretching to the horizon. The glide becomes slower and slower until it almost hangs in the air. Photorealistic, bright summer light, joyful energy.

## Непрожитое: между телефоном и прорывом

**13 · Больничный коридор**
> Single continuous first-person shot, slowly walking down a long quiet hospital corridor at night, pale green walls, cold ceiling lights, polished floor with reflections. At the far end an elderly man in a grey cardigan sits on a chair by a window. The camera comes closer, he slowly raises his head and looks straight at me with a polite, empty, unfamiliar gaze. The camera stops. Photorealistic, restrained, silent, deeply human.

**14 · Вокзал**
> Single continuous first-person shot, hurrying through a huge old railway station hall full of blurred passing people in grey coats. I look down at a blank white paper ticket in my hand, then up at a giant departure board whose flaps keep turning and stay blank. One by one the people disappear, the hall becomes empty, and the camera stands still under a large clock without hands. Photorealistic, cold morning light, growing unease.

## Риски, утро, футер

**21 · Пустая ночь**
> Single continuous shot, very slow push forward through an endless soft pale grey fog. The space is quiet, empty and even, with only a barely visible horizon line and a slow drift of mist. Gradually the movement fades until the image is almost completely still. Photorealistic, minimal, silent.

**22 · Утро** (начало `22-start.jpg`, конец `22-end.jpg`)
> Single continuous first-person shot lying in bed. My hands slowly lift the soft graphite sleep mask away from my eyes, turn it around and lower it gently onto the white blanket in front of me, and rest there. Bright soft morning light fills the white bedroom, the white curtain moves in the breeze. In the final second hands and camera are still. Photorealistic, natural, tender light.

**23 · Маска на подушке, футер** (начало `23-start.jpg`, конец `23-end.jpg`)
> Single continuous locked shot. An empty white pillow against a clean bright white wall. A soft graphite fabric sleep mask falls slowly from above, lands in the center of the pillow and sinks softly into it, the fabric folds around it. The small orange-red dot at the temple glows once. The wall stays perfectly clean and white. The final two seconds are completely still. Photorealistic, soft morning light.
