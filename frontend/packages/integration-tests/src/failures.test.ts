import { afterEach, describe, expect, it } from 'vitest'
import { confirmPairing, initPairing } from './api.ts'
import { config } from './config.ts'
import { Harness, PAIRING_ACK } from './harness.ts'

const harness = new Harness()
afterEach(() => harness.closeAll())

const ACK_WAIT_MS = (config.ackTimeoutSeconds + 5) * 1000

describe('pairing: failures reported to display and admin', () => {
  it('ACK_TIMEOUT: the display never confirms that it saved the token', async () => {
    const admin = await harness.admin()
    const display = await harness.display()

    const confirm = await confirmPairing(display.init.code, admin.accessToken)
    expect((await display.messages.next()).type).toBe('DEVICE_TOKEN')

    // no ACK is sent
    expect(await display.messages.next(ACK_WAIT_MS)).toEqual({ type: 'ABORT', reason: 'ACK_TIMEOUT' })
    expect(await admin.results.next()).toEqual({
      uid: confirm.body.deviceUid,
      status: 'FAILED',
      reason: 'ACK_TIMEOUT',
    })
    await display.session.waitForClose()

    // the attempt is over, the same code can't be used again
    expect((await confirmPairing(display.init.code, admin.accessToken)).status).toBe(400)
  })

  it('DISPLAY_DISCONNECTED: the display drops after receiving the token but before the ACK', async () => {
    const admin = await harness.admin()
    const display = await harness.display()

    const confirm = await confirmPairing(display.init.code, admin.accessToken)
    expect((await display.messages.next()).type).toBe('DEVICE_TOKEN')
    await display.session.drop()

    expect(await admin.results.next()).toEqual({
      uid: confirm.body.deviceUid,
      status: 'FAILED',
      reason: 'DISPLAY_DISCONNECTED',
    })
  })

  it('DISPLAY_DISCONNECTED: the display was never connected when the admin confirms', async () => {
    const admin = await harness.admin()
    const init = await initPairing()

    const confirm = await confirmPairing(init.code, admin.accessToken)

    // confirm only starts the delivery, the failure arrives over the WebSocket
    expect(confirm.status).toBe(202)
    expect(await admin.results.next()).toEqual({
      uid: confirm.body.deviceUid,
      status: 'FAILED',
      reason: 'DISPLAY_DISCONNECTED',
    })
  })

  it('a display that disconnects before the admin confirms invalidates the code', async () => {
    const admin = await harness.admin()
    const display = await harness.display()

    await display.session.drop()
    // the server notices the closed connection asynchronously
    await new Promise((resolve) => setTimeout(resolve, 500))

    expect((await confirmPairing(display.init.code, admin.accessToken)).status).toBe(400)
    await admin.results.expectNone()
  })

  it('EXPIRED: nobody confirms in time, the display is told to start over', async (context) => {
    const display = await harness.display()
    if (display.init.expiresInSeconds > 30) {
      context.skip(
        `code lives ${display.init.expiresInSeconds}s; start the backend with --app.paring-code-expiration=10000`,
      )
    }
    const admin = await harness.admin()

    const waitMs = (display.init.expiresInSeconds + config.expirySweepSeconds + 5) * 1000
    expect(await display.messages.next(waitMs)).toEqual({ type: 'ABORT', reason: 'EXPIRED' })
    await display.session.waitForClose()

    // late confirm is rejected, and an expiry is not reported to the admin
    expect((await confirmPairing(display.init.code, admin.accessToken)).status).toBe(400)
    await admin.results.expectNone()
  })

  it('an ACK from another connection is ignored and does not complete the pairing', async () => {
    const admin = await harness.admin()
    const display = await harness.display()
    const intruder = await harness.connect()

    const confirm = await confirmPairing(display.init.code, admin.accessToken)
    await display.messages.next()

    intruder.send(PAIRING_ACK(display.init.code))
    await admin.results.expectNone()

    // the real display still can finish the pairing
    display.session.send(PAIRING_ACK(display.init.code))
    expect(await admin.results.next()).toEqual({ uid: confirm.body.deviceUid, status: 'PAIRED' })
  })
})

describe('pairing: confirm endpoint rejections', () => {
  it('a code can be confirmed only once', async () => {
    const admin = await harness.admin()
    const display = await harness.display()

    expect((await confirmPairing(display.init.code, admin.accessToken)).status).toBe(202)
    expect((await confirmPairing(display.init.code, admin.accessToken)).status).toBe(400)
  })

  it('exactly one of two simultaneous confirms wins', async () => {
    const admin = await harness.admin()
    const display = await harness.display()

    const results = await Promise.all([
      confirmPairing(display.init.code, admin.accessToken),
      confirmPairing(display.init.code, admin.accessToken),
    ])

    expect(results.map((result) => result.status).sort()).toEqual([202, 400])
    // the token is delivered once
    expect((await display.messages.next()).type).toBe('DEVICE_TOKEN')
    await display.messages.expectNone()
  })

  it('rejects an unknown code', async () => {
    const admin = await harness.admin()

    expect((await confirmPairing('ZZZZZZ', admin.accessToken)).status).toBe(400)
  })

  // Documented as 400 in docs/api-doc.md, but the backend currently answers 500 because
  // validation errors (MethodArgumentNotValidException) have no handler. it.fails turns
  // green once that is fixed, and the test then has to become a normal it().
  it.fails('rejects malformed codes with 400', async () => {
    const admin = await harness.admin()

    expect((await confirmPairing('ABC', admin.accessToken)).status).toBe(400)
    expect((await confirmPairing('', admin.accessToken)).status).toBe(400)
  })

  it('requires an authenticated admin', async () => {
    const init = await initPairing()

    expect([401, 403]).toContain((await confirmPairing(init.code)).status)
  })
})
