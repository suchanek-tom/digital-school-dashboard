import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PairingApiError } from '../api/pairingApi'
import { createFakeDeps } from './fakes'
import { EXPIRED_RESTART_DELAY_MS, RETRY_BASE_DELAY_MS } from '../pairing/PairingController'
import DisplayPage from '../pages/DisplayPage'
import PairingPage from '../pages/PairingPage'

function renderPairing(overrides: Parameters<typeof createFakeDeps>[0] = {}) {
  const fake = createFakeDeps(overrides)
  render(
    <MemoryRouter initialEntries={['/pairing']}>
      <Routes>
        <Route path="/pairing" element={<PairingPage deps={fake.deps} />} />
        <Route path="/display" element={<DisplayPage />} />
      </Routes>
    </MemoryRouter>,
  )
  return fake
}

describe('PairingPage', () => {
  it('zobrazí párovací kód, odpočet a pokyny ke spárování', async () => {
    renderPairing()

    expect(await screen.findByTestId('pairing-code')).toHaveAccessibleName(
      'Párovací kód: X 7 K 9 P 2',
    )
    expect(screen.getByTestId('pairing-code')).toHaveTextContent('X7K9P2')
    await waitFor(() =>
      expect(screen.getByText(/Platnost kódu vyprší za/)).toHaveTextContent('05:00'),
    )
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText(/Zadejte kód zobrazený na této obrazovce/)).toBeInTheDocument()
    expect(screen.getByText(/Čeká se na potvrzení v administraci/)).toBeInTheDocument()
  })

  it('po úspěšném spárování uloží token a přepne na režim zobrazování obsahu', async () => {
    const saved: string[] = []
    const fake = renderPairing({
      saveToken: (token) => {
        saved.push(token)
        window.localStorage.setItem('display.deviceToken', token)
      },
    })
    await screen.findByTestId('pairing-code')

    act(() => fake.lastChannel().events.onToken('jwt-token'))

    expect(await screen.findByTestId('display-page')).toBeInTheDocument()
    expect(saved).toEqual(['jwt-token'])
    expect(fake.lastChannel().ack).toHaveBeenCalledTimes(1)
  })

  it('expirovaný kód: ukáže upozornění a nabídne tlačítko pro nový kód', async () => {
    const fake = renderPairing()
    vi.mocked(fake.deps.init)
      .mockResolvedValueOnce({ code: 'AAAAAA', expiresInSeconds: 300 })
      .mockResolvedValueOnce({ code: 'BBBBBB', expiresInSeconds: 300 })
    // první render už zavolal init, proto čekáme na jeho kód
    await screen.findByTestId('pairing-code')

    act(() => fake.lastChannel().events.onAbort('EXPIRED'))

    expect(screen.getByRole('alert')).toHaveTextContent('Platnost kódu vypršela')
    await userEvent.click(screen.getByRole('button', { name: 'Získat nový kód' }))

    expect(await screen.findByTestId('pairing-code')).toHaveTextContent('AAAAAA')
    expect(fake.deps.init).toHaveBeenCalledTimes(2)
  })

  it('expirovaný kód se po krátké pauze obnoví sám', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const fake = renderPairing()
      await screen.findByTestId('pairing-code')

      act(() => fake.lastChannel().events.onAbort('EXPIRED'))
      expect(screen.getByRole('alert')).toBeInTheDocument()

      await act(() => vi.advanceTimersByTimeAsync(EXPIRED_RESTART_DELAY_MS))

      expect(await screen.findByTestId('pairing-code')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(fake.deps.init).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('výpadek sítě: ukáže chybu a po „Zkusit znovu“ se kód zobrazí', async () => {
    const fake = createFakeDeps()
    vi.mocked(fake.deps.init)
      .mockRejectedValueOnce(new PairingApiError('network', 'offline'))
      .mockResolvedValue({ code: 'X7K9P2', expiresInSeconds: 300 })
    render(
      <MemoryRouter initialEntries={['/pairing']}>
        <Routes>
          <Route path="/pairing" element={<PairingPage deps={fake.deps} />} />
        </Routes>
      </MemoryRouter>,
    )

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Nelze se spojit se serverem')
    await waitFor(() =>
      expect(alert).toHaveTextContent(`Další pokus za ${RETRY_BASE_DELAY_MS / 1_000} s`),
    )

    await userEvent.click(screen.getByRole('button', { name: 'Zkusit znovu' }))

    expect(await screen.findByTestId('pairing-code')).toHaveTextContent('X7K9P2')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('nedostupné API (HTTP 5xx) se zobrazí jako chyba serveru', async () => {
    const fake = createFakeDeps()
    vi.mocked(fake.deps.init).mockRejectedValue(new PairingApiError('server', 'HTTP 503', 503))
    render(
      <MemoryRouter initialEntries={['/pairing']}>
        <PairingPage deps={fake.deps} />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Server je momentálně nedostupný')
  })

  it('ztráta spojení při čekání se zobrazí jako chyba spojení', async () => {
    const fake = renderPairing()
    await screen.findByTestId('pairing-code')

    act(() => fake.lastChannel().events.onLost())

    expect(screen.getByRole('alert')).toHaveTextContent('Spojení se serverem bylo přerušeno')
  })

  it('selhání uložení tokenu: chyba, žádný přechod na obsah a žádné ACK', async () => {
    const fake = renderPairing({
      saveToken: () => {
        throw new Error('storage disabled')
      },
    })
    await screen.findByTestId('pairing-code')
    const channel = fake.lastChannel()

    act(() => channel.events.onToken('jwt-token'))

    expect(screen.getByRole('alert')).toHaveTextContent('Párování se nepodařilo dokončit')
    expect(screen.queryByTestId('display-page')).not.toBeInTheDocument()
    expect(channel.ack).not.toHaveBeenCalled()
  })
})
