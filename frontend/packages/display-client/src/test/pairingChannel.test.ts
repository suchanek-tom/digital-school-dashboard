// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocketServer, type WebSocket } from 'ws'
import { openStompPairingChannel, type PairingChannelEvents } from '../pairing/pairingChannel'

/** Minimální STOMP server: stačí na ověření rámců, které display posílá a přijímá. */
type Frame = { command: string; headers: Record<string, string>; body: string }

function parseFrames(raw: string): Frame[] {
  return raw
    .split('\0')
    .map((chunk) => chunk.replace(/^\n+/, ''))
    .filter((chunk) => chunk.length > 0)
    .map((chunk) => {
      const [head, ...rest] = chunk.split('\n\n')
      const [command, ...headerLines] = head.split('\n')
      const headers = Object.fromEntries(
        headerLines.map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)]),
      )
      return { command, headers, body: rest.join('\n\n') }
    })
}

function frame(command: string, headers: Record<string, string>, body = '') {
  const lines = Object.entries(headers).map(([k, v]) => `${k}:${v}`)
  return `${command}\n${lines.join('\n')}\n\n${body}\0`
}

let server: WebSocketServer
let socket: WebSocket | undefined
let received: Frame[]
let onFrame: (frame: Frame) => void

beforeEach(async () => {
  received = []
  onFrame = () => {}
  server = new WebSocketServer({ port: 0 })
  server.on('connection', (ws) => {
    socket = ws
    ws.on('message', (data) => {
      for (const f of parseFrames(data.toString())) {
        received.push(f)
        if (f.command === 'CONNECT' || f.command === 'STOMP') {
          ws.send(frame('CONNECTED', { version: '1.2', 'heart-beat': '0,0' }))
        }
        onFrame(f)
      }
    })
  })
  await new Promise<void>((resolve) => server.once('listening', resolve))
  const { port } = server.address() as { port: number }
  vi.stubEnv('VITE_WS_URL', `ws://127.0.0.1:${port}/ws`)
})

afterEach(async () => {
  vi.unstubAllEnvs()
  socket = undefined
  server.clients.forEach((client) => client.terminate())
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

function events() {
  return {
    onToken: vi.fn<PairingChannelEvents['onToken']>(),
    onAbort: vi.fn<PairingChannelEvents['onAbort']>(),
    onLost: vi.fn<PairingChannelEvents['onLost']>(),
  }
}

function waitForFrame(command: string): Promise<Frame> {
  return new Promise((resolve) => {
    const existing = received.find((f) => f.command === command)
    if (existing) return resolve(existing)
    onFrame = (f) => {
      if (f.command === command) resolve(f)
    }
  })
}

function sendMessage(subscription: string, payload: object) {
  socket!.send(
    frame(
      'MESSAGE',
      { subscription, 'message-id': '1', destination: '/topic/pairing/X7K9P2' },
      JSON.stringify(payload),
    ),
  )
}

describe('openStompPairingChannel', () => {
  it('odebírá /topic/pairing/{code}, po tokenu pošle ACK na /app/pairing/{code}/ack', async () => {
    const e = events()
    const channel = openStompPairingChannel('X7K9P2', e)

    const subscribe = await waitForFrame('SUBSCRIBE')
    expect(subscribe.headers.destination).toBe('/topic/pairing/X7K9P2')

    sendMessage(subscribe.headers.id, { type: 'DEVICE_TOKEN', deviceToken: 'jwt-token' })
    await vi.waitFor(() => expect(e.onToken).toHaveBeenCalledWith('jwt-token'))

    channel.ack()
    const send = await waitForFrame('SEND')
    expect(send.headers.destination).toBe('/app/pairing/X7K9P2/ack')

    // po ACK server spojení zavře – to už není „ztráta spojení“
    socket!.close()
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(e.onLost).not.toHaveBeenCalled()
  })

  it.each([
    ['EXPIRED', 'EXPIRED'],
    ['ACK_TIMEOUT', 'ACK_TIMEOUT'],
  ] as const)('zpráva ABORT (%s) se předá jako onAbort', async (reason, expected) => {
    const e = events()
    openStompPairingChannel('X7K9P2', e)
    const subscribe = await waitForFrame('SUBSCRIBE')

    sendMessage(subscribe.headers.id, { type: 'ABORT', reason })

    await vi.waitFor(() => expect(e.onAbort).toHaveBeenCalledWith(expected))
    expect(e.onToken).not.toHaveBeenCalled()
  })

  it('zavřené spojení před tokenem se ohlásí jako onLost (právě jednou)', async () => {
    const e = events()
    openStompPairingChannel('X7K9P2', e)
    await waitForFrame('SUBSCRIBE')

    socket!.close()

    await vi.waitFor(() => expect(e.onLost).toHaveBeenCalledTimes(1))
  })

  it('ERROR rámec serveru (např. neplatný kód) se ohlásí jako onLost', async () => {
    const e = events()
    openStompPairingChannel('X7K9P2', e)
    await waitForFrame('SUBSCRIBE')

    socket!.send(frame('ERROR', { message: 'Invalid or expired pairing code' }))

    await vi.waitFor(() => expect(e.onLost).toHaveBeenCalled())
  })

  it('nedostupný server se ohlásí jako onLost', async () => {
    vi.stubEnv('VITE_WS_URL', 'ws://127.0.0.1:1/ws')
    const e = events()

    openStompPairingChannel('X7K9P2', e)

    await vi.waitFor(() => expect(e.onLost).toHaveBeenCalled(), { timeout: 5_000 })
  })

  it('close() bez dalších událostí', async () => {
    const e = events()
    const channel = openStompPairingChannel('X7K9P2', e)
    await waitForFrame('SUBSCRIBE')

    channel.close()
    await new Promise((resolve) => setTimeout(resolve, 100))

    expect(e.onLost).not.toHaveBeenCalled()
  })
})
