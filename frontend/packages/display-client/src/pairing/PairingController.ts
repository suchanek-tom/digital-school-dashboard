import { initPairing, PairingApiError, type PairInitResponse } from '../api/pairingApi'
import {
  openStompPairingChannel,
  type AbortReason,
  type OpenPairingChannel,
  type PairingChannel,
} from './pairingChannel'
import { saveDeviceToken } from './tokenStorage'

export type PairingErrorKind =
  | 'network' // server se nepodařilo zastihnout
  | 'server' // server odpověděl chybou
  | 'connection' // spadlo WebSocket spojení během čekání na potvrzení
  | 'storage' // token se nepodařilo uložit

export type PairingState =
  | { status: 'loading' }
  | { status: 'waiting'; code: string; expiresAt: number }
  | { status: 'expired'; reason: AbortReason }
  | { status: 'error'; kind: PairingErrorKind; retryAt: number | null }
  | { status: 'paired' }

export type PairingDeps = {
  init: (signal?: AbortSignal) => Promise<PairInitResponse>
  openChannel: OpenPairingChannel
  saveToken: (token: string) => void
  now: () => number
}

export const defaultPairingDeps: PairingDeps = {
  init: initPairing,
  openChannel: openStompPairingChannel,
  saveToken: saveDeviceToken,
  now: () => Date.now(),
}

/** Po vypršení kódu chvíli ukážeme důvod a pak automaticky načteme nový. */
export const EXPIRED_RESTART_DELAY_MS = 2_000
/**
 * Záloha, kdyby ABORT nedorazil: backend maže prošlé kódy po ~5 s, proto
 * po lokálním vypršení počkáme ještě tuto rezervu.
 */
export const EXPIRY_GRACE_MS = 8_000
export const RETRY_BASE_DELAY_MS = 3_000
export const RETRY_MAX_DELAY_MS = 30_000

/**
 * Řídí celý životní cyklus párování displeje (bez závislosti na Reactu):
 * init → čekání na potvrzení → uložení tokenu + ACK, včetně obnovy kódu
 * a opakování po chybě.
 */
export class PairingController {
  private state: PairingState = { status: 'loading' }
  private attempt = 0 // zneplatňuje zpožděné události starších pokusů
  private failures = 0
  private channel: PairingChannel | null = null
  private abortController: AbortController | null = null
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private disposed = false
  private readonly onStateChange: (state: PairingState) => void
  private readonly deps: PairingDeps

  constructor(
    onStateChange: (state: PairingState) => void,
    deps: PairingDeps = defaultPairingDeps,
  ) {
    this.onStateChange = onStateChange
    this.deps = deps
  }

  getState(): PairingState {
    return this.state
  }

  /** Spustí první pokus o získání kódu. */
  start(): void {
    void this.begin()
  }

  /** Ruční „Zkusit znovu“ / „Získat nový kód“ – nečeká na automatický restart. */
  retry(): void {
    void this.begin()
  }

  dispose(): void {
    this.disposed = true
    this.attempt++
    this.cleanup()
  }

  private setState(state: PairingState) {
    this.state = state
    this.onStateChange(state)
  }

  private cleanup() {
    this.timers.forEach(clearTimeout)
    this.timers.clear()
    this.abortController?.abort()
    this.abortController = null
    this.channel?.close()
    this.channel = null
  }

  private schedule(callback: () => void, delayMs: number) {
    const timer = setTimeout(() => {
      this.timers.delete(timer)
      callback()
    }, delayMs)
    this.timers.add(timer)
  }

  private async begin() {
    if (this.disposed) return
    this.cleanup()
    const attempt = ++this.attempt
    this.setState({ status: 'loading' })

    const controller = new AbortController()
    this.abortController = controller

    let response: PairInitResponse
    try {
      response = await this.deps.init(controller.signal)
    } catch (error) {
      if (attempt !== this.attempt) return
      const kind: PairingErrorKind =
        error instanceof PairingApiError && error.kind === 'server' ? 'server' : 'network'
      this.fail(kind)
      return
    }
    if (attempt !== this.attempt) return

    const expiresAt = this.deps.now() + response.expiresInSeconds * 1_000
    this.setState({ status: 'waiting', code: response.code, expiresAt })

    this.channel = this.deps.openChannel(response.code, {
      onToken: (token) => this.handleToken(attempt, token),
      onAbort: (reason) => this.handleAbort(attempt, reason),
      onLost: () => this.handleLost(attempt),
    })

    this.schedule(
      () => this.handleAbort(attempt, 'EXPIRED'),
      Math.max(0, expiresAt - this.deps.now()) + EXPIRY_GRACE_MS,
    )
  }

  private handleToken(attempt: number, token: string) {
    if (attempt !== this.attempt || this.state.status !== 'waiting') return
    const channel = this.channel

    try {
      // Token se musí uložit dřív než odešleme ACK, jinak by admin viděl
      // spárováno, ale display by token neměl.
      this.deps.saveToken(token)
    } catch {
      this.attempt++
      this.cleanup()
      this.setState({ status: 'error', kind: 'storage', retryAt: null })
      return
    }

    this.attempt++
    this.timers.forEach(clearTimeout)
    this.timers.clear()
    this.channel = null
    channel?.ack()
    this.setState({ status: 'paired' })
  }

  private handleAbort(attempt: number, reason: AbortReason) {
    if (attempt !== this.attempt || this.state.status !== 'waiting') return
    this.attempt++
    const next = this.attempt
    this.cleanup()
    this.setState({ status: 'expired', reason })
    this.schedule(() => {
      if (next === this.attempt) void this.begin()
    }, EXPIRED_RESTART_DELAY_MS)
  }

  private handleLost(attempt: number) {
    if (attempt !== this.attempt || this.state.status !== 'waiting') return
    this.attempt++
    this.cleanup()
    this.fail('connection')
  }

  private fail(kind: Exclude<PairingErrorKind, 'storage'>) {
    this.cleanup()
    const next = this.attempt
    const delay = Math.min(RETRY_MAX_DELAY_MS, RETRY_BASE_DELAY_MS * 2 ** this.failures)
    this.failures++
    this.setState({ status: 'error', kind, retryAt: this.deps.now() + delay })
    this.schedule(() => {
      if (next === this.attempt) void this.begin()
    }, delay)
  }
}
