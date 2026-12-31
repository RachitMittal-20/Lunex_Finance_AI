// What any Lunex store can do. Screens only know this interface, through useLunex.tsx, so they
// don't care where the data is kept. DemoStore.ts keeps it in the browser.
import type { Category, LunexData, Spending } from './data'

export interface NewClient {
  name: string
  /** The user's own guess, used until this client has paid something. */
  guessDaysLate?: number
}

export interface NewInvoice {
  clientId: string
  amount: number
  dueOn: string
}

export interface NewBill {
  name: string
  amount: number
  dayOfMonth: number
  category: Category
}

export interface NewTransaction {
  name: string
  category: Category
  /** Money in is positive and money out is negative. */
  amount: number
}

export interface Settings {
  cash: number
  buffer: number
}

/** One moment of the store. A change makes a new object and never edits an old one. */
export interface Snapshot {
  data: LunexData
  /** True when the saved data was damaged and the sample was used instead. The shell says so. */
  wasDamaged: boolean
}

/**
 * All amounts are whole paise. An action given something invalid, such as an unknown client or
 * an amount of 0, throws and changes nothing, so forms check their fields first.
 */
export interface LunexStore {
  getSnapshot(): Snapshot
  /** Calls `listener` after every change. Returns a function that stops it. */
  subscribe(listener: () => void): () => void

  /** Reads the saved data. */
  load(): void
  /** Returns the new client's id, so an invoice can be added straight after. */
  addClient(client: NewClient): string
  addInvoice(invoice: NewInvoice): void
  /** The client paid today. Does nothing if the invoice is already paid. */
  markPaid(invoiceId: string): void
  undoPaid(invoiceId: string): void
  addBill(bill: NewBill): void
  /**
   * Pays the bill's earliest unpaid date. Only for bills listed in the summary's `due`: that money
   * is already set aside, so `safe` stays the same. Does nothing for any other bill.
   */
  payBill(billId: string): void
  /** Takes back the latest payment of this bill. */
  undoPayBill(billId: string): void
  /** Money that came in or went out today. It changes cash. Returns the new transaction's id. */
  addTransaction(transaction: NewTransaction): string
  /**
   * Takes back spending added with addTransaction. Does nothing for money in, a client payment, a
   * bill, or something already taken back.
   */
  undoTransaction(transactionId: string): void
  updateSpending(changes: Partial<Spending>): void
  updateSettings(changes: Partial<Settings>): void

  /** The user has read the message about damaged data. */
  dismissDamaged(): void
  /** Starts again from the sample. Only the demo has this. */
  reset?(): void
}
