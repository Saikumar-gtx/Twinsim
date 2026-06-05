// api/proxy.js — Vercel serverless proxy for Groq API
// Deploy alongside your Vite build on Vercel.
// Set VITE_API_BASE=/api/proxy in .env.production

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const apiKey = req.headers['authorization']
  if (!apiKey) return res.status(401).json({ error: 'Missing Authorization header' })

  try {
    const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': apiKey,
      },
      body: JSON.stringify(req.body),
    })
    const data = await upstream.json()
    return res.status(upstream.status).json(data)
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}
