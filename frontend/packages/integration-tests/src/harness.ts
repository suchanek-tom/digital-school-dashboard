import { initPairing, login } from './api.ts'
import { config } from './config.ts'
import { StompSession, sleep } from './stomp.ts'
import type { PairingMessage, PairingResultMessage } from './types.ts'

export const PAIRING_TOPIC = (code: string) => `/topic/pairing/${code}`
export const PAIRING_ACK = (code: string) => `/app/pairing/${code}/ack`
export const ADMIN_QUEUE = '/user/queue/pairing'

/** Opens STOMP sessions and makes sure every one of them is closed after the test. */
export class Harness {
  private readonly sessions: StompSession[] = []

  async connect(accessToken?: string): Promise<StompSession> {
    const session = await StompSession.connect(accessToken)
    this.sessions.push(session)
    return session
  }

  async closeAll() {
    await Promise.all(this.sessions.splice(0).map((session) => session.close()))
    // Dropping a display mid-pairing makes the server notify that admin user. Let that
    // happen now so it can't show up in the next test.
    await sleep(500)
  }

  /** An admin panel that is logged in and listening for pairing results. */
  async admin(credentials = config.admin) {
    const accessToken = await login(credentials)
    const session = await this.connect(accessToken)
    const results = await session.subscribe<PairingResultMessage>(ADMIN_QUEUE)
    return { accessToken, session, results }
  }

  /** A display that called init and waits on its code. */
  async display() {
    const init = await initPairing()
    const session = await this.connect()
    const messages = await session.subscribe<PairingMessage>(PAIRING_TOPIC(init.code))
    return { init, session, messages }
  }
}

export function decodeJwt(token: string): Record<string, unknown> {
  const payload = token.split('.')[1]
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
}
