# Игла в стоге — заметки для разработки

3D-игра для Android (поиск игл в стоге сена). Чистый HTML5 + Three.js r169 (лежит локально в `www/vendor`), без сборщика.

- Запуск локально: `cd www && python3 -m http.server 8765`, открыть http://localhost:8765
- Тест в эмуляции телефона: Playwright, `devices['Pixel 7']`, chromium с `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.
  В консоли доступен `window.__game` (admin(...), toolPressed(...), stack, needles, machine, conveyor, camera).
- Структура: `www/js/config.js` (баланс, редкости, улучшения), `state.js` (сохранение в localStorage),
  `haystack.js` (InstancedMesh, колонки с гравитацией), `needles.js`, `conveyor.js`, `machine.js` («Сеноед-3000»),
  `input.js` (камера/тапы), `ui.js` (HUD, магазин, коллекция, админ-меню), `main.js` (цикл и логика).
- Оптимизация: один draw call на стог, выбор пучков через тест луч-сфера, без теней, адаптивный pixelRatio.
- План: обёртка в APK через Capacitor + GitHub Actions.
