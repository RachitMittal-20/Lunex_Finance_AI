// Checks what goes on the timeline and that its labels never overlap or leave the line.
import { describe, expect, it } from 'vitest'
import { summary } from '../../lib/money/engine'
import { DAYS_AHEAD, LABEL_GAP, placeLabels, timelineItems, type Label } from './timelineLayout'
import { testStates, type TestState } from './testStates'

const itemsOf = (name: TestState) =>
  timelineItems(testStates[name], summary(testStates[name])).map(({ day, name: who, amount }) => [day, who, amount])

describe('what is on the timeline', () => {
  it('has the unpaid bills and expected payments of the sample, but not the client to chase', () => {
    expect(itemsOf('sample')).toEqual([
      [4, 'Rent', -14_000_00],
      [6, 'Internet', -900_00],
      [8, 'Phone', -400_00],
      [12, 'Kavya Studio', 24_000_00],
      [13, 'Mehta & Co', 12_000_00],
      [25, 'Electricity', -1_200_00],
      [30, 'Orbit Foods', 6_000_00],
    ])
  })

  it('has a bill due today on day 0, and its next date', () => {
    expect(itemsOf('bill-due-today').filter(([, name]) => name === 'Rent')).toEqual([
      [0, 'Rent', -14_000_00],
      [31, 'Rent', -14_000_00],
    ])
  })

  it('leaves out the overdue date of a bill, and everything for a new account', () => {
    expect(itemsOf('overdue-bill')).toEqual(itemsOf('sample'))
    expect(itemsOf('new-account')).toEqual([])
  })

  it('has exactly six items close together in the six-close state', () => {
    expect(itemsOf('six-close').map(([day]) => day)).toEqual([4, 5, 6, 7, 8, 9])
  })
})

describe('where the labels go', () => {
  const at = (total: number, days: number[], width = 90): Label[] =>
    days.map((day, n) => ({ dot: (day / DAYS_AHEAD) * total, width, prefers: n % 2 ? 'above' : 'below' }))

  function check(labels: Label[], total: number) {
    const places = placeLabels(labels, total)
    if (!places) throw new Error('They should fit')
    expect(places).toHaveLength(labels.length)
    for (const side of ['above', 'below'] as const) {
      let end = -LABEL_GAP
      labels.forEach(({ width }, n) => {
        const place = places[n]
        if (place?.side !== side) return
        // Not touching the label before it, in date order, and still on the line.
        expect(place.left).toBeGreaterThanOrEqual(end + LABEL_GAP - 0.001)
        end = place.left + width
        expect(end).toBeLessThanOrEqual(total + 0.001)
      })
    }
    return places
  }

  it('centres a label on its dot when there is room', () => {
    expect(check(at(660, [10, 20]), 660)).toEqual([
      { side: 'below', left: 155 },
      { side: 'above', left: 355 },
    ])
  })

  it('keeps labels at both ends on the line', () => {
    expect(check(at(660, [0, 33]), 660).map(({ left }) => left)).toEqual([0, 570])
  })

  it('uses the other side when the usual one is taken', () => {
    const labels: Label[] = at(660, [12, 13]).map((label) => ({ ...label, prefers: 'above' }))
    expect(check(labels, 660).map(({ side }) => side)).toEqual(['above', 'below'])
  })

  it.each([
    ['at the start', [0, 1, 2, 3, 4, 5]],
    ['in the middle', [14, 15, 16, 17, 18, 19]],
    ['at the end', [28, 29, 30, 31, 32, 33]],
    ['all on one day', [16, 16, 16, 16, 16, 16]],
  ])('fits six labels of the widest kind %s', (_, days) => {
    check(at(640, days, 128), 640)
  })

  it('never overlaps, for hundreds of made-up timelines', () => {
    // A simple repeatable number maker, so a failure can be repeated.
    let seed = 7
    const upTo = (max: number) => (seed = (seed * 48_271) % 2_147_483_647) % (max + 1)
    let fitted = 0
    for (let run = 0; run < 500; run++) {
      const total = 400 + upTo(400)
      const days = Array.from({ length: 1 + upTo(9) }, () => upTo(DAYS_AHEAD)).sort((a, b) => a - b)
      const labels = at(total, days).map((label) => ({ ...label, width: 40 + upTo(88) }))
      if (!placeLabels(labels, total)) continue
      check(labels, total)
      fitted++
    }
    expect(fitted).toBeGreaterThan(400)
  })

  it('says so when they cannot fit', () => {
    expect(placeLabels(at(400, [1, 2, 3, 4, 5, 6, 7, 8, 9]), 400)).toBeNull()
  })
})
