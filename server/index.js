// Serves the built app from dist/. `npm start` runs it, and so does Render (render.yaml).
// It stores nothing: each visitor's data stays in their own browser (src/lib/store/DemoStore.ts).
// On Vercel there is no server. The /api route there is api/health.js.
import express from 'express'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const distDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')

// True when the request came from our own pages, or from something that is not a browser page.
// Browsers add an Origin header to cross-site calls and to every POST, and pages cannot fake it.
// This stops other websites using a visitor's browser to call us. It is not a login.
function isSameOrigin(req) {
  const origin = req.headers.origin
  if (!origin) return true
  try {
    return new URL(origin).host === req.headers.host
  } catch {
    return false // for example "null", which sandboxed pages send
  }
}

const app = express()
app.disable('x-powered-by')

// Same-origin only: refuse API calls made by other websites. We also send no CORS headers,
// so a browser will not let another site read our replies.
app.use('/api', (req, res, next) => {
  if (isSameOrigin(req)) {
    next()
    return
  }
  res.status(403).json({ message: 'Requests from other websites are not allowed.' })
})

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, date: new Date().toISOString() })
})

// Any other /api address does not exist. This must come before the app fallback below.
app.use('/api', (_req, res) => {
  res.status(404).json({ message: 'Not found.' })
})

if (existsSync(distDir)) {
  app.use(express.static(distDir))

  app.use((_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

// Last stop for errors. Express would otherwise send a page with the stack trace in it.
app.use((error, _req, res, next) => {
  if (res.headersSent) {
    next(error)
    return
  }
  if (error.status >= 400 && error.status < 500) {
    res.status(400).json({ message: 'The request could not be read.' })
    return
  }
  console.error('Request failed:', error)
  res.status(500).json({ message: 'Something went wrong.' })
})

const port = 3001
app.listen(port, () => {
  console.log(`Lunex running at http://localhost:${port}`)
})
