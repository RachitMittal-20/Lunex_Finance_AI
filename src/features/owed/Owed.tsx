// The Owed screen: everyone who owes you, a reminder to send, and a form to add someone.
// AppRoutes.tsx shows it at /owed. /owed?invoice=<id> opens that invoice, which is what "Draft
// reminder" on Today does. Numbers come from useLunex() and sentences from words.ts.
// This file keeps what the parts share: the chosen invoice, the messages being edited, and the
// floating message at the bottom.
import { startTransition, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { InvoiceReading } from '../../lib/money/engine'
import { useLunex } from '../../lib/store/useLunex'
import { Button } from '../../ui/Button'
import { Money } from '../../ui/Money'
import { FloatingMessage } from '../shared/FloatingMessage'
import { ScreenHead } from '../shared/ScreenHead'
import { useMessage } from '../shared/useMessage'
import { useEasedMoney } from '../today/useEased'
import { changedLine, clientOf, type PaidThing } from '../today/words'
import { AddInvoice } from './AddInvoice'
import { InvoiceList } from './InvoiceList'
import { note, type Tone } from './note'
import styles from './Owed.module.css'
import { type Draft, Reminder } from './Reminder'
import { openInvoices, owedLine, paidInvoices } from './words'

/** What the floating message is about. */
type Message =
  | { kind: 'paid' | 'undone'; thing: PaidThing }
  | { kind: 'added'; text: string }
  // Asks before a new tone replaces words the user wrote.
  | { kind: 'tone'; invoice: InvoiceReading; tone: Tone }

const firstDraft: Draft = { tone: 'friendly', edited: null }

export function Owed() {
  const { data, summary, store } = useLunex()
  const [params, setParams] = useSearchParams()

  // The chosen invoice is in the address. Without one, or with an unknown id, it is the first
  // in the list, which is the one to chase first.
  const open = openInvoices(summary)
  const asked = summary.invoices.find(({ id }) => id === params.get('invoice'))
  // After "They paid" the same client stays, or the next one would jump in under the finger.
  const [justPaidId, setJustPaidId] = useState<string | null>(null)
  const justPaid = summary.invoices.find(({ id }) => id === justPaidId)
  const chosen = asked ?? justPaid ?? open[0]

  // One draft for each invoice, so looking at another client never loses what was written.
  const [drafts, setDrafts] = useState<ReadonlyMap<string, Draft>>(new Map())
  const setDraft = (id: string, draft: Draft) => setDrafts((all) => new Map(all).set(id, draft))

  const { message, say, endMessage } = useMessage<Message>()

  // The pressed button often goes away. Move the keyboard to the message's own button, or after
  // Undo to the empty message, which comes just before the list.
  const messageButton = useRef<HTMLButtonElement>(null)
  const messageBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (message && message.kind !== 'added') {
      const target = message.kind === 'undone' ? messageBox : messageButton
      target.current?.focus({ preventScroll: true })
    }
  }, [message])

  // Bring the reminder into view after choosing an invoice, and when the address asks for one. On
  // phones it is under the list. It does not move when it is already on the screen.
  const [timesChosen, setTimesChosen] = useState(asked ? 1 : 0)
  const reminder = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!timesChosen) return
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    reminder.current?.scrollIntoView({ block: 'nearest', behavior: isStill ? 'auto' : 'smooth' })
  }, [timesChosen])

  function choose(id: string) {
    setJustPaidId(null)
    // Replaces the address, so Back leaves this screen instead of going through every choice.
    setParams({ invoice: id }, { replace: true })
    // The router changes the address in a transition. This waits for the same one, so the new
    // reminder is on the page before it is scrolled to.
    startTransition(() => setTimesChosen((times) => times + 1))
  }

  function setPaid(invoice: InvoiceReading, isPaid: boolean) {
    if (isPaid) {
      store.markPaid(invoice.id)
      if (invoice.id === chosen?.id) setJustPaidId(invoice.id)
    } else store.undoPaid(invoice.id)
    const thing: PaidThing = { kind: 'client', id: invoice.id, name: clientOf(data, invoice).name }
    say({ kind: isPaid ? 'paid' : 'undone', thing })
  }

  function chooseTone(invoice: InvoiceReading, tone: Tone) {
    const draft = drafts.get(invoice.id) ?? firstDraft
    if (tone === draft.tone) return
    const isEdited = draft.edited !== null && draft.edited !== note(invoice, draft.tone)
    if (isEdited) say({ kind: 'tone', invoice, tone })
    else setDraft(invoice.id, { tone, edited: null })
  }

  const shownOwed = useEasedMoney(summary.owed)

  return (
    <>
      <ScreenHead
        label="Owed to you"
        big={<Money size="large" paise={shownOwed} />}
        // As in the mockup, phones don't show this line. The list right below says the same.
        line={owedLine(data, summary)}
      />

      <FloatingMessage ref={messageBox} isShown={message !== null && message.kind !== 'undone'}>
        {message?.kind === 'paid' && (
          <>
            <p>{changedLine(message.thing, false, summary)}</p>
            <Button
              ref={messageButton}
              variant="secondary"
              onClick={() => {
                const invoice = summary.invoices.find(({ id }) => id === message.thing.id)
                if (invoice) setPaid(invoice, false)
              }}
            >
              Undo
            </Button>
          </>
        )}
        {message?.kind === 'undone' && <p>{changedLine(message.thing, true, summary)}</p>}
        {message?.kind === 'added' && <p>{message.text}</p>}
        {message?.kind === 'tone' && (
          <>
            <p>Switch to {message.tone}? This replaces the message you changed.</p>
            <div className={styles.messageButtons}>
              <Button
                variant="secondary"
                onClick={() => {
                  setDraft(message.invoice.id, { tone: message.tone, edited: null })
                  endMessage()
                }}
              >
                Switch
              </Button>
              <Button ref={messageButton} variant="secondary" onClick={endMessage}>
                Keep mine
              </Button>
            </div>
          </>
        )}
      </FloatingMessage>

      {/* Going on with anything here ends the message, so it never stays in the way. These run
          before the pressed button's own action, which can then show a new message. */}
      <div className={styles.content} onClickCapture={endMessage} onFocusCapture={endMessage}>
        <InvoiceList
          open={open}
          paid={paidInvoices(data, summary)}
          chosenId={chosen?.id}
          onChoose={choose}
          onPaid={setPaid}
        />
        {summary.invoices.length > 0 && (
          <div ref={reminder} className={styles.reminderPlace}>
            <Reminder
              invoice={chosen}
              draft={(chosen && drafts.get(chosen.id)) ?? firstDraft}
              onEdit={setDraft}
              onTone={chooseTone}
              onPaid={setPaid}
            />
          </div>
        )}
        <AddInvoice onAdded={(text) => say({ kind: 'added', text })} />
      </div>
    </>
  )
}
