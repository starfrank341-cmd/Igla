#!/usr/bin/env bash
# Настройки Android-проекта после `npx cap add android`:
#  - горизонтальная ориентация и полноэкранный режим;
#  - постоянная подпись (keystore/igla.keystore) и растущий versionCode,
#    чтобы новый APK ставился ПОВЕРХ старого без удаления (сохранение не теряется).
set -euo pipefail
MAN=android/app/src/main/AndroidManifest.xml
STY=android/app/src/main/res/values/styles.xml
GRADLE=android/app/build.gradle
VERSION_CODE="${GITHUB_RUN_NUMBER:-1}"
VERSION_NAME="0.4.${VERSION_CODE}"

grep -q 'screenOrientation' "$MAN" || \
  sed -i 's#android:name=".MainActivity"#android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"#' "$MAN"
grep -q 'windowFullscreen' "$STY" || \
  sed -i 's#<item name="windowNoTitle">true</item>#<item name="windowNoTitle">true</item>\n        <item name="android:windowFullscreen">true</item>#' "$STY"

python3 - "$GRADLE" "$VERSION_CODE" "$VERSION_NAME" <<'PY'
import re, sys
path, code, name = sys.argv[1:4]
s = open(path).read()
s = re.sub(r'versionCode \d+', f'versionCode {code}', s)
s = re.sub(r'versionName "[^"]*"', f'versionName "{name}"', s)
if 'signingConfigs' not in s:
    s = s.replace('    buildTypes {', '''    signingConfigs {
        igla {
            storeFile file('../../keystore/igla.keystore')
            storePassword 'iglaigla'
            keyAlias 'igla'
            keyPassword 'iglaigla'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.igla
        }''', 1)
    s = s.replace("            minifyEnabled false\n", "            minifyEnabled false\n            signingConfig signingConfigs.igla\n", 1)
open(path, 'w').write(s)
PY

# иконка (обычная, круглая, адаптивная) и заставка
RES=android/app/src/main/res
for d in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  cp assets/icon/android/mipmap-$d/*.png "$RES/mipmap-$d/"
done
for f in ic_launcher ic_launcher_round; do
  cat > "$RES/mipmap-anydpi-v26/$f.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
XML
done
for d in "$RES"/drawable*; do
  [ -f "$d/splash.png" ] && cp assets/icon/splash.png "$d/splash.png"
done

# версия игры видна в настройках
# FLAVOR=store — сборка для магазина (без админ-меню); иначе — тестовая
FLAVOR="${FLAVOR:-dev}"
echo "window.GAME_BUILD = '${VERSION_NAME}'; window.GAME_FLAVOR = '${FLAVOR}';" > www/version.js
echo "Android: ориентация, полный экран, подпись и версия ${VERSION_NAME} (${VERSION_CODE}, ${FLAVOR}) настроены"
