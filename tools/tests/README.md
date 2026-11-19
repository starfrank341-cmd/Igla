# Проверочные скрипты (Playwright)

Сервер игры: `cd www && python3 -m http.server 8765`; для `shot_model.js` — сервер из корня репо на `:8770`.
Запуск: `node tools/tests/<скрипт>.js`. Снимки складываются в `tools/tests/out/` (не коммитится).
В swiftshader кадр долгий (до секунд), поэтому скрипты ждут с запасом.

| Скрипт | Что проверяет |
|---|---|
| `shot_model.js` | Снимок одной модели в `tools/viewer.html` (стыки, текстуры). |
| `perf_stats.js` | Вызовы отрисовки и треугольники (вид с торговцем, ферма), ночные кадры, ползунок чувствительности. |
| `cull_compare.js` | Отсев пучков стога: кадры с отсевом и без в одном сеансе (сравнить попиксельно). |
| `quality_levels.js` | Высокая/Средняя/Низкая: нагрузка и снимки с одного ракурса. |
| `shell_compare.js` | Дальняя оболочка стога против пучков на 35/50/70 м (снимки `sh_*_clumps/shell`). |
| `fps_compare.js` | FPS у стога и издалека; запустить на двух портах (старая копия `git archive <коммит> www` и новая). |
| `conveyor_build.js` | Стройка ленты: авто-продолжение, поворот тупикового конца, углы, вход в скупку. |
| `farm_play.js` | Ферма: стройка грядок, посадка, созревание, сбор, продажа, сохранение/загрузка, панель настроек. |
| `farm_load.js` | Нагрузка от 20 спелых грядок и панель «Посадка». |
| `gameplay_smoke.js` | Тапы по стогу и поджог — что нет ошибок на странице. |

Попиксельное сравнение для `cull_compare.js`:
```
python3 -c "from PIL import Image, ImageChops; a=Image.open('tools/tests/out/cmp_on_side.png'); b=Image.open('tools/tests/out/cmp_off_side.png'); print(sum(ImageChops.difference(a.convert('L'), b.convert('L')).histogram()[40:]))"
```
