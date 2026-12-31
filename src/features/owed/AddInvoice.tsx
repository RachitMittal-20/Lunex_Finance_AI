// "Add someone who owes you" on Owed. form.ts checks what was typed, and the store saves it.
// A saved client's name is suggested while typing. Any other name makes a new client, and only
// then does the form ask how late they usually pay.
import { type SubmitEvent, useEffect, useId, useRef, useState } from 'react'
import { FIRST_DATE, LAST_DATE } from '../../lib/store/data'
import { formatDate } from '../../lib/money/formatDate'
import { useLunex } from '../../lib/store/useLunex'
import { Button } from '../../ui/Button'
import { Glass } from '../../ui/Glass'
import { TextField } from '../../ui/TextField'
import { around } from '../today/words'
import { type InvoiceFields, readForm } from './form'
import styles from './Owed.module.css'

/** `onAdded` gets a short line that says what was added. */
export function AddInvoice({ onAdded }: { onAdded: (text: string) => void }) {
  const { data, store } = useLunex()
  const listId = useId()
  const form = useRef<HTMLFormElement>(null)

  const empty: InvoiceFields = { client: '', amount: '', dueOn: data.today, daysLate: '' }
  const [fields, setFields] = useState(empty)
  const set = (name: keyof InvoiceFields) => (event: { target: { value: string } }) =>
    setFields({ ...fields, [name]: event.target.value })

  const { isNewClient, errors, clientId, name, guessDaysLate, invoice } = readForm(fields, data)

  // Errors show after the first try to add, and go away as each one is fixed.
  const [tries, setTries] = useState(0)
  const shown = tries ? errors : {}
  const hasErrors = Object.keys(shown).length > 0
  useEffect(() => {
    if (tries) form.current?.querySelector<HTMLInputElement>('[aria-invalid]')?.focus()
  }, [tries])

  function add(event: SubmitEvent) {
    event.preventDefault()
    if (!invoice) return setTries(tries + 1)

    // The field that had the keyboard can go away, so the keyboard moves to the Add button.
    form.current?.querySelector('button')?.focus()
    store.addInvoice({
      clientId: clientId ?? store.addClient({ name, guessDaysLate }),
      amount: invoice.amount,
      dueOn: invoice.dueOn,
    })
    onAdded(
      invoice.status === 'chase'
        ? `${name} added. You can chase them now.`
        : `${name} added. Expect it ${around(invoice.expectedOn, data.today)}.`,
    )
    setFields(empty)
    setTries(0)
  }

  return (
    <Glass as="section" className={styles.add} aria-labelledby={`${listId}-title`}>
      <h2 id={`${listId}-title`}>Add someone who owes you</h2>
      {/* noValidate: our own errors show beside the fields instead of the browser's bubbles. */}
      <form ref={form} noValidate onSubmit={add}>
        <div className={styles.fields}>
          <TextField
            label="Client"
            placeholder="Client name"
            list={listId}
            autoComplete="off"
            value={fields.client}
            onChange={set('client')}
            error={shown.client}
          />
          <TextField
            label="Amount, ₹"
            placeholder="0"
            inputMode="decimal"
            autoComplete="off"
            value={fields.amount}
            onChange={set('amount')}
            error={shown.amount}
          />
          <TextField
            label="Due date"
            type="date"
            min={FIRST_DATE}
            max={LAST_DATE}
            value={fields.dueOn}
            onChange={set('dueOn')}
            error={shown.dueOn}
          />
          {isNewClient && (
            <TextField
              label="How many days late do they usually pay?"
              placeholder="0"
              inputMode="numeric"
              autoComplete="off"
              value={fields.daysLate}
              onChange={set('daysLate')}
              error={shown.daysLate}
            />
          )}
          <Button type="submit" className={styles.addButton}>
            Add
          </Button>
        </div>
        <datalist id={listId}>
          {data.clients.map((client) => (
            <option key={client.id} value={client.name} />
          ))}
        </datalist>
        {/* The errors use the same line, so nothing moves when they come and go. */}
        <p className={styles.addNote} data-hidden={hasErrors}>
          {invoice
            ? `Due ${formatDate(invoice.dueOn)}, expected around ${formatDate(invoice.expectedOn)}.`
            : 'Enter a client, an amount and a due date.'}
        </p>
      </form>
    </Glass>
  )
}
