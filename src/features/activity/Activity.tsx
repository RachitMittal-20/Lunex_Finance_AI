// The Activity screen: what was spent in a month, every transaction in it, and a form to add
// spending. AppRoutes.tsx shows it at /activity. The transactions come from useLunex(), the sums
// and filters from words.ts. Choosing a month, a filter or a search saves nothing.
// Transaction names are untrusted text. React shows them as plain text.
import { useState, useSyncExternalStore } from 'react'
import { formatShortDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import { useLunex } from '../../lib/store/useLunex'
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
  monthOf,
  monthTotals,
  recentMonths,
  shortMonthName,
} from './words'

export function Activity() {
  const { data, summary } = useLunex()
  const thisMonth = monthOf(data.today)

  const [month, setMonth] = useState(thisMonth)
  const [kind, setKind] = useState<Kind>('all')
  const [search, setSearch] = useState('')
  const isWide = useIsWide()
  // The name of what was just added.
  const { message, say, endMessage } = useMessage<string>()

  // The big numbers are for the whole month. The filter and search only change the list.
  const whole = inMonth(data.transactions, month)
  const { spent, came, kept } = monthTotals(whole)
  const rows = matching(whole, kind, search)

  // Shows the new row: it is in this month and at the top, whatever was chosen before.
  function added(name: string) {
    setMonth(thisMonth)
    setKind('all')
    setSearch('')
    say(name)
  }

  return (
    <>
      <ScreenHead
        className={styles.head}
        label={`Spent in ${monthName(month)}`}
        big={
          <span className={styles.number}>
            <Money size="large" paise={spent} />
          </span>
        }
        line={`${formatRupees(came)} came in, ${formatRupees(kept)} kept`}
      />

      <FloatingMessage isShown={message !== null}>
        {message !== null && <p>{addedLine(message, summary)}</p>}
      </FloatingMessage>

      {/* Going on with anything here ends the message, as on Owed. */}
      <div className={styles.content} onClickCapture={endMessage} onFocusCapture={endMessage}>
        <Glass as="section" className={styles.list} aria-label="Transactions">
          <div className={styles.controls}>
            <Choices
              label="Month"
              className={styles.months}
              options={recentMonths(data.today).map((each) => [each, shortMonthName(each)] as const)}
              value={month}
              onChoose={setMonth}
            />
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
                `Nothing in ${monthName(month)} yet.`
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
