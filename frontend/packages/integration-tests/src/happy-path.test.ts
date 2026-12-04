import { afterEach, describe, expect, it } from 'vitest'
import { confirmPairing, initPairing } from './api.ts'
import { config } from './config.ts'
import { Harness, PAIRING_ACK, decodeJwt } from './harness.ts'
import type { PairingMessage } from './types.ts'

const harness = new Harness()
afterEach(() => harness.closeAll())

describe('pairing: happy path', () => {
  it('init returns a 6 character code that is valid for a positive time', async () => {
    const init = await initPairing()

    expect(init.code).toMatch(/^[A-Z0-9]{6}$/)
    expect(init.expiresInSeconds).toBeGreaterThan(0)
  })

  it('delivers the device token to the display and reports PAIRED to the admin', async () => {
    const admin = await harness.admin()
    const display = await harness.display()

    const confirm = await confirmPairing(display.init.code, admin.accessToken)
    expect(confirm.status).toBe(202)
    const deviceUid = confirm.body.deviceUid
    expect(deviceUid).toBeTruthy()

    const message = await display.messages.next()
    expect(message.type).toBe('DEVICE_TOKEN')
    const deviceToken = (message as Extract<PairingMessage, { type: 'DEVICE_TOKEN' }>).deviceToken
    expect(decodeJwt(deviceToken)).toMatchObject({ type: 'device', sub: deviceUid, uid: deviceUid })

    // the admin must not hear PAIRED before the display saved the token
    await admin.results.expectNone()

    display.session.send(PAIRING_ACK(display.init.code))

    expect(await admin.results.next()).toEqual({ uid: deviceUid, status: 'PAIRED' })
    await display.session.waitForClose()
  })

  it('accepts the code in lower case on confirm', async () => {
    const admin = await harness.admin()
    const display = await harness.display()

    const confirm = await confirmPairing(display.init.code.toLowerCase(), admin.accessToken)

    expect(confirm.status).toBe(202)
    expect((await display.messages.next()).type).toBe('DEVICE_TOKEN')
  })

  it('notifies only the admin that confirmed', async () => {
    const admin = await harness.admin(config.admin)
    const otherAdmin = await harness.admin(config.otherAdmin)
    const display = await harness.display()

    const confirm = await confirmPairing(display.init.code, admin.accessToken)
    await display.messages.next()
    display.session.send(PAIRING_ACK(display.init.code))

    expect(await admin.results.next()).toEqual({ uid: confirm.body.deviceUid, status: 'PAIRED' })
    await otherAdmin.results.expectNone()
  })

  it('ignores an ACK that arrives before the token was sent', async () => {
    const admin = await harness.admin()
    const display = await harness.display()

    display.session.send(PAIRING_ACK(display.init.code))
    await admin.results.expectNone()

    const confirm = await confirmPairing(display.init.code, admin.accessToken)
    expect(confirm.status).toBe(202)
    expect((await display.messages.next()).type).toBe('DEVICE_TOKEN')
    display.session.send(PAIRING_ACK(display.init.code))
    expect(await admin.results.next()).toMatchObject({ status: 'PAIRED' })
  })
})
