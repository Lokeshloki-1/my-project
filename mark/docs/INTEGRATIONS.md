# Connecting accounts

Only OpenAI is required. Connect the rest when you need them, on the **API integrations** page. Webhooks (WhatsApp, Twilio) need the backend online at a public `https` address set as `PUBLIC_URL`. For a test from your own computer, use a tunnel such as `cloudflared tunnel --url http://localhost:8000`.

## OpenAI

1. Create a key at https://platform.openai.com/api-keys and add credit under Billing.
2. Put it in the backend's environment as `OPENAI_API_KEY` and restart.
3. Set a monthly spending limit there. Voice and AI calls cost more than text.

The models are set by `OPENAI_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `OPENAI_VOICE_MODEL` and `OPENAI_CALL_MODEL`. If OpenAI says your account can't use one, choose another from your account's model list. The voice and call models must be Realtime models.

## Gmail and Google Calendar

1. In https://console.cloud.google.com create a project and enable **Gmail API** and **Google Calendar API**.
2. Set up the OAuth consent screen: External, and add your own address as a test user.
3. Create credentials → OAuth client ID → Web application. The redirect URI must be exactly `{PUBLIC_URL}/api/integrations/google/callback`.
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the backend and restart.
5. Press **Connect Google** and tick every permission.

While the Google app is in *Testing*, only test users can connect, and Google ends the connection after 7 days. Reading Gmail is a restricted permission, so opening Mark to the public needs Google's verification and a security assessment.

## WhatsApp Business Cloud API

You need a Meta Business account and a phone number that is **not** in use in the WhatsApp app.

1. In https://developers.facebook.com/apps create a Business app and add **WhatsApp**.
2. Under WhatsApp → API Setup, copy the **Phone number ID** and add your real number.
3. In Business Settings → System Users, create a system user, give it the app and the WhatsApp account, and generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`. The token on the API Setup page ends after 24 hours.
4. Copy the **App secret** from App settings → Basic.
5. Enter all three in Mark. He tests them and shows a callback URL and verify token.
6. In WhatsApp → Configuration, paste both, then subscribe to **messages**. Delivered and read marks come from here.

Meta may ask for business verification and charges for some messages. Outside the 24-hour window you need an approved template (WhatsApp Manager → Message templates). Then say, for example, “send Anand the order_ready template”.

## Telegram

1. Open https://t.me/BotFather, send `/newbot` and copy the token into Mark.
2. Mark shows a line like `/link ABC123`. Send it to your bot. Now only you can instruct Mark there.
3. In Telegram, just write what you want. `/status` shows recent tasks, `/new` starts a new chat, `/stop` cancels, `/help` lists the commands.

A bot can only write to people who wrote to it first. Their chat ID then appears under Connected apps → Messages; save it in their contact. No public address is needed.

## AI phone calls (Twilio)

1. At https://console.twilio.com buy a number with **Voice**. Trial accounts can only call numbers you have verified.
2. Allow the countries you will call under Voice → Settings → Geo permissions.
3. Enter the Account SID, Auth token and number in Mark.
4. To let Mark answer calls, set the number's “A call comes in” webhook (HTTP POST) to the address Mark shows, and turn on **Answer calls to my Twilio number** in Automation.

Mark says at the start that he is an AI. Rules for automated calls differ by country. India's TRAI and DND rules in particular restrict business calls, so check them before calling customers. Twilio and OpenAI both charge per minute.
