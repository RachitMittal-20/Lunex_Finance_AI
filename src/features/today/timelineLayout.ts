// What goes on the timeline and where its labels fit. Timeline.tsx draws the result.
// Everything here is pure, so timelineLayout.test.ts can check it without a browser.
import { addDays, daysBetween, type DateString } from '../../lib/money/dates'
import { unpaidBills, type Paise, type Summary } from '../../lib/money/engine'
import type { LunexData } from '../../lib/store/data'

/** How many days ahead the timeline reaches, from the mockup. */
export const DAYS_AHEAD = 33

export interface TimelineItem {
  key: string
  name: string
  on: DateString
  /** Days from today, 0 to DAYS_AHEAD. */
  day: number
  /** Money in is positive and a bill is negative. */
  amount: Paise
}

/** The unpaid bills and expected payments from today to DAYS_AHEAD, in date order. */
export function timelineItems(data: LunexData, { invoices }: Summary): TimelineItem[] {
  const { today } = data
  const end = addDays(today, DAYS_AHEAD)
  // Overdue bills are left out, because their dates are in the past. Today asks about them instead.
  const bills = unpaidBills(data.bills, today, end)
    .filter(({ on }) => on >= today)
    .map(({ id, name, on, amount }) => ({ key: `bill-${id}-${on}`, name, on, amount: 0 - amount }))
  // Clients to chase are left out, because we can't tell when they will pay.
  const payments = invoices
    .filter(({ status, expectedOn }) => (status === 'wait' || status === 'notDue') && expectedOn <= end)
    .map(({ id, clientId, expectedOn, amount }) => ({
      key: `invoice-${id}`,
      name: data.clients.find((client) => client.id === clientId)?.name ?? '',
      on: expectedOn,
      amount,
    }))
  return [...bills, ...payments]
    .map((item) => ({ ...item, day: daysBetween(today, item.on) }))
    .sort((a, b) => a.day - b.day)
}

export type Side = 'above' | 'below'

export interface Label {
  /** Where its dot is on the line, in pixels. */
  dot: number
  width: number
  /** The side used when both have room. Money in goes above the line and bills below. */
  prefers: Side
}

export interface Place {
  side: Side
  left: number
}

/** The smallest gap between two labels, in pixels. */
export const LABEL_GAP = 16

/**
 * Gives every label a place on a line `total` pixels long, so that no two overlap. `labels` are in
 * date order. Returns null when they can't all fit, and Timeline.tsx shows a list instead.
 */
export function placeLabels(labels: readonly Label[], total: number): Place[] | null {
  // First choose sides. A label goes to its usual side, unless the other needs a smaller move.
  const taken = { above: -Infinity, below: -Infinity }
  const sides = labels.map(({ dot, width, prefers }) => {
    const start = dot - width / 2
    const move = (side: Side) => Math.max(0, taken[side] + LABEL_GAP - start)
    const other = prefers === 'above' ? 'below' : 'above'
    const side = move(prefers) <= move(other) ? prefers : other
    taken[side] = start + move(side) + width
    return side
  })

  const places: Place[] = []
  for (const side of ['above', 'below'] as const) {
    const row = labels.flatMap((label, index) => (sides[index] === side ? { ...label, index } : []))
    const lefts = spread(row, total)
    if (!lefts) return null
    row.forEach(({ index }, n) => (places[index] = { side, left: lefts[n] ?? 0 }))
  }
  return places
}

/** Labels that touch are joined into a block, and the block sits as close to its dots as it can. */
interface Block {
  start: number
  width: number
  /** Where the start would like to be, added up over the block's labels. The average is used. */
  wishes: number
  /** Where each label begins inside the block. */
  offsets: number[]
}

/** Moves the labels of one side apart, keeping their order. Returns where each one starts. */
function spread(row: readonly Label[], total: number): number[] | null {
  const settle = (block: Omit<Block, 'start'>): Block => {
    const wish = block.wishes / block.offsets.length
    return { ...block, start: Math.max(0, Math.min(total - block.width, wish)) }
  }
  const blocks: Block[] = []
  for (const { dot, width } of row) {
    let block = settle({ width, wishes: dot - width / 2, offsets: [0] })
    for (let last = blocks.at(-1); last && last.start + last.width + LABEL_GAP > block.start; last = blocks.at(-1)) {
      const shift = last.width + LABEL_GAP
      block = settle({
        width: shift + block.width,
        wishes: last.wishes + block.wishes - shift * block.offsets.length,
        offsets: [...last.offsets, ...block.offsets.map((offset) => offset + shift)],
      })
      blocks.pop()
    }
    if (block.width > total) return null
    blocks.push(block)
  }
  return blocks.flatMap(({ start, offsets }) => offsets.map((offset) => start + offset))
}
