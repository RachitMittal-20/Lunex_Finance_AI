// The reminder card on Owed: whether now is a good time, a message to change, and a link that
// opens WhatsApp with it. Lunex never sends anything. The user picks the contact and presses send.
// Owed.tsx keeps the draft, and asks before a new tone replaces changed words.
import { useId } from 'react'
import type { InvoiceReading } from '../../lib/money/engine'
import { useLunex } from '../../lib/store/useLunex'
import { Button, ButtonLink } from '../../ui/Button'
import { Glass } from '../../ui/Glass'
import { clientOf } from '../today/words'
import { note, type Tone, whatsAppLink } from './note'
import styles from './Owed.module.css'
import { advice } from './words'

export interface Draft {
  tone: Tone
  /** What the user wrote, or null while it is still the suggestion. */
  edited: string | null
}

interface ReminderProps {
  /** Missing when every invoice is paid. */
  invoice?: InvoiceReading
  draft: Draft
  onEdit: (id: string, draft: Draft) => void
  onTone: (invoice: InvoiceReading, tone: Tone) => void
  onPaid: (invoice: InvoiceReading, isPaid: boolean) => void
}

const tones = [
  ['friendly', 'Friendly'],
  ['firm', 'Firm'],
] as const

export function Reminder({ invoice, draft, onEdit, onTone, onPaid }: ReminderProps) {
  const { data } = useLunex()
  const id = useId()

  if (!invoice || invoice.status === 'paid') {
    return (
      <Glass as="section" className={styles.card} aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`}>{invoice ? `${clientOf(data, invoice).name} has paid` : 'Every client has paid'}</h2>
        <p className={styles.advice}>{invoice ? 'No reminder is needed.' : 'There is nobody to chase.'}</p>
      </Glass>
    )
  }

  const text = draft.edited ?? note(invoice, draft.tone)
  return (
    <Glass as="section" className={styles.card} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Remind {clientOf(data, invoice).name}</h2>
      <p className={styles.advice}>{advice(data, invoice)}</p>

      <div className={styles.tones} role="group" aria-label="Tone">
        {tones.map(([tone, name]) => (
          <button
            key={tone}
            type="button"
            className={styles.tone}
            aria-pressed={tone === draft.tone}
            onClick={() => onTone(invoice, tone)}
          >
            {name}
          </button>
        ))}
      </div>

      <label className={styles.messageLabel} htmlFor={`${id}-text`}>
        Suggested message. Change anything.
      </label>
      {/* data-text is an unseen copy that makes the box as tall as its words, so it never scrolls. */}
      <div className={styles.grow} data-text={text}>
        <textarea
          id={`${id}-text`}
          value={text}
          onChange={(event) => onEdit(invoice.id, { ...draft, edited: event.target.value })}
        />
      </div>

      <div className={styles.actions}>
        <ButtonLink className={styles.whatsApp} to={whatsAppLink(text)} target="_blank" rel="noopener noreferrer">
          Open in WhatsApp
        </ButtonLink>
        {/* Phones only. Desktops have this button in each row of the list. */}
        <Button variant="secondary" className={styles.cardPaid} onClick={() => onPaid(invoice, true)}>
          They paid
        </Button>
      </div>
      <p className={styles.small}>You choose the contact and press send. Lunex never messages anyone itself.</p>
    </Glass>
  )
}
