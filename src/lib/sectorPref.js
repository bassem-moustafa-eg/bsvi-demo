/**
 * The sector a person is working in.
 *
 * It is a display choice, kept on the device, not a data change: it decides the
 * order of the menu, which screens the sector actually uses and the words on the
 * entry view. The company's own sector stays on its tenant row; this only says
 * which lens the reader picked, and it can be changed at any time.
 */
import { useEffect, useState } from 'react'

const KEY = 'pvm.sector'
const EVT = 'pvm:sector'

export function readSectorPref() {
  try {
    return window.localStorage.getItem(KEY) || ''
  } catch {
    return ''
  }
}

export function setSectorPref(id) {
  try {
    window.localStorage.setItem(KEY, id)
  } catch {
    /* private browsing: the choice lasts for this page only */
  }
  window.dispatchEvent(new Event(EVT))
}

export function clearSectorPref() {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    /* nothing to clear */
  }
  window.dispatchEvent(new Event(EVT))
}

export function useSectorPref() {
  const [id, setId] = useState(readSectorPref)
  useEffect(() => {
    const read = () => setId(readSectorPref())
    window.addEventListener(EVT, read)
    window.addEventListener('storage', read)
    return () => {
      window.removeEventListener(EVT, read)
      window.removeEventListener('storage', read)
    }
  }, [])
  return id
}
