// What adding spending and marking something paid, and undoing them, do to the data. DemoStore.ts saves the results.
// Every function is pure: it returns new data and leaves the old data alone. When there is
// nothing to do it returns the same data, so doing something twice never counts money twice.
import { daysBetween } from '../money/dates'
import { summary } from '../money/engine'
import type { LunexData, Transaction } from './data'

/** Moves money in or out of the bank and lists it first in Activity. */
export function addTransaction(data: LunexData, transaction: Transaction): LunexData {
  return {
    ...data,
    cash: data.cash + transaction.amount,
    transactions: [transaction, ...data.transactions],
  }
}

/** Takes back spending that was added by hand. A client payment or a bill has its own undo. */
export function undoTransaction(data: LunexData, transactionId: string): LunexData {
  const transaction = data.transactions.find((item) => item.id === transactionId)
  if (!transaction?.byHand || transaction.amount > 0 || transaction.invoiceId || transaction.bill) return data
  return removeTransaction(data, transaction)
}

/** The opposite of addTransaction. */
function removeTransaction(data: LunexData, transaction: Transaction): LunexData {
  return {
    ...data,
    cash: data.cash - transaction.amount,
    transactions: data.transactions.filter((item) => item !== transaction),
  }
}

/** Sets paidOn, moves the money into the bank, and remembers how late this client was. */
export function markPaid(data: LunexData, invoiceId: string): LunexData {
  const invoice = data.invoices.find((item) => item.id === invoiceId)
  const client = data.clients.find((item) => item.id === invoice?.clientId)
  if (!invoice || !client || invoice.paidOn) return data

  // Early payments are negative, as the engine expects.
  const late = daysBetween(invoice.dueOn, data.today)
  const paid: LunexData = {
    ...data,
    invoices: data.invoices.map((item) => (item === invoice ? { ...item, paidOn: data.today } : item)),
    clients: data.clients.map((item) => (item === client ? { ...item, daysLate: [...item.daysLate, late] } : item)),
  }
  return addTransaction(paid, {
    id: `paid-${invoice.id}`,
    on: data.today,
    name: client.name,
    category: 'Client',
    amount: invoice.amount,
    invoiceId: invoice.id,
  })
}

/** Takes back everything markPaid did. */
export function undoPaid(data: LunexData, invoiceId: string): LunexData {
  const invoice = data.invoices.find((item) => item.id === invoiceId)
  const transaction = data.transactions.find((item) => item.invoiceId === invoiceId)
  if (!invoice?.paidOn || !transaction) return data

  const late = daysBetween(invoice.dueOn, invoice.paidOn)
  const unpaid: LunexData = {
    ...data,
    invoices: data.invoices.map((item) => (item === invoice ? { ...item, paidOn: null } : item)),
    clients: data.clients.map((item) => {
      if (item.id !== invoice.clientId) return item
      // Remove one matching number, the newest, so older history stays as it was.
      const newest = item.daysLate.lastIndexOf(late)
      return { ...item, daysLate: item.daysLate.filter((_, index) => index !== newest) }
    }),
  }
  return removeTransaction(unpaid, transaction)
}

/** Pays the bill's earliest unpaid date, if the engine already counts it. */
export function payBill(data: LunexData, billId: string): LunexData {
  // `due` is oldest first. A bill that is not in it has not been taken off `safe` yet, so paying
  // it would lower `safe`. This also stops a second press from paying next month's bill.
  const due = summary(data).due.find((item) => item.id === billId)
  const bill = data.bills.find((item) => item.id === billId)
  if (!due || !bill) return data

  const paid: LunexData = {
    ...data,
    bills: data.bills.map((item) => (item === bill ? { ...item, paidUntil: due.on } : item)),
  }
  return addTransaction(paid, {
    id: `bill-${bill.id}-${due.on}`,
    on: data.today,
    name: bill.name,
    category: bill.category,
    amount: -bill.amount,
    bill: { id: bill.id, paidUntilBefore: bill.paidUntil },
  })
}

/** Takes back the latest payBill for this bill. */
export function undoPayBill(data: LunexData, billId: string): LunexData {
  // Newest first, so this finds the latest payment.
  const transaction = data.transactions.find((item) => item.bill?.id === billId)
  const before = transaction?.bill?.paidUntilBefore
  if (!transaction || !before) return data

  const unpaid: LunexData = {
    ...data,
    bills: data.bills.map((item) => (item.id === billId ? { ...item, paidUntil: before } : item)),
  }
  return removeTransaction(unpaid, transaction)
}
