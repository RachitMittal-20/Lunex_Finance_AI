// Checks the reminder text against the mockup's words, and that any text survives the link.
import { describe, expect, it } from 'vitest'
import { note, whatsAppLink } from './note'

const late = { amount: 18_000_00, dueOn: '2026-03-15', daysLate: 13 }
const early = { amount: 24_000_00, dueOn: '2026-03-28', daysLate: 0 }

describe('note', () => {
  it('uses the words from the mockup', () => {
    expect(note(late, 'friendly')).toBe(
      "Hi, hope you're doing well. The invoice for ₹18,000 was due on 15 March. Could you tell me when to expect the payment? Thank you.",
    )
    expect(note(late, 'firm')).toBe(
      'Hi, the invoice for ₹18,000 was due on 15 March and is now 13 days late. Please send the payment this week, or tell me today if there is a problem with it.',
    )
    expect(note(early, 'friendly')).toBe(
      "Hi, hope you're doing well. A quick note that the invoice for ₹24,000 is due on 28 March. Thank you.",
    )
    expect(note(early, 'firm')).toBe(
      'Hi, a reminder that the invoice for ₹24,000 is due on 28 March. Please confirm that the payment is scheduled.',
    )
  })

  it('writes 1 day, not 1 days', () => {
    expect(note({ ...late, daysLate: 1 }, 'firm')).toContain('is now 1 day late')
  })
})

describe('whatsAppLink', () => {
  it.each([
    'Hi Tom & Jerry #1, 100% late? a=b+c',
    '<img src=x onerror=alert(1)>',
    '₹18,000\nसोमवार 🙂 "quotes" \\ /',
  ])('keeps every character of %s', (text) => {
    const link = whatsAppLink(text)
    // Nothing leaks out of ?text= into another parameter or the # part.
    const url = new URL(link)
    expect(url.origin + url.pathname).toBe('https://wa.me/')
    expect([...url.searchParams]).toEqual([['text', text]])
    expect(url.hash).toBe('')
    expect(link).not.toMatch(/[<>"\s]/)
  })

  it('writes & and # as codes', () => {
    expect(whatsAppLink('A & B #1')).toBe('https://wa.me/?text=A%20%26%20B%20%231')
  })

  it('does not fail on half an emoji', () => {
    expect(new URL(whatsAppLink('ok \ud83d')).searchParams.get('text')).toBe('ok \ufffd')
  })
})
