import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Card, DeleteButton, Field, Loaded, Page, useAction, useLoad } from '../components/ui'
import { del, get, post, put } from '../lib/api'
import { useLive } from '../lib/assistant'
import { useToast } from '../lib/toast'
import { Copy } from './Connections'

const secret = { type: 'password', autoComplete: 'off', required: true }
const FORMS = {
  whatsapp: {
    title: 'WhatsApp Business', where: ['Meta for Developers', 'https://developers.facebook.com/apps'],
    intro: 'Uses the official WhatsApp Business Cloud API, so messages come from your business number. It can’t use a personal WhatsApp account.',
    fields: [['phone_number_id', 'Phone number ID', { required: true, inputMode: 'numeric' }], ['access_token', 'Access token', { ...secret, hint: 'Use a permanent System User token; test tokens end after 24 hours.' }], ['app_secret', 'App secret', secret]],
  },
  telegram: {
    title: 'Telegram bot', where: ['@BotFather', 'https://t.me/BotFather'],
    intro: 'Create a bot with /newbot in BotFather. You can then instruct Mark from Telegram, and he can message people who have written to the bot.',
    fields: [['bot_token', 'Bot token', secret]],
  },
  twilio: {
    title: 'AI phone calls (Twilio)', where: ['Twilio Console', 'https://console.twilio.com'],
    intro: 'Lets Mark phone people and talk to them. Calls cost money, and many countries, India included, have rules for automated calls. Check them first.',
    fields: [['account_sid', 'Account SID', { required: true, placeholder: 'AC…' }], ['auth_token', 'Auth token', secret], ['from_number', 'Your Twilio number', { required: true, type: 'tel', placeholder: '+1…' }]],
  },
}

function Shell({ title, info, onRemove, children }) {
  return (
    <Card title={title} action={info.connected
      ? <div className="flex items-center gap-2"><span className="text-sm text-accent">{info.account}</span><DeleteButton what={`Disconnect ${title}`} onDelete={onRemove}>Disconnect</DeleteButton></div>
      : <span className="text-sm text-muted">Not connected</span>}>
      <div className="grid grid-cols-1 gap-4">{children}</div>
    </Card>
  )
}

export default function Integrations() {
  const state = useLoad(() => get('/integrations'))
  const [act, busy] = useAction()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  useLive(['integrations_changed'], state.reload)
  useEffect(() => { // coming back from Google
    if (params.get('error')) toast(params.get('error'), 'error')
    if (params.get('connected')) toast('Google is connected')
    if (params.size) setParams({}, { replace: true })
  }, [params, setParams, toast])

  const connect = (provider) => async (e) => {
    e.preventDefault()
    const form = e.target
    if (await act(() => put(`/integrations/${provider}`, Object.fromEntries(new FormData(form))), 'Connected and tested')) {
      form.reset()
      state.reload()
    }
  }
  const remove = (provider) => () => act(async () => { await del(`/integrations/${provider}`); await state.reload() }, 'Disconnected')
  const google = () => act(async () => { location.href = (await post('/integrations/google/start')).url })

  return (
    <Page title="API integrations" intro="Keys are tested, encrypted, and kept on the server. They are never shown again, not even to you.">
      <Loaded {...state}>
        {(s) => (
          <>
            <Card title="OpenAI" action={<span className={`text-sm ${s.openai.connected ? 'text-accent' : 'text-danger'}`}>{s.openai.connected ? s.openai.account : 'Key missing'}</span>}>
              <p className="text-muted">{s.openai.connected ? 'Used for understanding, listening and speaking. The key is set on the server.' : 'Set OPENAI_API_KEY in the backend’s environment and restart it. Mark can’t think or speak without it.'}</p>
            </Card>
            <Shell title="Gmail and Google Calendar" info={s.google} onRemove={remove('google')}>
              <p className="text-muted">Read and search email, save drafts, send after your approval, and manage calendar events. Mark can’t delete email.</p>
              {!s.google.available && <div className="grid grid-cols-1 gap-2 text-sm"><p>First set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the backend, and register this redirect address in Google Cloud:</p><Copy>{s.google.redirect_uri}</Copy></div>}
              <Button className="w-fit" look={s.google.connected ? 'plain' : 'primary'} disabled={busy || !s.google.available} onClick={google}>{s.google.connected ? 'Connect again' : 'Connect Google'}</Button>
            </Shell>
            {Object.entries(FORMS).map(([key, f]) => (
              <Shell key={key} title={f.title} info={s[key]} onRemove={remove(key)}>
                <p className="text-muted">{f.intro} Get the details from <a className="text-accent underline" href={f.where[1]} target="_blank" rel="noreferrer">{f.where[0]}</a>.</p>
                {key !== 'telegram' && !s.public_https && <p className="text-sm text-warn">PUBLIC_URL on the backend is not a public https address, so {key === 'whatsapp' ? 'incoming messages and delivery updates won’t arrive' : 'calls can’t be connected'} yet.</p>}
                {key === 'whatsapp' && s.whatsapp.connected && (
                  <div className="grid grid-cols-1 gap-2 text-sm"><p>In Meta’s WhatsApp → Configuration, paste these and subscribe to <code>messages</code>.</p><span>Callback URL</span><Copy>{s.whatsapp.webhook_url}</Copy><span>Verify token</span><Copy>{s.whatsapp.verify_token}</Copy></div>
                )}
                {key === 'telegram' && s.telegram.connected && (s.telegram.linked
                  ? <p className="text-sm text-accent">Linked to your Telegram account. Only you can give Mark instructions there.</p>
                  : <div className="grid grid-cols-1 gap-2 text-sm"><p>Now link yourself: send this message to {s.telegram.account} on Telegram.</p><Copy>{`/link ${s.telegram.link_code}`}</Copy></div>)}
                {key === 'twilio' && s.twilio.connected && <div className="grid grid-cols-1 gap-2 text-sm"><p>To let Mark answer, set this as the number’s “A call comes in” webhook (HTTP POST) and turn answering on in Automation.</p><Copy>{s.twilio.webhook_url}</Copy></div>}
                <details open={!s[key].connected}>
                  <summary className="text-sm text-accent">{s[key].connected ? 'Replace the keys' : 'Enter the keys'}</summary>
                  <form onSubmit={connect(key)} className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {f.fields.map(([name, label, props]) => <Field key={name} name={name} label={label} {...props} />)}
                    <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? 'Testing…' : 'Test and connect'}</Button></div>
                  </form>
                </details>
              </Shell>
            ))}
          </>
        )}
      </Loaded>
    </Page>
  )
}
