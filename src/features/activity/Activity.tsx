// The Activity screen: what was spent in a month, every transaction in it, and a form to add
// spending. AppRoutes.tsx shows it at /activity. The transactions come from useLunex(), the sums
// and filters from words.ts. Choosing a month, a filter or a search saves nothing. Spending just
// added can be taken back with the Undo in the floating message.
// Transaction names are untrusted text. React shows them as plain text.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { formatShortDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import { useLunex } from '../../lib/store/useLunex'
import { Button } from '../../ui/Button'
import { Choices } from '../../ui/Choices'
import { Glass } from '../../ui/Glass'
import { Money } from '../../ui/Money'
import { FloatingMessage } from '../shared/FloatingMessage'
import { ScreenHead } from '../shared/ScreenHead'
import { useMessage } from '../shared/useMessage'
import styles from './Activity.module.css'
import { AddSpending } from './AddSpending'
import {
  addedLine,
  inMonth,
  type Kind,
  kinds,
  matching,
  monthName,
  monthNameAndYear,
  monthOf,
  monthTotals,
  olderMonths,
  recentMonths,
  removedLine,
  shortMonthName,
  shortMonthNameAndYear,
} from './words'

/** What the floating message is about: spending just added, or just taken back. */
type Message = { kind: 'added'; id: string; name: string } | { kind: 'removed'; name: string }

export function Activity() {
  const { data, summary, store } = useLunex()
  const thisMonth = monthOf(data.today)
  const months = recentMonths(data.today)
  const older = olderMonths(data.transactions, data.today)

  const [picked, setMonth] = useState(thisMonth)
  // An older month can go away, when another tab resets the demo.
  const month = months.includes(picked) || older.includes(picked) ? picked : thisMonth
  const isOlder = older.includes(month)
  const title = isOlder ? monthNameAndYear(month) : monthName(month)
  const [kind, setKind] = useState<Kind>('all')
  const [search, setSearch] = useState('')
  const isWide = useIsWide()
  const { message, say, endMessage } = useMessage<Message>()

  // As after "They paid" on Owed, the keyboard moves to Undo, and after Undo to the empty
  // message, which comes just before the list.
  const undoButton = useRef<HTMLButtonElement>(null)
  const messageBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (message) (message.kind === 'added' ? undoButton : messageBox).current?.focus({ preventScroll: true })
  }, [message])

  // The big numbers are for the whole month. The filter and search only change the list.
  const whole = inMonth(data.transactions, month)
  const { spent, came, kept } = monthTotals(whole)
  const rows = matching(whole, kind, search)

  // Shows the new row: it is in this month and at the top, whatever was chosen before.
  function added(id: string, name: string) {
    setMonth(thisMonth)
    setKind('all')
    setSearch('')
    say({ kind: 'added', id, name })
  }

  function undo(id: string, name: string) {
    store.undoTransaction(id)
    say({ kind: 'removed', name })
  }

  return (
    <>
      <ScreenHead
        className={styles.head}
        label={`Spent in ${title}`}
        big={
          <span className={styles.number}>
            <Money size="large" paise={spent} />
          </span>
        }
        line={`${formatRupees(came)} came in, ${formatRupees(kept)} kept`}
      />

      <FloatingMessage ref={messageBox} isShown={message?.kind === 'added'}>
        {message?.kind === 'added' && (
          <>
            <p>{addedLine(message.name, summary)}</p>
            <Button
              ref={undoButton}
              variant="secondary"
              // The second press of a double click on "Add" can land here. It must not undo.
              onClick={({ detail: presses }) => presses < 2 && undo(message.id, message.name)}
            >
              Undo
            </Button>
          </>
        )}
        {message?.kind === 'removed' && <p>{removedLine(message.name, summary)}</p>}
      </FloatingMessage>

      {/* Going on with anything here ends the message, as on Owed. */}
      <div className={styles.content} onClickCapture={endMessage} onFocusCapture={endMessage}>
        <Glass as="section" className={styles.list} aria-label="Transactions">
          <div className={styles.controls}>
            <div className={styles.monthPicker}>
              <Choices
                label="Month"
                className={styles.months}
                options={months.map((each) => [each, shortMonthName(each)] as const)}
                value={month}
                onChoose={setMonth}
              />
              {older.length > 0 && (
                <div className={`${styles.selectBox} ${styles.older}`} data-chosen={isOlder}>
                  <select aria-label="Older months" value={isOlder ? month : ''} onChange={(event) => setMonth(event.target.value)}>
                    <option value="" disabled>
                      Older
                    </option>
                    {older.map((each) => (
                      <option key={each} value={each}>
                        {shortMonthNameAndYear(each)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <Choices label="Money in or out" className={styles.kinds} options={kinds} value={kind} onChoose={setKind} />
            <input
              type="search"
              className={styles.search}
              aria-label="Search transactions"
              placeholder={isWide ? 'Search by name or category' : 'Search'}
              autoComplete="off"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          {/* Phones show each row as two lines, without the column names. */}
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Transaction</th>
                <th scope="col">Category</th>
                <th scope="col">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, on, name, category, amount }) => (
                <tr key={id}>
                  <td className={styles.date}>{formatShortDate(on)}</td>
                  <th scope="row" className={styles.name}>
                    {name}
                  </th>
                  <td className={styles.category}>{category}</td>
                  <td className={styles.amount} data-in={amount > 0}>
                    {amount > 0 ? '+' : ''}
                    {formatRupees(amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!rows.length && (
            <p className={styles.empty}>
              {whole.length ? (
                <>
                  Nothing matches.<span className={styles.onDesktop}> Try another word or month.</span>
                </>
              ) : data.transactions.length ? (
                `Nothing in ${title} yet.`
              ) : (
                'Nothing has come in or gone out yet.'
              )}
            </p>
          )}
        </Glass>

        <AddSpending onAdded={added} />
      </div>
    </>
  )
}

// 768px is the phone and desktop line used in every stylesheet. Only the search box's hint needs
// it here, because CSS can't change a placeholder.
const WIDE = '(min-width: 768px)'

function watchWidth(onChange: () => void) {
  const query = window.matchMedia(WIDE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const useIsWide = () => useSyncExternalStore(watchWidth, () => window.matchMedia(WIDE).matches)
