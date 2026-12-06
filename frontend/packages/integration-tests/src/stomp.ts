import { Client, type IFrame } from '@stomp/stompjs'
import { config } from './config.ts'

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const DEFAULT_TIMEOUT_MS = 8_000

// Spring's simple broker doesn't send STOMP receipts. A rejected subscription is answered with
// an ERROR frame within a few ms, so a subscription counts as accepted when none arrives in
// this time. It also gives the server time to register the subscription before anything is
// published to it.
const SUBSCRIPTION_SETTLE_MS = 300

/** Messages received on one subscription. */
export class Inbox<T> {
  private readonly items: T[] = []
  private readonly waiters: Array<(item: T) => void> = []

  push(item: T) {
    const waiter = this.waiters.shift()
    if (waiter) {
      waiter(item)
    } else {
      this.items.push(item)
    }
  }

  next(timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
    const queued = this.items.shift()
    if (queued !== undefined) {
      return Promise.resolve(queued)
    }
    return new Promise<T>((resolve, reject) => {
      const waiter = (item: T) => {
        clearTimeout(timer)
        resolve(item)
      }
      const timer = setTimeout(() => {
        this.waiters.splice(this.waiters.indexOf(waiter), 1)
        reject(new Error(`No message within ${timeoutMs} ms`))
      }, timeoutMs)
      this.waiters.push(waiter)
    })
  }

  /** Asserts that nothing arrives for a while. */
  async expectNone(waitMs = 600): Promise<void> {
    await sleep(waitMs)
    if (this.items.length > 0) {
      throw new Error(`Unexpected message: ${JSON.stringify(this.items[0])}`)
    }
  }
}

/** A single STOMP connection, as opened by a display or the admin panel. */
export class StompSession {
  private readonly stompErrors: string[] = []
  private readonly errorWaiters: Array<(message: string) => void> = []
  private readonly closeWaiters: Array<() => void> = []
  private isClosed = false

  private constructor(private readonly client: Client) {}

  /**
   * @param accessToken admin JWT; leave out to connect like an unpaired display
   */
  static connect(accessToken?: string): Promise<StompSession> {
    const url = accessToken
      ? `${config.wsUrl}?token=${encodeURIComponent(`Bearer ${accessToken}`)}`
      : config.wsUrl

    return new Promise((resolve, reject) => {
      const client = new Client({
        brokerURL: url,
        reconnectDelay: 0, // a dropped pairing connection must not silently come back
        heartbeatIncoming: 0,
        heartbeatOutgoing: 0,
      })
      const session = new StompSession(client)

      const timer = setTimeout(() => {
        void client.deactivate({ force: true })
        reject(new Error(`STOMP connect timed out after ${DEFAULT_TIMEOUT_MS} ms`))
      }, DEFAULT_TIMEOUT_MS)

      client.onConnect = () => {
        clearTimeout(timer)
        resolve(session)
      }
      client.onStompError = (frame) => session.handleError(frame)
      client.onWebSocketClose = () => {
        clearTimeout(timer)
        session.isClosed = true
        session.closeWaiters.splice(0).forEach((waiter) => waiter())
        reject(new Error('WebSocket closed before STOMP connected'))
      }
      client.activate()
    })
  }

  private handleError(frame: IFrame) {
    const message = `${frame.headers['message'] ?? ''} ${frame.body ?? ''}`.trim()
    const waiter = this.errorWaiters.shift()
    if (waiter) {
      waiter(message)
    } else {
      this.stompErrors.push(message)
    }
  }

  get closed() {
    return this.isClosed
  }

  /** Resolves once the subscription is accepted. Rejects if the server answers with an ERROR frame. */
  async subscribe<T>(destination: string): Promise<Inbox<T>> {
    const inbox = new Inbox<T>()
    this.client.subscribe(destination, (message) => inbox.push(JSON.parse(message.body) as T))

    const error = await this.nextError(SUBSCRIPTION_SETTLE_MS).catch(() => undefined)
    if (error !== undefined) {
      throw new Error(error)
    }
    return inbox
  }

  /** Tries to subscribe and returns the server's ERROR text; fails if the subscription was accepted. */
  async expectSubscribeRejected(destination: string): Promise<string> {
    try {
      await this.subscribe(destination)
    } catch (error) {
      return (error as Error).message
    }
    throw new Error(`Subscription to ${destination} was accepted but should have been rejected`)
  }

  send(destination: string, body = '') {
    this.client.publish({ destination, body })
  }

  nextError(timeoutMs = DEFAULT_TIMEOUT_MS): Promise<string> {
    const queued = this.stompErrors.shift()
    if (queued !== undefined) {
      return Promise.resolve(queued)
    }
    return new Promise((resolve, reject) => {
      const waiter = (message: string) => {
        clearTimeout(timer)
        resolve(message)
      }
      const timer = setTimeout(() => {
        this.errorWaiters.splice(this.errorWaiters.indexOf(waiter), 1)
        reject(new Error(`No STOMP ERROR within ${timeoutMs} ms`))
      }, timeoutMs)
      this.errorWaiters.push(waiter)
    })
  }

  /** Resolves when the server (or we) closed the connection. */
  waitForClose(timeoutMs = DEFAULT_TIMEOUT_MS): Promise<void> {
    if (this.isClosed) {
      return Promise.resolve()
    }
    return new Promise((resolve, reject) => {
      const waiter = () => {
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(() => {
        this.closeWaiters.splice(this.closeWaiters.indexOf(waiter), 1)
        reject(new Error(`Connection still open after ${timeoutMs} ms`))
      }, timeoutMs)
      this.closeWaiters.push(waiter)
    })
  }

  /** Drops the connection without a STOMP DISCONNECT, like a display losing power or network. */
  async drop() {
    await this.close()
  }

  async close() {
    if (!this.isClosed) {
      this.isClosed = true
      await this.client.deactivate({ force: true })
    }
  }
}
