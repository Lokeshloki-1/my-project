# Mark

A personal voice assistant for Windows 10. You speak English, Tamil or a mix; Gemini answers, and Mark says it aloud.
It is separate from the Hazpo ERP in this repository.

## Install (first time)

1. **Python**: install version 3.10 or newer from https://www.python.org/downloads/. On the first screen, tick **Add python.exe to PATH**.
2. **Gemini key**: have your key ready, or make one at https://aistudio.google.com/apikey.
3. **Mark**: download this branch as a ZIP
   (https://github.com/Lokeshloki-1/my-project/archive/refs/heads/claude/fervent-bohr-myx5vx.zip),
   right-click it, choose **Extract All**, and open the `mark-assistant` folder inside.
4. Double-click **start.bat**. If Windows shows a blue warning, choose **More info > Run anyway**.
5. Notepad opens. Paste your key straight after `GEMINI_API_KEY=`, save, and close Notepad.
6. Mark opens in a window of his own. Press **Start listening** and choose **Allow** for the microphone.

After that, just double-click `start.bat`. Keep its black window open while you use Mark.
Mark uses Microsoft Edge, which is part of Windows 10, or Google Chrome.

## Use

- Press the microphone in the chat box (or **Start listening**), speak, then pause. Your words are sent as soon as you stop for a moment.
- Talk again, press **Esc**, or type to interrupt Mark.
- Press **Play** under an answer to hear it again.
- **Settings**: name, voices, speed, volume, microphone sensitivity.
- **Tamil voice**: Edge usually includes natural Tamil voices. In Chrome, if there is none, Gemini speaks the Tamil, which uses more of your quota.

## Commands

Say them in English, Tamil or a mix. You can give up to five in one sentence.

| Say | What happens |
|---|---|
| Open Chrome, open Telegram | Opens the app. If it is not installed and has a website, opens the website and tells you |
| Close Telegram | Closes its windows, like clicking X. If work is unsaved, the app asks you first |
| Open YouTube, open LinkedIn | Opens the site in your usual browser |
| Search Google for ..., search YouTube for ... | Opens the results |
| Scroll down, scroll up, next tab, previous tab | Works in the window you used last |
| Type ... | Types in that window, in Tamil too. It never presses Enter unless you ask |
| Press enter, volume up, mute, play or pause | Presses that key |
| Take a screenshot | Saves it in **Pictures > Mark** |

Under each answer you see **Done** or **Not done** with the reason. Mark can run only these commands.
Anyone the microphone hears can give them, so press **Stop listening** when you do not need him.

## If something goes wrong

| Problem | What to do |
|---|---|
| Python was not found | Install it again with **Add python.exe to PATH** ticked |
| Gemini did not accept the API key | Open `.env` in the `mark-assistant` folder with Notepad, correct the key, and run `start.bat` again |
| Quota is used up | Wait, or check your limits in Google AI Studio |
| Microphone is blocked | Click the icon left of the address bar and allow it. Also check Windows **Settings > Privacy > Microphone** |
| No voice is heard | Check the volume in Windows and in Settings. Then try **Test English**, or set **Voice** to Gemini |
| It does not hear you, or reacts to noise | Change **Microphone sensitivity** in Settings |
| It interrupts itself | Use headphones, or turn off **Stop speaking when I start talking** |

## Privacy

- The key stays in `.env` on your computer. It is never sent to the page and never committed to Git.
- The service accepts requests only from this computer and only from its own page.
- While listening is on, each piece of speech it hears is sent to Google Gemini. Press **Stop listening** to end that.
- The conversation is kept in your browser until you press **Clear**.

## Files

```
mark-assistant/
  start.bat            installs what is needed and starts Mark
  .env.example         copied to .env, which holds your key
  server/main.py       the local Python service (FastAPI)
  server/gemini.py     everything sent to Gemini
  server/desktop.py    finds and controls apps, windows, keys. Only the commands listed above
  web/index.html       the page            web/style.css      how it looks
  web/app.js           conversation, settings, state
  web/listener.js      microphone, detects when you speak    web/mic-worklet.js   reads the sound
  web/speaker.js       speaks the answers                    web/core.js          the animated core
  tests/               python -m pytest (after: pip install -r requirements-dev.txt)
```

## Phases

| Phase | Status |
|---|---|
| 1. Gemini, speech to text, text to speech | Done |
| 2. Wake word ("Hey Mark") | Next |
| 3. Desktop automation | Done, except clicking with the mouse |
| 4. Camera vision | Not started |
| 5. Hand gestures | Not started |
| 6. Everything together | Not started |
