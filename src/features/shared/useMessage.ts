// Remembers what the floating message on Owed and Plan is about. FloatingMessage.tsx shows it.
import { useState } from 'react'
import type { LunexData } from '../../lib/store/data'
import { useLunex } from '../../lib/store/useLunex'

/**
 * The message is over when the data changes again, or when the screen calls endMessage because the
 * user went on with something else. Call say after changing the store, not before.
 */
export function useMessage<Message>() {
  const { data, store } = useLunex()
  const [last, setLast] = useState<{ message: Message; data: LunexData } | null>(null)
  return {
    message: last?.data === data ? last.message : null,
    say: (message: Message) => setLast({ message, data: store.getSnapshot().data }),
    endMessage: () => setLast(null),
  }
}
