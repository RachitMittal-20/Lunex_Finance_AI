// @vitest-environment jsdom
// Checks when src/App.jsx calls the advisor. fetch is faked, so no server is needed.
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'

const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ source: 'fallback' }) }))
const advisorCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/advisor')
const questionBox = () => screen.getByPlaceholderText(/Ask something like/)
const askButton = () => screen.getByRole('button', { name: 'Ask Advisor' })
const click = (element) => act(async () => { fireEvent.click(element) })
const type = async (text) => {
  for (let length = 1; length <= text.length; length += 1) {
    await act(async () => { fireEvent.change(questionBox(), { target: { value: text.slice(0, length) } }) })
  }
}

// StrictMode, as in src/main.jsx, so effects that run twice are caught.
async function openAdvisor() {
  render(<StrictMode><App /></StrictMode>)
  await click(screen.getByRole('button', { name: 'AI Advisor' }))
}

beforeEach(() => {
  window.localStorage.clear()
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
  // jsdom has no IntersectionObserver, which App.jsx uses for its entry animations.
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('advisor requests', () => {
  it('asks once when the tab opens', async () => {
    await openAdvisor()

    expect(advisorCalls()).toHaveLength(1)
  })

  it('sends nothing while 20 characters are typed', async () => {
    await openAdvisor()
    fetchMock.mockClear()

    await type('How can I save more?')

    expect(questionBox().value).toHaveLength(20)
    expect(advisorCalls()).toHaveLength(0)
  })

  it('sends exactly one request with the typed question when the button is clicked', async () => {
    await openAdvisor()
    await type('How can I save more?')
    fetchMock.mockClear()

    await click(askButton())

    expect(advisorCalls()).toHaveLength(1)
    expect(JSON.parse(advisorCalls()[0][1].body).question).toBe('How can I save more?')
  })

  it('sends exactly one request when Enter is pressed', async () => {
    await openAdvisor()
    await type('How can I save more?')
    fetchMock.mockClear()

    await act(async () => { fireEvent.keyDown(questionBox(), { key: 'Enter' }) })

    expect(advisorCalls()).toHaveLength(1)
  })

  it.each(['', '   '])('sends nothing for the blank question "%s", by button or Enter', async (blank) => {
    await openAdvisor()
    await act(async () => { fireEvent.change(questionBox(), { target: { value: blank } }) })
    fetchMock.mockClear()

    expect(askButton().disabled).toBe(true)
    await click(askButton())
    await act(async () => { fireEvent.keyDown(questionBox(), { key: 'Enter' }) })

    expect(advisorCalls()).toHaveLength(0)
  })

  it('sends nothing when the tab is reopened with a blank question', async () => {
    await openAdvisor()
    await act(async () => { fireEvent.change(questionBox(), { target: { value: '' } }) })
    await click(screen.getByRole('button', { name: 'Overview' }))
    fetchMock.mockClear()

    await click(screen.getByRole('button', { name: 'AI Advisor' }))

    expect(advisorCalls()).toHaveLength(0)
  })
})
