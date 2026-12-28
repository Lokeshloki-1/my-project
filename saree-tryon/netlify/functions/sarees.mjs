import sarees from '../catalogue.json' with { type: 'json' }

export default async () =>
  Response.json({
    // Netlify's AI Gateway provides this key by itself after the first deploy
    ai_connected: Boolean(process.env.GEMINI_API_KEY),
    ai_name: 'Google Gemini',
    sarees,
  })

export const config = { path: '/api/sarees', method: 'GET' }
