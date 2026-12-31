// The demo's store. Each visitor gets a private copy of the sample, kept only in their browser.
// src/main.tsx makes one and shares it with every screen through useLunex.tsx.
// Nothing here is sent to a server.
import { addDays } from '../money/dates'
import * as changes from './changes'
import { savedSchema, type LunexData, type Spending } from './data'
import type {
  LunexStore,
  NewBill,
  NewClient,
  NewInvoice,
  NewTransaction,
  Settings,
  Snapshot,
} from './LunexStore'
import { DEMO_TODAY, sample } from './sample'

export const DEMO_KEY = 'lunex:demo'

// 32 random letters and digits. crypto.randomUUID would be shorter, but browsers only have it on https
// and localhost, so it is missing when a phone opens the development server over Wi-Fi.
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')

export class DemoStore implements LunexStore {
  private snapshot: Snapshot = { data: sample, wasDamaged: false }
  private listeners = new Set<() => void>()

  // These two are arrow functions because React calls them without the store in front.
  getSnapshot = () => this.snapshot

  subscribe = (listener: () => void) => {
    // Listen to other tabs only while someone is listening to us.
    if (!this.listeners.size) window.addEventListener('storage', this.onOtherTab)
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
      if (!this.listeners.size) window.removeEventListener('storage', this.onOtherTab)
    }
  }

  // Another tab saved or reset the demo. Without this, the two tabs would overwrite each other.
  // The key is null when the other tab cleared everything.
  private onOtherTab = ({ key }: StorageEvent) => {
    if (key === DEMO_KEY || key === null) this.load()
  }

  load() {
    let text: string | null = null
    try {
      text = localStorage.getItem(DEMO_KEY)
    } catch {
      // Storage is blocked. The demo still works, but forgets changes when the page closes.
    }
    if (text === null) return this.show(sample)

    try {
      this.show({ ...savedSchema.parse(JSON.parse(text)), today: DEMO_TODAY })
    } catch {
      // The damaged copy stays in storage until the visitor reads the message or changes
      // something, so a quick reload cannot hide the message.
      this.show(sample, true)
    }
  }

  addClient(client: NewClient) {
    const id = newId()
    const { data } = this.snapshot
    this.save({ ...data, clients: [...data.clients, { ...client, id, daysLate: [] }] })
    return id
  }

  addInvoice(invoice: NewInvoice) {
    const { data } = this.snapshot
    this.save({ ...data, invoices: [...data.invoices, { ...invoice, id: newId(), paidOn: null }] })
  }

  markPaid(invoiceId: string) {
    this.save(changes.markPaid(this.snapshot.data, invoiceId))
  }

  undoPaid(invoiceId: string) {
    this.save(changes.undoPaid(this.snapshot.data, invoiceId))
  }

  addBill(bill: NewBill) {
    const { data } = this.snapshot
    // Paid up to yesterday, so one due today still counts and stays until it is paid.
    this.save({ ...data, bills: [...data.bills, { ...bill, id: newId(), paidUntil: addDays(data.today, -1) }] })
  }

  payBill(billId: string) {
    this.save(changes.payBill(this.snapshot.data, billId))
  }

  undoPayBill(billId: string) {
    this.save(changes.undoPayBill(this.snapshot.data, billId))
  }

  addTransaction(transaction: NewTransaction) {
    const id = newId()
    const { data } = this.snapshot
    this.save(changes.addTransaction(data, { ...transaction, id, on: data.today, byHand: true }))
    return id
  }

  undoTransaction(transactionId: string) {
    this.save(changes.undoTransaction(this.snapshot.data, transactionId))
  }

  updateSpending(spending: Partial<Spending>) {
    const { data } = this.snapshot
    this.save({ ...data, spending: { ...data.spending, ...spending } })
  }

  updateSettings(settings: Partial<Settings>) {
    this.save({ ...this.snapshot.data, ...settings })
  }

  dismissDamaged() {
    this.save({ ...this.snapshot.data })
  }

  /** The Reset demo action. */
  reset() {
    try {
      localStorage.removeItem(DEMO_KEY)
    } catch {
      // Storage is blocked, so there was nothing saved.
    }
    this.show(sample)
  }

  // Checks the new data, saves it and tells every screen. Throws if the data is not valid.
  private save(next: LunexData) {
    if (next === this.snapshot.data) return
    const saved = savedSchema.parse(next)
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify(saved))
    } catch {
      // Storage is full or blocked. The change still shows until the page closes.
    }
    this.show({ ...saved, today: DEMO_TODAY })
  }

  private show(data: LunexData, wasDamaged = false) {
    this.snapshot = { data, wasDamaged }
    for (const listener of this.listeners) listener()
  }
}
