// How screens read and change the data. src/main.tsx puts LunexProvider around the app and any
// component inside it calls useLunex(). The summary is worked out once, here, so every screen
// shows the same numbers.
import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { summary, type Summary } from '../money/engine'
import type { LunexStore, Snapshot } from './LunexStore'

interface Lunex extends Snapshot {
  /** The engine's answer for `data`. */
  summary: Summary
  /** Has the actions, for example `store.markPaid(id)`. */
  store: LunexStore
}

const LunexContext = createContext<Lunex | null>(null)

export function LunexProvider({ store, children }: { store: LunexStore; children: ReactNode }) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const value = useMemo(() => ({ ...snapshot, summary: summary(snapshot.data), store }), [snapshot, store])
  return <LunexContext value={value}>{children}</LunexContext>
}

export function useLunex(): Lunex {
  const lunex = useContext(LunexContext)
  if (!lunex) throw new Error('useLunex must be used inside LunexProvider')
  return lunex
}
