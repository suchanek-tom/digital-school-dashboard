import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'

// PairingPage v tomto testu nesmí sahat na síť.
vi.mock('./api/pairingApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/pairingApi')>()),
  initPairing: vi.fn(() => new Promise(() => {})),
}))
vi.mock('./pairing/pairingChannel', () => ({
  openStompPairingChannel: vi.fn(() => ({ ack: vi.fn(), close: vi.fn() })),
}))

afterEach(() => window.localStorage.clear())

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

describe('směrování display clientu', () => {
  it('nespárovaná obrazovka z / přejde na párování', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { name: 'Párování obrazovky' })).toBeInTheDocument()
  })

  it('spárovaná obrazovka (uložený token) z / přejde rovnou na obsah', () => {
    window.localStorage.setItem('display.deviceToken', 'jwt')
    renderAt('/')
    expect(screen.getByTestId('display-page')).toBeInTheDocument()
  })

  it('spárovaná obrazovka se na /pairing nevrací', () => {
    window.localStorage.setItem('display.deviceToken', 'jwt')
    renderAt('/pairing')
    expect(screen.getByTestId('display-page')).toBeInTheDocument()
  })

  it('/display bez tokenu vrátí na párování', () => {
    renderAt('/display')
    expect(screen.getByRole('heading', { name: 'Párování obrazovky' })).toBeInTheDocument()
  })

  it('shows the not found page for an unknown route', () => {
    renderAt('/unknown-route')

    expect(
      screen.getByRole('heading', { name: 'Stránka nebyla nalezena' }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('link', { name: 'Zpět na obrazovku' }),
    ).toHaveAttribute('href', '/display')
  })
})
