// @vitest-environment jsdom
// Checks the behaviour of the shared components. How they look is checked in e2e/screens.spec.ts.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from './Button'
import { Money } from './Money'
import { Moon } from './Moon'
import { Slider } from './Slider'
import { TextField } from './TextField'

afterEach(cleanup)

describe('Moon', () => {
  const outline = (value: number) => render(<Moon value={value} />).container.querySelector('clipPath path')?.getAttribute('d')

  it('draws the bright share from 0 to 1', () => {
    // The last curve bends one way for a crescent (1) and the other way past half (0).
    expect(outline(0.25)).toBe('M0 -50 A50 50 0 0 0 0 50 A25.00 50 0 0 1 0 -50 Z')
    expect(outline(0.5)).toBe('M0 -50 A50 50 0 0 0 0 50 A0.00 50 0 0 1 0 -50 Z')
    expect(outline(0.75)).toBe('M0 -50 A50 50 0 0 0 0 50 A25.00 50 0 0 0 0 -50 Z')
    expect(outline(1)).toBe('M0 -50 A50 50 0 0 0 0 50 A50.00 50 0 0 0 0 -50 Z')
  })

  it('has no bright part when there is nothing to spend', () => {
    expect(outline(0)).toBeUndefined()
    expect(outline(-1)).toBeUndefined()
    expect(outline(Number.NaN)).toBeUndefined()
  })

  it('says what the two parts mean', () => {
    render(<Moon value={18 / 78} />)
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Moon 23% bright. The bright part is money you can spend, the dim part is money you are owed',
    )
  })

  it('uses the words a screen gives it', () => {
    render(<Moon value={1} description="Nobody owes you" />)
    expect(screen.getByRole('img', { name: 'Nobody owes you' })).toBeTruthy()
  })
})

describe('Money', () => {
  it.each(['text', 'large', 'hero'] as const)('writes the whole amount at size %s', (size) => {
    const { container } = render(<Money paise={-12_34_567_50} size={size} />)
    expect(container.textContent).toBe('−₹12,34,567.50')
  })

  it('shrinks only amounts longer than the mockups allow', () => {
    const fit = (paise: number) =>
      (render(<Money paise={paise} size="hero" />).container.firstElementChild as HTMLElement).style.getPropertyValue('--fit')
    expect(fit(18_000_00)).toBe('1')
    expect(Number(fit(1_00_000_00))).toBeCloseTo(7 / 9)
  })
})

describe('Button', () => {
  it('does not submit a form unless asked to', () => {
    const { rerender } = render(<Button>Add</Button>)
    expect(screen.getByRole('button').getAttribute('type')).toBe('button')
    rerender(<Button type="submit">Add</Button>)
    expect(screen.getByRole('button').getAttribute('type')).toBe('submit')
  })
})

describe('TextField', () => {
  it('connects the label and the note to the box', () => {
    render(<TextField label="Client" note="Enter a client." />)
    const box = screen.getByLabelText('Client')
    const noteId = box.getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(noteId)?.textContent).toBe('Enter a client.')
    expect(box.getAttribute('aria-invalid')).toBeNull()
  })

  it('shows an error in place of the note and marks the box as wrong', () => {
    render(<TextField label="Client" note="Any name." error="Enter a client." />)
    const box = screen.getByLabelText('Client')
    const noteId = box.getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(noteId)?.textContent).toBe('Enter a client.')
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByText('Any name.')).toBeNull()
  })
})

describe('Slider', () => {
  it('reports a number and reads out the value in words', () => {
    const onChange = vi.fn()
    render(<Slider label="Food" value={5000} valueText="₹5,000" min={0} max={8000} step={100} onChange={onChange} />)
    const slider = screen.getByRole('slider', { name: 'Food' })
    expect(slider.getAttribute('aria-valuetext')).toBe('₹5,000')
    fireEvent.change(slider, { target: { value: '6000' } })
    expect(onChange).toHaveBeenCalledWith(6000)
  })
})
