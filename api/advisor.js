// POST /api/advisor on Vercel. The local version of this route is in server/index.js.
// The visitor's data arrives in the request body from src/dashboard-api.js and is never stored.
import { isSameOrigin, parseAdvisorRequest } from '../server/advisor-request.js'
import {
  buildAdvisorContext,
  buildFallbackAdvisorResponse,
  geminiEnabled,
  generateAdvisorWithGemini,
  getAdvisorCacheKey,
  getCachedAdvisorResponse,
  readJsonBody,
  setCachedAdvisorResponse,
} from './_utils.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Method not allowed' })
    return
  }

  if (!isSameOrigin(req)) {
    res.status(403).json({ message: 'Requests from other websites are not allowed.' })
    return
  }

  const { error, question, state } = parseAdvisorRequest(readJsonBody(req))
  if (error) {
    res.status(400).json({ message: error })
    return
  }

  const context = buildAdvisorContext(state)

  if (!geminiEnabled) {
    res.status(200).json(buildFallbackAdvisorResponse(context))
    return
  }

  const cacheKey = getAdvisorCacheKey(context, question)
  const cached = getCachedAdvisorResponse(cacheKey)
  if (cached) {
    res.status(200).json(cached)
    return
  }

  try {
    const result = await generateAdvisorWithGemini(context, question)
    const payload = { source: 'gemini', model: result.model, ...result.parsed }
    setCachedAdvisorResponse(cacheKey, payload)
    res.status(200).json(payload)
  } catch (failure) {
    // The AI failed, so answer from the visitor's own numbers. Details go to the log, not the browser.
    console.error('Advisor AI call failed:', failure?.name, failure?.status ?? '')
    res.status(200).json(buildFallbackAdvisorResponse(context))
  }
}
