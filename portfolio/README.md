# Portfolio

A plain website: no build step. Edit your details and the clone's saved answers in `data.js`.

- `index.html`, `style.css`: the page. `app.js`: the clone, voice and mic. `prompt.js`: what the AI is told.
- `robot.html`, `robot3d.js`, `robot-voice.js`, `robot-chat.js`: the robot on its own page, and the voice chat with him (`robot-chat.js` is what the AI is told). `robot-products.js`: the eight software products Lucy presents, as tabs that open by voice or touch; edit their words there.
- `face3d.js`: the face and its liquid effect. `story.js`: the scroll story.

## Gemini voice on your own device

Put `GEMINI_API_KEY=your-key` in a file named `.env` next to `server.mjs`, run `node server.mjs`, and open the link it shows.
Live Server ("Go Live") has no backend, so Gemini can't work there.

## Gemini voice on Netlify

The key stays on the server, in `../netlify/functions/`. Never write it in these files.

1. Get a key at https://aistudio.google.com/apikey
2. On https://app.netlify.com choose **Add new project > Import an existing project > GitHub**, and pick this repository and branch.
   `netlify.toml` already holds the settings. (Drag and drop shows the page but does not set up the Gemini part.)
3. In **Project configuration > Environment variables** add `GEMINI_API_KEY` with your key, marked as secret.
4. **Deploys > Trigger deploy**.

The `[ Voice 1 ]` button then goes through Gemini's voices (Charon, Algenib, Orus, Fenrir) and the device's own.
Without a key, or if Gemini is busy, the device's voice and the saved answers in `data.js` step in.
Every answer uses your Gemini quota, so set a spending limit in Google if you turn billing on.

## Credit

The robot's armour (silver; red and gold when his chest is touched) is based on ["Iron Man mark 7"](https://sketchfab.com/3d-models/iron-man-mark-7-6913c1ef4e62485f8d206f6ebafe34f6) by [codyc2228](https://sketchfab.com/codyc2228), [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Changed: joints added, recoloured to silver, own head. Keep this credit on the page.

The chat box burns when the light from both his hands is held on it, and comes back when you show a finger heart (`robot-burn.js`). A pinch picks him up and carries him anywhere on the screen; a pinch with both hands changes his size.

Gesture control ends after 40 seconds (`LASTS` in `robot-hands.js`), or when you say "gesture control off" or press its button; "gesture control on" brings it back. With several people before the camera he follows the nearest one. When it ends he says so and how to open Lucy, and goes on talking with you. "Open Lucy", or just her name, turns the screen black at any time and brings the second assistant, LUCY (`robot-lusy.js`; her names and commands are in `robot-voice.js`). Her moving ball, `lusy/orb.mp4`, is third-party art and not in this repository; without it a drawn ball is shown. `robot-hud.js` draws the hologram LUCY at the left before the wires are cut. Gesture control is not shown until he stands. Both assistants answer in the language you speak; "speak in Hindi" (or Tamil, French, Japanese and so on, `robot-tongues.js`) also sets the language the mic listens in. The box to type in is hidden until you say "search box" (`robot-voice.js`). The mic and the camera open by themselves when he stands.

Gesture control (`robot-hands.js`) uses the MediaPipe Tasks Vision hand and body readers by Google in `hands/`, [Apache License 2.0](hands/LICENSE). The camera picture stays on the device. Once the robot stands, it copies your arms, hands, head, body and legs as in a mirror.
