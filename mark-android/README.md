# Mark for Android

A voice assistant for an Android phone or tablet (Android 8 or newer). Open it and the microphone is on. It opens apps, plays songs on YouTube, searches, changes the volume and sets alarms, in English, Tamil or both mixed. Questions are answered by Google Gemini with your own key.

- While another app is open, a small circle stays on the screen and Mark goes on listening. Android asks once for "Display over other apps".
- While a song or video plays, Mark does not listen, because listening would stop the sound. Touch the circle to pause it and speak.
- What you say is turned into text by the speech recognition of the device. Unknown words go to Gemini only if you say "Mark" first, his own screen is open, or you ask to open an app he can not find.
- Mark answers every command by voice, in Tamil if Tamil was chosen or spoken.
- "Amma ku call pannu" calls with the SIM, or with WhatsApp if the tablet has no SIM. He says the name first; touch the circle within two seconds to stop. If he is not sure of the name, he asks. Contacts are read on the device and are not sent to Gemini.
- Opening apps, calls and songs need no key. The Gemini key is typed in Settings and stays on the device.

GitHub builds `Mark.apk` on each push that changes this folder (workflow "Mark for Android") and tries it on an Android emulator.

`Mark.apk` in this folder is a copy of a tested build, for downloading straight to a tablet. Replace it when a new version is ready.
