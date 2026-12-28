# Installs Mark on the connected Android device, runs the on-device test, and prints the log and small pictures
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
# The emulator's YouTube hands videos to Chrome, so skip Chrome's welcome screen there
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome'
adb shell dumpsys package com.google.android.youtube | grep versionName
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS
adb logcat -c
adb shell screenrecord --size 1280x800 --bit-rate 1500000 --time-limit 180 /sdcard/film.mp4 &
adb shell am instrument -w com.mark.assistant.test/androidx.test.runner.AndroidJUnitRunner | tee result.txt
adb logcat -d -s Mark MarkTest AndroidRuntime ActivityTaskManager:W | tail -90
adb shell pkill -INT screenrecord; wait
adb pull -q /sdcard/film.mp4 film.mp4 && { echo "FILM-BEGIN"; base64 -w 1000 film.mp4; echo "FILM-END"; }
for n in 1 2 3 4 5; do
  adb pull -q /sdcard/Pictures/$n.png $n.png || continue
  python3 -c "from PIL import Image" 2>/dev/null || pip install -q pillow
  python3 -c "from PIL import Image; i=Image.open('$n.png').convert('RGB'); i.thumbnail((1280,1280)); i.save('$n.jpg',quality=80)"
  echo "PIC-$n-BEGIN"; base64 -w 1000 $n.jpg; echo "PIC-END"
done
grep -q "^OK (" result.txt
