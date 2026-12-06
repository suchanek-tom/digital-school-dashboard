import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PairingApiError, type PairInitResponse } from '../api/pairingApi'
import { createFakeDeps, NOW } from './fakes'
import {
  EXPIRED_RESTART_DELAY_MS,
  EXPIRY_GRACE_MS,
  PairingController,
  RETRY_BASE_DELAY_MS,
  RETRY_MAX_DELAY_MS,
  type PairingState,
} from '../pairing/PairingController'

function setup(overrides: Parameters<typeof createFakeDeps>[0] = {}) {
  const fake = createFakeDeps(overrides)
  const states: PairingState[] = []
  const controller = new PairingController((s) => states.push(s), fake.deps)
  const last = () => states[states.length - 1]
  return { ...fake, controller, states, last }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PairingController – úspěšné párování', () => {
  it('načte kód, otevře kanál a zobrazí čekání s časem vypršení', async () => {
    const { controller, last, deps, lastChannel } = setup()

    controller.start()
    expect(last()).toEqual({ status: 'loading' })
    await vi.advanceTimersByTimeAsync(0)

    expect(last()).toEqual({ status: 'waiting', code: 'X7K9P2', expiresAt: NOW + 5 * 60_000 })
    expect(deps.openChannel).toHaveBeenCalledWith('X7K9P2', expect.any(Object))
    expect(lastChannel().code).toBe('X7K9P2')
  })

  it('po přijetí tokenu ho nejdřív uloží, pak pošle ACK a přepne na spárováno', async () => {
    const { controller, last, deps, calls, lastChannel } = setup()
    controller.start()
    await vi.advanceTimersByTimeAsync(0)

    lastChannel().events.onToken('device.jwt.token')

    expect(deps.saveToken).toHaveBeenCalledWith('device.jwt.token')
    expect(calls).toEqual(['save', 'ack'])
    expect(last()).toEqual({ status: 'paired' })
  })

  it('po spárování už nereaguje na další události ani časovače', async () => {
    const { controller, last, deps, lastChannel } = setup()
    controller.start()
    await vi.advanceTimersByTimeAsync(0)
    const channel = lastChannel()
    channel.events.onToken('t')

    channel.events.onAbort('EXPIRED')
    channel.events.onLost()
    await vi.advanceTimersByTimeAsync(10 * 60_000)

    expect(last()).toEqual({ status: 'paired' })
    expect(deps.init).toHaveBeenCalledTimes(1)
  })
})

describe('PairingController – expirace kódu', () => {
  it('po ABORT zobrazí důvod a po chvíli automaticky načte nový kód', async () => {
    const { controller, last, deps, lastChannel } = setup()
    vi.mocked(deps.init)
      .mockResolvedValueOnce({ code: 'AAAAAA', expiresInSeconds: 300 })
      .mockResolvedValueOnce({ code: 'BBBBBB', expiresInSeconds: 300 })
    controller.start()
    await vi.advanceTimersByTimeAsync(0)
    const first = lastChannel()

    first.events.onAbort('EXPIRED')

    expect(last()).toEqual({ status: 'expired', reason: 'EXPIRED' })
    expect(first.close).toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(EXPIRED_RESTART_DELAY_MS)

    expect(last()).toMatchObject({ status: 'waiting', code: 'BBBBBB' })
    expect(deps.init).toHaveBeenCalledTimes(2)
    expect(lastChannel().code).toBe('BBBBBB')
  })

  it('ACK_TIMEOUT se také zobrazí a obnoví', async () => {
    const { controller, last, lastChannel } = setup()
    controller.start()
    await vi.advanceTimersByTimeAsync(0)

    lastChannel().events.onAbort('ACK_TIMEOUT')

    expect(last()).toEqual({ status: 'expired', reason: 'ACK_TIMEOUT' })
  })

  it('tlačítko „Získat nový kód“ obnoví kód hned, bez čekání', async () => {
    const { controller, last, deps, lastChannel } = setup()
    controller.start()
    await vi.advanceTimersByTimeAsync(0)
    lastChannel().events.onAbort('EXPIRED')

    controller.retry()
    await vi.advanceTimersByTimeAsync(0)

    expect(last()).toMatchObject({ status: 'waiting' })
    expect(deps.init).toHaveBeenCalledTimes(2)

    // naplánovaný automatický restart nesmí běžet podruhé
    await vi.advanceTimersByTimeAsync(EXPIRED_RESTART_DELAY_MS * 2)
    expect(deps.init).toHaveBeenCalledTimes(2)
  })

  it('když ABORT nedorazí, kód po vypršení + rezervě sám obnoví', async () => {
    const { controller, last, deps } = setup()
    controller.start()
    await vi.advanceTimersByTimeAsync(0)

    await vi.advanceTimersByTimeAsync(5 * 60_000 + EXPIRY_GRACE_MS)
    expect(last()).toEqual({ status: 'expired', reason: 'EXPIRED' })

    await vi.advanceTimersByTimeAsync(EXPIRED_RESTART_DELAY_MS)
    expect(deps.init).toHaveBeenCalledTimes(2)
    expect(last()).toMatchObject({ status: 'waiting' })
  })

  it('pozdní token po ABORT ignoruje (nic neuloží ani nepotvrdí)', async () => {
    const { controller, deps, calls, lastChannel } = setup()
    controller.start()
    await vi.advanceTimersByTimeAsync(0)
    const channel = lastChannel()
    channel.events.onAbort('EXPIRED')

    channel.events.onToken('pozdě')

    expect(deps.saveToken).not.toHaveBeenCalled()
    expect(calls).toEqual([])
  })
})

describe('PairingController – chyby komunikace', () => {
  it('výpadek sítě při získání kódu: chyba network a automatický opakovaný pokus', async () => {
    const { controller, last, deps } = setup()
    vi.mocked(deps.init)
      .mockRejectedValueOnce(new PairingApiError('network', 'offline'))
      .mockResolvedValueOnce({ code: 'X7K9P2', expiresInSeconds: 300 })

    controller.start()
    await vi.advanceTimersByTimeAsync(0)

    expect(last()).toEqual({
      status: 'error',
      kind: 'network',
      retryAt: NOW + RETRY_BASE_DELAY_MS,
    })

    await vi.advanceTimersByTimeAsync(RETRY_BASE_DELAY_MS)
    expect(last()).toMatchObject({ status: 'waiting', code: 'X7K9P2' })
  })

  it('chyba serveru (5xx) se rozliší od sítě', async () => {
    const { controller, last, deps } = setup()
    vi.mocked(deps.init).mockRejectedValue(new PairingApiError('server', 'HTTP 503', 503))

    controller.start()
    await vi.advanceTimersByTimeAsync(0)

    expect(last()).toMatchObject({ status: 'error', kind: 'server' })
  })

  it('neznámá chyba se bere jako network', async () => {
    const { controller, last, deps } = setup()
    vi.mocked(deps.init).mockRejectedValue(new Error('něco jiného'))

    controller.start()
    await vi.advanceTimersByTimeAsync(0)

    expect(last()).toMatchObject({ status: 'error', kind: 'network' })
  })

  it('opakované selhání zpožďuje pokusy exponenciálně až do stropu', async () => {
    const { controller, last, deps } = setup()
    vi.mocked(deps.init).mockRejectedValue(new PairingApiError('network', 'offline'))
    const delays: number[] = []

    controller.start()
    await vi.advanceTimersByTimeAsync(0)
    for (let i = 0; i < 6; i++) {
      const state = last()
      if (state.status !== 'error' || state.retryAt === null) throw new Error('čekána chyba')
      const delay = state.retryAt - Date.now()
      delays.push(delay)
      await vi.advanceTimersByTimeAsync(delay)
    }

    expect(delays).toEqual([3_000, 6_000, 12_000, 24_000, RETRY_MAX_DELAY_MS, RETRY_MAX_DELAY_MS])
  })

  it('ruční „Zkusit znovu“ spustí pokus hned a zruší naplánovaný', async () => {
    const { controller, last, deps } = setup()
    vi.mocked(deps.init)
      .mockRejectedValueOnce(new PairingApiError('network', 'offline'))
      .mockResolvedValueOnce({ code: 'X7K9P2', expiresInSeconds: 300 })
    controller.start()
    await vi.advanceTimersByTimeAsync(0)

    controller.retry()
    await vi.advanceTimersByTimeAsync(0)

    expect(last()).toMatchObject({ status: 'waiting' })
    await vi.advanceTimersByTimeAsync(RETRY_MAX_DELAY_MS)
    expect(deps.init).toHaveBeenCalledTimes(2)
  })

  it('ztráta WebSocket spojení před potvrzením: chyba connection a nový kód', async () => {
    const { controller, last, deps, lastChannel } = setup()
    controller.start()
    await vi.advanceTimersByTimeAsync(0)
    const channel = lastChannel()

    channel.events.onLost()

    expect(last()).toMatchObject({ status: 'error', kind: 'connection' })
    expect(channel.close).toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(RETRY_BASE_DELAY_MS)
    expect(deps.init).toHaveBeenCalledTimes(2)
    expect(last()).toMatchObject({ status: 'waiting' })
  })

  it('selhání uložení tokenu: žádné ACK, chyba storage, bez automatického opakování', async () => {
    const { controller, last, deps, calls, lastChannel } = setup()
    vi.mocked(deps.saveToken).mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    controller.start()
    await vi.advanceTimersByTimeAsync(0)
    const channel = lastChannel()

    channel.events.onToken('token')

    expect(calls).toEqual([])
    expect(channel.ack).not.toHaveBeenCalled()
    expect(channel.close).toHaveBeenCalled()
    expect(last()).toEqual({ status: 'error', kind: 'storage', retryAt: null })

    await vi.advanceTimersByTimeAsync(RETRY_MAX_DELAY_MS * 2)
    expect(deps.init).toHaveBeenCalledTimes(1)
  })
})

describe('PairingController – úklid', () => {
  it('dispose zavře kanál a zruší všechny časovače i pozdní odpověď init', async () => {
    const { controller, deps, states, lastChannel } = setup()
    controller.start()
    await vi.advanceTimersByTimeAsync(0)
    const channel = lastChannel()
    const count = states.length

    controller.dispose()
    await vi.advanceTimersByTimeAsync(10 * 60_000)

    expect(channel.close).toHaveBeenCalled()
    expect(states).toHaveLength(count)
    expect(deps.init).toHaveBeenCalledTimes(1)
  })

  it('odpověď init, která dorazí po dispose, se zahodí', async () => {
    let resolveInit: (value: PairInitResponse) => void = () => {}
    const { controller, deps, states } = setup({
      init: () =>
        new Promise<PairInitResponse>((resolve) => {
          resolveInit = resolve
        }),
    })
    controller.start()

    controller.dispose()
    resolveInit({ code: 'LATE01', expiresInSeconds: 300 })
    await vi.advanceTimersByTimeAsync(0)

    expect(deps.openChannel).not.toHaveBeenCalled()
    expect(states).toEqual([{ status: 'loading' }])
  })
})
