# Portfolio

A plain website: no build step. Edit your details and the clone's saved answers in `data.js`.

- `index.html`, `style.css`: the page. `app.js`: the clone, voice and mic. `prompt.js`: what the AI is told.
- `face3d.js`: the face and its liquid effect. `story.js`: the scroll story.

## Gemini voice (needs your own site on Netlify)

The key stays on the server, in `../netlify/functions/`. Never write it in these files.

1. Get a key at https://aistudio.google.com/apikey
2. On https://app.netlify.com choose **Add new project > Import an existing project > GitHub**, and pick this repository and branch.
   `netlify.toml` already holds the settings. (Drag and drop shows the page but does not set up the Gemini part.)
3. In **Project configuration > Environment variables** add `GEMINI_API_KEY` with your key, marked as secret.
4. **Deploys > Trigger deploy**.

The `[ Voice 1 ]` button then goes through Gemini's voices (Charon, Algenib, Orus, Fenrir) and the device's own.
Without a key, or if Gemini is busy, the device's voice and the saved answers in `data.js` step in.
Every answer uses your Gemini quota, so set a spending limit in Google if you turn billing on.
