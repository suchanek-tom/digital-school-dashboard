import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  // některé testy běží v prostředí `node` (bez DOM)
  if (typeof window === 'undefined') return
  cleanup()
  window.localStorage.clear()
})
