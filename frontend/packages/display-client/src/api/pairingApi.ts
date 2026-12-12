import { API_BASE_URL, REQUEST_TIMEOUT_MS } from '../config'

export type PairInitResponse = {
  code: string
  expiresInSeconds: number
}

export type PairingApiErrorKind = 'network' | 'server'

export class PairingApiError extends Error {
  readonly kind: PairingApiErrorKind
  readonly status?: number

  constructor(kind: PairingApiErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'PairingApiError'
    this.kind = kind
    this.status = status
  }
}

const CODE_PATTERN = /^[A-Z0-9]{6}$/

function parseInitResponse(body: unknown): PairInitResponse {
  if (typeof body === 'object' && body !== null) {
    const { code, expiresInSeconds, expiresInMinutes } = body as Record<string, unknown>
    const seconds =
      typeof expiresInSeconds === 'number'
        ? expiresInSeconds
        : typeof expiresInMinutes === 'number'
          ? expiresInMinutes * 60
          : NaN
    if (typeof code === 'string' && CODE_PATTERN.test(code) && Number.isFinite(seconds) && seconds > 0) {
      return { code, expiresInSeconds: seconds }
    }
  }
  throw new PairingApiError('server', 'Neplatná odpověď serveru při získání párovacího kódu.')
}


export async function initPairing(signal?: AbortSignal): Promise<PairInitResponse> {
  const controller = new AbortController()
  let timedOut = false

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT_MS)
  const forwardAbort = () => controller.abort()
  signal?.addEventListener('abort', forwardAbort)

  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/devices/pair/init`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new PairingApiError(
        'server',
        `Server odpověděl chybou ${response.status}.`,
        response.status,
      )
    }

    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new PairingApiError('server', 'Odpověď serveru nelze přečíst.')
    }
    return parseInitResponse(body)
  } catch (error) {
    if (error instanceof PairingApiError) throw error
    if (signal?.aborted) throw error 
    if (timedOut) {
      throw new PairingApiError('network', 'Server neodpověděl v časovém limitu.')
    }
    throw new PairingApiError('network', 'Server se nepodařilo zastihnout.')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }
}
