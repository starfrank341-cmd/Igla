#!/usr/bin/env bash
# Настройки Android-проекта после `npx cap add android`:
# горизонтальная ориентация и полноэкранный режим без строки состояния.
set -euo pipefail
MAN=android/app/src/main/AndroidManifest.xml
STY=android/app/src/main/res/values/styles.xml
grep -q 'screenOrientation' "$MAN" || \
  sed -i 's#android:name=".MainActivity"#android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"#' "$MAN"
grep -q 'windowFullscreen' "$STY" || \
  sed -i 's#<item name="windowNoTitle">true</item>#<item name="windowNoTitle">true</item>\n        <item name="android:windowFullscreen">true</item>#' "$STY"
echo "Android: ориентация и полноэкранный режим настроены"
