import { afterEach, describe, expect, it } from 'vitest'
import { confirmPairing, initPairing } from './api.ts'
import { ADMIN_QUEUE, Harness, PAIRING_TOPIC } from './harness.ts'
import { StompSession } from './stomp.ts'

const harness = new Harness()
afterEach(() => harness.closeAll())

describe('pairing WebSocket: what an unpaired display may do', () => {
  it('only one connection can wait on a code, and the first one is not affected', async () => {
    const admin = await harness.admin()
    const display = await harness.display()
    const second = await harness.connect()

    const error = await second.expectSubscribeRejected(PAIRING_TOPIC(display.init.code))
    expect(error).toContain('already in use')

    expect((await confirmPairing(display.init.code, admin.accessToken)).status).toBe(202)
    expect((await display.messages.next()).type).toBe('DEVICE_TOKEN')
  })

  it('one connection can wait on only one code', async () => {
    const first = await initPairing()
    const second = await initPairing()
    const session = await harness.connect()
    await session.subscribe(PAIRING_TOPIC(first.code))

    const error = await session.expectSubscribeRejected(PAIRING_TOPIC(second.code))

    expect(error).toContain('already in use')
  })

  it('rejects a code the backend does not know', async () => {
    const session = await harness.connect()

    expect(await session.expectSubscribeRejected(PAIRING_TOPIC('ZZZZZZ'))).toContain('Invalid or expired')
  })

  it('rejects a code that was already confirmed', async () => {
    const admin = await harness.admin()
    const init = await initPairing()
    await confirmPairing(init.code, admin.accessToken)
    const session = await harness.connect()

    expect(await session.expectSubscribeRejected(PAIRING_TOPIC(init.code))).toContain('Invalid or expired')
  })

  it.each(['/topic/pairing/abc', '/topic/pairing/abcdef', '/topic/pairing/ABCDEFG', '/topic/pairing/'])(
    'rejects the malformed topic %s',
    async (destination) => {
      const session = await harness.connect()

      expect(await session.expectSubscribeRejected(destination)).toContain('Invalid subscription destination')
    },
  )

  it.each(['/topic/pairing/*', '/topic/pairing/**', '/topic/**', '/topic/*'])(
    'rejects the wildcard subscription %s even for an authenticated admin',
    async (destination) => {
      const admin = await harness.admin()

      expect(await admin.session.expectSubscribeRejected(destination)).toContain(
        'Invalid subscription destination',
      )
    },
  )

  it('cannot read the admin queue or other topics', async () => {
    const session = await harness.connect()

    expect(await session.expectSubscribeRejected(ADMIN_QUEUE)).toContain('Authentication required')
    const other = await harness.connect()
    expect(await other.expectSubscribeRejected('/topic/anything')).toContain('Authentication required')
  })

  it('cannot send anything except the pairing ACK', async () => {
    const session = await harness.connect()

    session.send('/app/something-else', '{}')

    expect(await session.nextError()).toContain('Authentication required')
  })
})

describe('pairing WebSocket: authentication of the admin connection', () => {
  it('refuses a connection with an invalid token', async () => {
    await expect(StompSession.connect('not-a-valid-jwt')).rejects.toThrow()
  })
})
