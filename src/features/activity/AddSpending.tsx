// "Add spending" on Activity. form.ts checks what was typed, and the store saves it with today's
// date. It lowers the money in the bank, so Today, Plan and the moon change with it.
import { type SubmitEvent, useEffect, useId, useRef, useState } from 'react'
import { type Category, MAX_NAME } from '../../lib/store/data'
import { useLunex } from '../../lib/store/useLunex'
import { Button } from '../../ui/Button'
import { Glass } from '../../ui/Glass'
import { TextField } from '../../ui/TextField'
import styles from './Activity.module.css'
import { readSpending, type SpendingFields, spendingCategories } from './form'
import { monthName, monthOf } from './words'

const empty: SpendingFields = { name: '', amount: '', category: 'Food' }

/** `onAdded` gets the new transaction's id, so it can be undone, and the name of what was added. */
export function AddSpending({ onAdded }: { onAdded: (id: string, name: string) => void }) {
  const { data, store } = useLunex()
  const id = useId()
  const titleId = `${id}-title`
  const categoryId = `${id}-category`
  const noteId = `${id}-note`
  const form = useRef<HTMLFormElement>(null)

  const [fields, setFields] = useState(empty)
  const { spending, wrong, problem } = readSpending(fields)

  // A box is marked only after a try to add, and unmarked as soon as it is fixed.
  const [tries, setTries] = useState(0)
  const marked = (box: 'name' | 'amount') =>
    tries && wrong === box ? { 'aria-invalid': true, 'aria-describedby': noteId } : {}
  useEffect(() => {
    if (tries) form.current?.querySelector<HTMLInputElement>('[aria-invalid]')?.focus()
  }, [tries])

  function add(event: SubmitEvent) {
    event.preventDefault()
    if (!spending) return setTries(tries + 1)

    onAdded(store.addTransaction(spending), spending.name)
    // The category stays, for the next thing of the same kind.
    setFields({ ...empty, category: fields.category })
    setTries(0)
  }

  return (
    <Glass as="section" className={styles.add} aria-labelledby={titleId}>
      <h2 id={titleId}>Add spending</h2>
      {/* noValidate: our own words show under the button instead of the browser's bubbles. */}
      <form ref={form} noValidate onSubmit={add}>
        <TextField
          label="What was it?"
          placeholder="Coffee"
          maxLength={MAX_NAME}
          autoComplete="off"
          value={fields.name}
          onChange={(event) => setFields({ ...fields, name: event.target.value })}
          {...marked('name')}
        />
        <div className={styles.pair}>
          <TextField
            label="Amount, ₹"
            placeholder="0"
            inputMode="decimal"
            autoComplete="off"
            value={fields.amount}
            onChange={(event) => setFields({ ...fields, amount: event.target.value })}
            {...marked('amount')}
          />
          <div>
            <label className={styles.label} htmlFor={categoryId}>
              Category
            </label>
            {/* The box around it draws the arrow. */}
            <div className={styles.selectBox}>
              <select
                id={categoryId}
                className={styles.select}
                value={fields.category}
                onChange={(event) => setFields({ ...fields, category: event.target.value as Category })}
              >
                {spendingCategories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <Button type="submit" className={styles.addButton}>
          Add to {monthName(monthOf(data.today))}
        </Button>
        <p id={noteId} className={styles.note} data-wrong={Boolean(tries && wrong)}>
          {problem}
        </p>
      </form>
    </Glass>
  )
}
