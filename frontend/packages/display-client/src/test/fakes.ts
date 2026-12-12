import { vi, type Mock } from 'vitest'
import type { PairInitResponse } from '../api/pairingApi'
import type { PairingChannel, PairingChannelEvents } from '../pairing/pairingChannel'
import type { PairingDeps } from '../pairing/PairingController'

export type FakeChannel = {
  code: string
  events: PairingChannelEvents
  ack: Mock<PairingChannel['ack']>
  close: Mock<PairingChannel['close']>
}

export const NOW = 1_700_000_000_000

/** Závislosti řadiče s ovladatelným backendem a kanálem. */
export function createFakeDeps(overrides: Partial<PairingDeps> = {}) {
  const channels: FakeChannel[] = []
  const calls: string[] = []

  const deps: PairingDeps = {
    init: vi.fn<PairingDeps['init']>(
      async (): Promise<PairInitResponse> => ({ code: 'X7K9P2', expiresInSeconds: 300 }),
    ),
    openChannel: vi.fn((code: string, events: PairingChannelEvents) => {
      const channel: FakeChannel = {
        code,
        events,
        ack: vi.fn<PairingChannel['ack']>(() => {
          calls.push('ack')
        }),
        close: vi.fn<PairingChannel['close']>(),
      }
      channels.push(channel)
      return channel
    }),
    saveToken: vi.fn(() => {
      calls.push('save')
    }),
    now: () => Date.now(),
    ...overrides,
  }

  return { deps, channels, calls, lastChannel: () => channels[channels.length - 1] }
}
