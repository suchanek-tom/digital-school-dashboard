import { afterEach, describe, expect, it, vi } from 'vitest'
import { initPairing, PairingApiError } from '../api/pairingApi'

function mockFetch(impl: () => Promise<Response>) {
  const fetchMock = vi.fn(impl)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('initPairing', () => {
  it('volá POST /api/v1/devices/pair/init a vrátí kód s platností', async () => {
    const fetchMock = mockFetch(async () =>
      Response.json({ code: 'X7K9P2', expiresInSeconds: 300 }),
    )

    await expect(initPairing()).resolves.toEqual({ code: 'X7K9P2', expiresInSeconds: 300 })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toMatch(/\/api\/v1\/devices\/pair\/init$/)
    expect(init.method).toBe('POST')
  })

  it('přijme i zastaralé pole expiresInMinutes z docs/api-doc.md', async () => {
    mockFetch(async () => Response.json({ code: 'X7K9P2', expiresInMinutes: 5 }))

    await expect(initPairing()).resolves.toEqual({ code: 'X7K9P2', expiresInSeconds: 300 })
  })

  it('chybu HTTP vyhodnotí jako server', async () => {
    mockFetch(async () => new Response('boom', { status: 503 }))

    await expect(initPairing()).rejects.toMatchObject({ kind: 'server', status: 503 })
  })

  it('neplatnou odpověď serveru vyhodnotí jako server', async () => {
    mockFetch(async () => Response.json({ code: 'abc', expiresInSeconds: 300 }))
    await expect(initPairing()).rejects.toMatchObject({ kind: 'server' })

    mockFetch(async () => new Response('není json', { status: 200 }))
    await expect(initPairing()).rejects.toMatchObject({ kind: 'server' })
  })

  it('výpadek sítě vyhodnotí jako network', async () => {
    mockFetch(async () => {
      throw new TypeError('Failed to fetch')
    })

    const error = await initPairing().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(PairingApiError)
    expect(error).toMatchObject({ kind: 'network' })
  })

  it('server, který neodpovídá, skončí jako network po vypršení časového limitu', async () => {
    vi.useFakeTimers()
    mockFetch(
      () =>
        new Promise<Response>(() => {
          /* nikdy nedoběhne */
        }),
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')))
          }),
      ),
    )

    const result = initPairing().catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(10_001)

    await expect(result).resolves.toMatchObject({ kind: 'network' })
  })

  it('zrušení volajícím nevyhodí PairingApiError', async () => {
    const abort = new AbortController()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')))
          }),
      ),
    )

    const result = initPairing(abort.signal).catch((e: unknown) => e)
    abort.abort()

    expect(await result).not.toBeInstanceOf(PairingApiError)
  })
})
