# Mark for Android

A voice assistant for an Android phone or tablet (Android 8 or newer). Open it and the microphone is on. It opens apps, plays songs on YouTube, searches, changes the volume and sets alarms, in English, Tamil or both mixed. Questions are answered by Google Gemini with your own key.

- While another app is open, a small circle stays on the screen and Mark goes on listening. Android asks once for "Display over other apps".
- While a video plays, just speak: Mark notices a voice that is clearly louder than the video, pauses it, beeps, listens, and lets it go on. He notices the loudness, not the words, so begin with "Mark" and give the command after the beep. A small ear for "Hey Mark" ([Vosk](https://alphacephei.com/vosk/), Apache licence; its 71 MB model is fetched once, by itself only on Wi-Fi) helps when you are quieter. Both work on the device. If he misses you, touch the circle.
- In YouTube a title or singer is enough: "Anirudh songs". Mark can not scroll or tap inside other apps yet.
- Mark answers in every app, without his name. So with a Gemini key, everything he hears and does not know as a command is sent to Gemini. "Answer only when I say Mark" in Settings stops that. What you say is turned into text by the speech recognition of the device.
- "Test Gemini" asks one real question with your key and says how it went.
- Settings, "What Mark heard" shows what he heard and did lately, to find faults.
- Mark answers every command by voice, in Tamil if Tamil was chosen or spoken.
- "Amma ku call pannu" calls with the SIM, or with WhatsApp if the tablet has no SIM. He says the name first; touch the circle within two seconds to stop. If he is not sure of the name, he asks. Contacts are read on the device and are not sent to Gemini.
- "Chrome la gold rate search pannu" searches Google in Chrome. Without a Gemini key, a question is looked up on Google.
- Opening apps, searches, calls and songs need no key. The Gemini key is typed in Settings and stays on the device.

GitHub builds `Mark.apk` on each push that changes this folder (workflow "Mark for Android") and tries it on an Android emulator.

`Mark.apk` in this folder is a copy of a tested build, for downloading straight to a tablet. Replace it when a new version is ready.
