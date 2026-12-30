// Shared helpers for the Vercel functions in this folder: advisor.js, market.js and stocks.js.
import { GoogleGenAI } from '@google/genai'
import {
  advisorSystemInstruction,
  buildAdvisorContext,
  buildAdvisorUserPrompt,
  fallbackAdvisorCards,
  normalizeAdvisorResponse,
} from '../src/advisor-utils.js'

const gemini = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null
const geminiModels = (process.env.GEMINI_MODELS || process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite,gemini-2.5-flash')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)
const geminiTimeoutMs = Number(process.env.GEMINI_TIMEOUT_MS || 40000)
export const geminiEnabled = Boolean(gemini)
export const twelveDataApiKey = process.env.TWELVE_DATA_API_KEY || 'demo'
export const finnhubApiKey = process.env.FINNHUB_API_KEY

const advisorCache = new Map()
const advisorModelCooldowns = new Map()

// Returns the parsed JSON body, or null if it is missing or broken.
// On Vercel, reading req.body throws when the JSON is broken, so the read is inside the try.
export function readJsonBody(req) {
  try {
    return (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) ?? null
  } catch {
    return null
  }
}

export async function fetchJson(url, { timeoutMs = 9000 } = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(url, { signal: controller.signal })
    const payload = await response.json()
    return { response, payload }
  } finally {
    clearTimeout(timeout)
  }
}

export function createSyntheticSeries(currentPrice, previousClose) {
  const start = previousClose || currentPrice || 0
  const end = currentPrice || previousClose || 0
  const today = new Date()

  return Array.from({ length: 20 }, (_, index) => {
    const ratio = index / 19
    const close = start + (end - start) * ratio
    const date = new Date(today)
    date.setDate(today.getDate() - (19 - index))

    return {
      datetime: date.toISOString().slice(0, 10),
      close,
      high: close,
      low: close,
      open: close,
      volume: null,
    }
  })
}

export async function fetchFinnhubQuote(symbol) {
  if (!finnhubApiKey) return null

  const quoteUrl = new URL('https://finnhub.io/api/v1/quote')
  quoteUrl.searchParams.set('symbol', symbol)
  quoteUrl.searchParams.set('token', finnhubApiKey)

  const profileUrl = new URL('https://finnhub.io/api/v1/stock/profile2')
  profileUrl.searchParams.set('symbol', symbol)
  profileUrl.searchParams.set('token', finnhubApiKey)

  const [{ payload: quote }, { payload: profile }] = await Promise.all([
    fetchJson(quoteUrl, { timeoutMs: 7000 }),
    fetchJson(profileUrl, { timeoutMs: 7000 }),
  ])

  return {
    symbol,
    name: profile.name || symbol,
    currency: profile.currency || 'USD',
    price: Number(quote.c || 0),
    change: Number(quote.d || 0),
    percentChange: Number(quote.dp || 0),
    exchange: profile.exchange || '',
    type: profile.finnhubIndustry || '',
    series: createSyntheticSeries(Number(quote.c || 0), Number(quote.pc || 0)),
  }
}

function markModelCooldown(model, ms) {
  advisorModelCooldowns.set(model, Date.now() + ms)
}

function isModelCoolingDown(model) {
  const until = advisorModelCooldowns.get(model)
  return Boolean(until && until > Date.now())
}

function parseRetryDelayMs(error) {
  const match = String(error).match(/retry in\s+([\d.]+)s/i)
  if (!match) return null
  return Math.ceil(Number(match[1]) * 1000)
}

// The key holds everything the AI sees. Data now comes from each visitor, so a shorter key
// could hand one visitor an answer that was written about someone else's transactions.
export function getAdvisorCacheKey(context, question) {
  return JSON.stringify({ question, context })
}

export function getCachedAdvisorResponse(cacheKey) {
  const entry = advisorCache.get(cacheKey)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    advisorCache.delete(cacheKey)
    return null
  }
  return entry.value
}

export function setCachedAdvisorResponse(cacheKey, value) {
  // Drop the oldest answer when full, so a flood of questions cannot use up the memory.
  if (advisorCache.size >= 200) advisorCache.delete(advisorCache.keys().next().value)
  advisorCache.set(cacheKey, {
    value,
    expiresAt: Date.now() + 1000 * 60 * 10,
  })
}

export async function generateAdvisorWithGemini(context, question) {
  let lastError = null

  for (const model of geminiModels) {
    if (isModelCoolingDown(model)) continue

    try {
      const response = await Promise.race([
        gemini.models.generateContent({
          model,
          contents: buildAdvisorUserPrompt(context, question),
          config: {
            systemInstruction: advisorSystemInstruction,
            responseMimeType: 'application/json',
          },
        }),
        new Promise((_, reject) => {
          setTimeout(() => reject(new Error(`Gemini model ${model} timed out.`)), geminiTimeoutMs)
        }),
      ])

      return {
        model,
        parsed: normalizeAdvisorResponse(JSON.parse(response.text), context),
      }
    } catch (error) {
      lastError = error
      const errorText = String(error)

      if (errorText.includes('429') || errorText.includes('RESOURCE_EXHAUSTED')) {
        markModelCooldown(model, parseRetryDelayMs(error) ?? 60000)
      }
    }
  }

  throw lastError ?? new Error('No Gemini models are currently available.')
}

export function buildFallbackAdvisorResponse(context) {
  const fallback = fallbackAdvisorCards(context)
  return {
    source: 'fallback',
    model: null,
    ...fallback,
    answer: fallback.overview,
  }
}

export { buildAdvisorContext }
