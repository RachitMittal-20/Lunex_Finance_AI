// The Today screen: what is safe to spend until the next client pays, and who to chase.
// AppRoutes.tsx shows it at /. Numbers come from useLunex(), sentences from words.ts, and marking
// something paid goes to the store. The page has two parts, which AppShell.module.css lines up
// with the picture: the top part on it, and the rest under it.
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { formatShortDate } from '../../lib/money/formatDate'
import { formatRupees } from '../../lib/money/formatRupees'
import type { LunexData } from '../../lib/store/data'
import { useLunex } from '../../lib/store/useLunex'
import { Button, ButtonLink } from '../../ui/Button'
import { Glass } from '../../ui/Glass'
import { Money } from '../../ui/Money'
import { Moon } from '../../ui/Moon'
import { ResetDemo } from './ResetDemo'
import { Timeline } from './Timeline'
import styles from './Today.module.css'
import { useEased, useEasedMoney } from './useEased'
import {
  billToConfirm,
  changedLine,
  chaseCard,
  headline,
  moonWords,
  nextCard,
  nextLine,
  perDayLine,
  working,
  type PaidThing,
} from './words'

/** The last thing done on this screen, and the data right after it. */
interface LastAction {
  thing: PaidThing
  wasUndone: boolean
  data: LunexData
}

export function Today() {
  const { data, summary, store } = useLunex()
  const [isOpen, setIsOpen] = useState(false)
  const workingId = useId()

  // What just changed, with its Undo. Any other change makes new data, and then this is over.
  const [last, setLast] = useState<LastAction | null>(null)
  const changed = last?.data === data ? last : null

  function setPaid(thing: PaidThing, isPaid: boolean) {
    if (thing.kind === 'client') {
      if (isPaid) store.markPaid(thing.id)
      else store.undoPaid(thing.id)
    } else if (isPaid) store.payBill(thing.id)
    else store.undoPayBill(thing.id)
    setLast({ thing, wasUndone: !isPaid, data: store.getSnapshot().data })
  }

  // The pressed button often goes away. Move the keyboard to Undo, or after Undo to the messages.
  const undo = useRef<HTMLButtonElement>(null)
  const notes = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (last) (last.wasUndone ? notes : undo).current?.focus()
  }, [last])

  const shownSafe = useEasedMoney(summary.safe)
  const shownOwed = useEasedMoney(summary.owed)
  const shownMoon = useEased(summary.moon)

  const { lines, total } = working(data, summary)
  const bill = billToConfirm(data, summary)
  const next = nextCard(data, summary)
  const chase = chaseCard(data, summary)
  const { late } = chase

  return (
    <>
      <div className={styles.top}>
        <div className={styles.head}>
          <h1 className={styles.headline}>
            <span className={styles.until}>{headline(data, summary)}</span> <Money size="hero" paise={shownSafe} />
          </h1>
          <p className={styles.perDay}>{perDayLine(data, summary)}</p>
          <Button
            variant="text"
            className={styles.how}
            aria-expanded={isOpen}
            aria-controls={workingId}
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? 'Hide the maths' : 'How is this worked out?'}
          </Button>

          <div className={styles.moonRow}>
            <div className={styles.moon}>
              <Moon value={shownMoon} description={moonWords(summary)} />
            </div>
            <p className={styles.moonText}>
              <strong>{formatRupees(shownSafe)} ready</strong>
              <br />
              {formatRupees(shownOwed)} owed
            </p>
          </div>

          <Glass id={workingId} className={styles.working} hidden={!isOpen}>
            <dl>
              {lines.map(({ key, label, amount }) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{formatRupees(amount)}</dd>
                </div>
              ))}
              <div className={styles.total}>
                <dt>{total.label}</dt>
                <dd>{formatRupees(total.amount)}</dd>
              </div>
            </dl>
            <p>Money you are owed is never counted.</p>
          </Glass>
        </div>

        <div className={styles.notes} ref={notes} tabIndex={-1}>
          {/* Always on the page, because screen readers only announce changes inside something
              that was already there. */}
          <div aria-live="polite">
            {changed && !changed.wasUndone && (
              <Glass className={styles.note}>
                <p>{changedLine(changed.thing, false, summary)}</p>
                <Button ref={undo} variant="secondary" onClick={() => setPaid(changed.thing, false)}>
                  Undo
                </Button>
              </Glass>
            )}
            {changed?.wasUndone && <p className={styles.unseen}>{changedLine(changed.thing, true, summary)}</p>}
          </div>
          {bill && (
            <Glass className={styles.note}>
              <p>
                Has {bill.name} left your account?
                <span className={styles.small}>{bill.detail}</span>
              </p>
              <Button variant="secondary" onClick={() => setPaid({ kind: 'bill', id: bill.id, name: bill.name }, true)}>
                Yes, it&rsquo;s paid
              </Button>
            </Glass>
          )}
          {/* Phones only. Desktops have the longer "Next money in" further down. */}
          {next && (
            <Glass className={styles.next}>
              <div>
                <span className={styles.small}>Next money in</span>
                <strong>{next.name}</strong>
              </div>
              <div className={styles.nextAmount}>
                <strong>{next.amount}</strong>
                <span className={styles.small}>{next.when}</span>
              </div>
            </Glass>
          )}
        </div>

        <Glass as="section" className={styles.chase} aria-labelledby="chase-title">
          {chase.label && <span className={styles.chaseLabel}>{chase.label}</span>}
          <h2 id="chase-title">{chase.title}</h2>
          <p>{chase.body}</p>
          <div className={styles.buttons}>
            {late && (
              <>
                <ButtonLink to={`/owed?invoice=${encodeURIComponent(late.invoiceId)}`}>Draft reminder</ButtonLink>
                <Button
                  variant="secondary"
                  onClick={() => setPaid({ kind: 'client', id: late.invoiceId, name: late.name }, true)}
                >
                  They paid
                </Button>
              </>
            )}
            {chase.link && (
              <ButtonLink variant="secondary" to="/owed">
                {chase.link}
              </ButtonLink>
            )}
          </div>
        </Glass>

        <Timeline className={styles.timeline} />
      </div>

      <div className={styles.rest}>
        <section className={styles.nextMoney} aria-labelledby="next-title">
          <h2 id="next-title">Next money in</h2>
          <p>{nextLine(data, summary)}</p>
          {summary.owed > 0 && <Link to="/owed">See everyone who owes you</Link>}
        </section>

        <section className={styles.activity} aria-labelledby="activity-title">
          <h2 id="activity-title">Latest activity</h2>
          {data.transactions.length ? (
            <table>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Transaction</th>
                  <th scope="col">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.transactions.slice(0, 3).map(({ id, on, name, amount }) => (
                  <tr key={id}>
                    <td>{formatShortDate(on)}</td>
                    <th scope="row">{name}</th>
                    <td>
                      {amount > 0 ? '+' : ''}
                      {formatRupees(amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>Nothing has come in or gone out yet.</p>
          )}
        </section>

        <ResetDemo />
      </div>
    </>
  )
}
