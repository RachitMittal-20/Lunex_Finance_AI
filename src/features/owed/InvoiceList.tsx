// The list on Owed: unpaid invoices first, then a short list of paid ones with Undo.
// Pressing a row opens its reminder. Owed.tsx decides the order and what happens.
import type { InvoiceReading } from '../../lib/money/engine'
import { formatDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import { useLunex } from '../../lib/store/useLunex'
import { Button } from '../../ui/Button'
import { Glass } from '../../ui/Glass'
import { clientOf } from '../today/words'
import styles from './Owed.module.css'
import { rowWords } from './words'

interface InvoiceListProps {
  open: InvoiceReading[]
  paid: InvoiceReading[]
  chosenId?: string
  onChoose: (id: string) => void
  onPaid: (invoice: InvoiceReading, isPaid: boolean) => void
}

export function InvoiceList({ open, paid, chosenId, onChoose, onPaid }: InvoiceListProps) {
  const { data } = useLunex()
  return (
    <Glass as="section" className={styles.list} aria-label="Who owes you">
      {!open.length && !paid.length && (
        <div className={styles.empty}>
          <h2>Nobody owes you yet</h2>
          <p>Add an invoice to see when the money should really arrive.</p>
        </div>
      )}

      {open.length > 0 && (
        <ul>
          {open.map((invoice) => {
            const { name, habit, amount, due, isChase, main, late, detail } = rowWords(data, invoice)
            const isChosen = invoice.id === chosenId
            return (
              <li key={invoice.id} className={styles.row} data-chosen={isChosen}>
                {/* The three columns on desktop. Phones place each part on its own. The spaces keep
                    the words apart for screen readers. */}
                <button type="button" className={styles.pick} aria-pressed={isChosen} onClick={() => onChoose(invoice.id)}>
                  <span className={styles.column}>
                    <strong className={styles.name}>{name}</strong> <span className={styles.habit}>{habit}</span>
                  </span>{' '}
                  <span className={styles.column}>
                    <strong className={styles.amount}>{amount}</strong> <span className={styles.due}>{due}</span>
                  </span>{' '}
                  <span className={styles.column}>
                    <strong className={styles.main} data-chase={isChase}>
                      {main}
                    </strong>{' '}
                    <span className={styles.detail}>
                      {late && <span className={styles.late}>{late} </span>}
                      {detail}
                    </span>
                  </span>
                </button>
                {/* Phones have this button in the reminder instead, where there is room. */}
                <Button
                  variant="secondary"
                  className={styles.rowButton}
                  aria-label={`They paid: ${name}, ${amount}`}
                  // The rows move up after a press. The second press of a double click would
                  // land on the next client.
                  onClick={({ detail: presses }) => presses < 2 && onPaid(invoice, true)}
                >
                  They paid
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      {paid.length > 0 && (
        <>
          <h2 className={styles.paidTitle}>Paid</h2>
          <ul>
            {paid.map((invoice) => {
              const { name } = clientOf(data, invoice)
              const amount = formatRupees(invoice.amount)
              return (
                <li key={invoice.id} className={styles.paidRow}>
                  <strong className={styles.name}>{name}</strong>
                  <span className={styles.paidAmount}>
                    <s>{amount}</s>
                    {invoice.paidOn && ` on ${formatDate(invoice.paidOn)}`}
                  </span>
                  <Button
                    variant="secondary"
                    className={styles.undo}
                    aria-label={`Undo: ${name} paid ${amount}`}
                    onClick={({ detail: presses }) => presses < 2 && onPaid(invoice, false)}
                  >
                    Undo
                  </Button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Glass>
  )
}
