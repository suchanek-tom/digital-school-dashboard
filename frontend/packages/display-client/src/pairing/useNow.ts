import { useEffect, useState } from 'react'

/** Vrací aktuální čas a obnovuje ho každou sekundu (pro odpočty). */
export function useNow(active: boolean, intervalMs = 1_000): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!active) return
    const tick = () => setNow(Date.now())
    // Čas z doby, kdy odpočet neběžel, je zastaralý – obnovíme ho hned.
    const initial = setTimeout(tick, 0)
    const timer = setInterval(tick, intervalMs)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
    }
  }, [active, intervalMs])

  return now
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1_000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
