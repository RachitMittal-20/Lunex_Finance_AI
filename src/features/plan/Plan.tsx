// The Plan screen: how many days the money lasts, and what makes it last longer.
// AppRoutes.tsx shows it at /plan. The data comes from useLunex(), the days from runway() through
// whatIf.ts, and the sentences from words.ts. Sliders, plans and boxes are only a what-if. Nothing
// is saved until "Save as my spending" is pressed.
// The page has two parts, which AppShell.module.css lines up with the picture: the top part on it,
// and the rest under it.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { formatRupees } from '../../lib/money/formatRupees'
import type { Spending } from '../../lib/store/data'
import { useLunex } from '../../lib/store/useLunex'
import { Button } from '../../ui/Button'
import { Choices } from '../../ui/Choices'
import { Glass } from '../../ui/Glass'
import { Slider } from '../../ui/Slider'
import { openInvoices } from '../owed/words'
import { FloatingMessage } from '../shared/FloatingMessage'
import { ScreenHead } from '../shared/ScreenHead'
import { useMessage } from '../shared/useMessage'
import { Chart } from './Chart'
import styles from './Plan.module.css'
import {
  careful,
  emergency,
  isEmpty,
  isSame,
  kinds,
  lastsWith,
  latePayment,
  mostMoney,
  perMonth,
  spendingChange,
} from './whatIf'
import {
  answerLabel,
  chartWords,
  helpLine,
  lastsParts,
  lateLabel,
  otherChoice,
  runsOutLine,
  shortAnswer,
  smallPrint,
  wayNames,
} from './words'

// The sliders of the mockup, in paise. One goes further only when more than this is saved.
const SLIDER_MAX = 8_000_00
const SLIDER_STEP = 100_00

/** Saving, or undoing it, with the spending before and after. */
interface Message {
  kind: 'saved' | 'undone'
  before: Spending
  after: Spending
}

export function Plan() {
  const { data, summary, store } = useLunex()

  // The what-ifs. `tried` is null while the sliders show the saved spending.
  const [way, setWay] = useState<'nobody' | 'usual'>('nobody')
  const [tried, setTried] = useState<Spending | null>(null)
  const [tickedIds, setTickedIds] = useState<ReadonlySet<string>>(new Set())
  const clientsPay = way === 'usual'
  const spending = tried ?? data.spending

  // Only invoices that are late now, so one paid on Owed no longer counts here.
  const chase = useMemo(() => openInvoices(summary).filter(({ status }) => status === 'chase'), [summary])
  const ticked = useMemo(() => chase.filter(({ id }) => tickedIds.has(id)), [chase, tickedIds])

  // These follow the sliders, so they are worked out again at every step of a drag.
  const shown = lastsWith(data, { spending, clientsPay, late: ticked })
  const other = lastsWith(data, { spending, clientsPay: !clientsPay, late: ticked })
  const change = spendingChange(data, spending, clientsPay)
  // These don't, so a drag does not wait for them, however many invoices there are.
  const now = useMemo(() => lastsWith(data, { spending: data.spending, clientsPay, late: [] }), [data, clientsPay])
  const payment = useMemo(() => latePayment(data, ticked, chase, clientsPay), [data, ticked, chase, clientsPay])
  const most = useMemo(() => mostMoney(data, chase), [data, chase])

  const { message, say, endMessage } = useMessage<Message>()
  // Save goes grey after a press. Move the keyboard to Undo, or after Undo to the empty message.
  const undoButton = useRef<HTMLButtonElement>(null)
  const messageBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (message) (message.kind === 'saved' ? undoButton : messageBox).current?.focus({ preventScroll: true })
  }, [message])

  function save() {
    const before = data.spending
    store.updateSpending(spending)
    setTried(null)
    say({ kind: 'saved', before, after: spending })
  }

  // The sliders keep what was tried, as before the press.
  function undoSave({ before, after }: Message) {
    store.updateSpending(before)
    setTried(after)
    say({ kind: 'undone', before, after })
  }

  function tick(id: string, isTicked: boolean) {
    const next = new Set(tickedIds)
    if (isTicked) next.add(id)
    else next.delete(id)
    setTickedIds(next)
  }

  const number = useRef<HTMLSpanElement>(null)
  const isNumberAway = useIsAway(number)
  const answer = isEmpty(data, spending) ? 'Nothing to plan yet' : shortAnswer(data, shown)
  const spokenAnswer = useSettled(answer)

  const howLong = 'How long your money lasts'
  const label = isEmpty(data, spending)
    ? { start: '', name: '', long: howLong, short: howLong }
    : answerLabel(data, clientsPay, ticked)
  const isAnyTicked = ticked.length > 0
  const { before, number: days, after } = lastsParts(data, shown)
  const help = helpLine(data, now, change, payment)
  const plans = [
    ['Now', data.spending],
    ['Careful', careful],
    ['Emergency', emergency],
  ] as const

  return (
    <>
      <div className={styles.top}>
        <ScreenHead
          className={styles.head}
          label={
            <span className={styles.oneLine}>
              <span>{label.start}</span>
              <span className={styles.name}>{label.name}</span>
              <span className={styles.onDesktop}>{label.long}</span> <span className={styles.onPhone}>{label.short}</span>
            </span>
          }
          big={
            <span ref={number} className={isEmpty(data, spending) ? styles.noNumber : styles.number}>
              {isEmpty(data, spending) ? (
                answer
              ) : (
                <>
                  {before && <span className={styles.unit}>{before}</span>}
                  {days}
                  <span className={styles.unit}>{after}</span>
                </>
              )}
            </span>
          }
          line={
            <span className={styles.runsOut}>
              <span>{runsOutLine(data, spending, shown)}</span>
            </span>
          }
        />

        <div className={styles.chartArea}>
          <Glass className={styles.ways}>
            <Choices
              label="Who pays"
              options={wayNames(isAnyTicked)}
              value={way}
              onChoose={(next) => {
                endMessage()
                setWay(next)
              }}
            />
          </Glass>
          <span className={styles.dotted}>Dotted: {otherChoice(clientsPay, isAnyTicked)}</span>
          <Chart
            today={data.today}
            shown={shown}
            other={other}
            most={most}
            description={chartWords(data, clientsPay, isAnyTicked, shown, other)}
          />
        </div>
      </div>

      <div className={styles.rest}>
        {/* Phones: the answer again while the big number is scrolled away, so it can always be seen
            next to the slider that changes it. It floats, so it moves nothing. */}
        {isNumberAway && (
          <div className={styles.bar} aria-hidden="true">
            {answer}
          </div>
        )}
        <p className={styles.unseen} aria-live="polite">
          {spokenAnswer}
        </p>

        <FloatingMessage ref={messageBox} isShown={message?.kind === 'saved'}>
          {message?.kind === 'saved' && (
            <>
              <p>Saved. Your spending is now {formatRupees(perMonth(message.after))} a month.</p>
              <Button ref={undoButton} variant="secondary" onClick={() => undoSave(message)}>
                Undo
              </Button>
            </>
          )}
          {message?.kind === 'undone' && (
            <p>Undone. Your spending is {formatRupees(perMonth(message.before))} a month again.</p>
          )}
        </FloatingMessage>

        {/* Going on with anything here ends the message, as on Owed. */}
        <div className={styles.whatIf} onClickCapture={endMessage} onFocusCapture={endMessage}>
          {/* One panel on phones. Desktops place the two parts side by side, without a panel. */}
          <Glass className={styles.panel}>
            <section className={styles.sliders} aria-labelledby="spending-title">
              <h2 id="spending-title">Everyday spending each month</h2>
              <div className={styles.sliderList}>
                {kinds.map((kind) => (
                  <Slider
                    key={kind}
                    label={kind}
                    value={spending[kind]}
                    valueText={formatRupees(spending[kind])}
                    min={0}
                    max={Math.max(SLIDER_MAX, Math.ceil(data.spending[kind] / SLIDER_STEP) * SLIDER_STEP)}
                    step={SLIDER_STEP}
                    onChange={(amount) => {
                      endMessage()
                      setTried({ ...spending, [kind]: amount })
                    }}
                  />
                ))}
              </div>
              <Button
                variant="secondary"
                className={styles.save}
                disabled={isSame(spending, data.spending)}
                onClick={save}
              >
                Save as my spending
              </Button>
            </section>

            <section className={styles.plans} aria-labelledby="plans-title">
              <h2 id="plans-title">Quick plans</h2>
              <div className={styles.planList}>
                {plans.map(([name, plan]) => (
                  <button
                    key={name}
                    type="button"
                    className={styles.plan}
                    aria-pressed={isSame(plan, spending)}
                    onClick={() => setTried(plan)}
                  >
                    <strong>{name}</strong>{' '}
                    <span className={styles.planAmount}>{formatRupees(perMonth(plan))} a month</span>
                  </button>
                ))}
              </div>
            </section>
          </Glass>

          {(chase.length > 0 || help) && (
            <Glass className={`${styles.panel} ${styles.helpPanel}`}>
              {chase.length > 0 && (
                <div className={styles.late} role="group" aria-label="Late clients">
                  {chase.map((invoice) => (
                    <label key={invoice.id}>
                      <input
                        type="checkbox"
                        checked={tickedIds.has(invoice.id)}
                        onChange={(event) => tick(invoice.id, event.target.checked)}
                      />
                      <span>{lateLabel(data, invoice, chase)}</span>
                    </label>
                  ))}
                </div>
              )}
              {help && <p className={styles.help}>{help}</p>}
            </Glass>
          )}

          <p className={styles.smallPrint}>{smallPrint(data, chase)}</p>
        </div>
      </div>
    </>
  )
}

/** True while less than nine tenths of the element is on the screen. */
function useIsAway(ref: RefObject<HTMLElement | null>): boolean {
  const [isAway, setIsAway] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const watch = new IntersectionObserver((entries) => setIsAway((entries.at(-1)?.intersectionRatio ?? 1) < 0.9), {
      threshold: 0.9,
    })
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [ref])
  return isAway
}

/** The text once it has stayed the same for a moment, so a drag is not read out at every step. */
function useSettled(text: string): string {
  const [settled, setSettled] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 600)
    return () => clearTimeout(timer)
  }, [text])
  return settled
}
