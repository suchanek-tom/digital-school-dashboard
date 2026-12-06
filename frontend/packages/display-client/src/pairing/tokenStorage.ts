const STORAGE_KEY = 'display.deviceToken'

/** Vrátí uložený token zařízení, nebo `null` (nespárováno / úložiště nedostupné). */
export function loadDeviceToken(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/**
 * Uloží token zařízení. Vyhodí chybu, pokud se zápis nepovedl (zakázané
 * úložiště, plná kvóta) – volající pak nesmí potvrdit párování (ACK).
 */
export function saveDeviceToken(token: string): void {
  window.localStorage.setItem(STORAGE_KEY, token)
  if (window.localStorage.getItem(STORAGE_KEY) !== token) {
    throw new Error('Token se nepodařilo uložit.')
  }
}

export function clearDeviceToken(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // nic dalšího se dělat nedá
  }
}
