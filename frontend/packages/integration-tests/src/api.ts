import { config, type Credentials } from './config.ts'
import type { PairConfirmResponse, PairInitResponse } from './types.ts'

export interface HttpResult<T> {
  status: number
  body: T
}

async function post<T>(path: string, body?: unknown, accessToken?: string): Promise<HttpResult<T>> {
  const response = await fetch(`${config.apiUrl}${path}`, {
    method: 'POST',
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let parsed: unknown = text || undefined
  try {
    parsed = text ? JSON.parse(text) : undefined
  } catch {
    // error responses may be plain text
  }
  return { status: response.status, body: parsed as T }
}

// The backend issues the refresh token with a one second resolution and it must be unique, so
// two logins of the same user within one second fail with a 500. Log in once per user and
// retry in that case.
const accessTokens = new Map<string, Promise<string>>()

export function login(credentials: Credentials = config.admin): Promise<string> {
  let accessToken = accessTokens.get(credentials.email)
  if (!accessToken) {
    accessToken = requestAccessToken(credentials)
    accessTokens.set(credentials.email, accessToken)
  }
  return accessToken
}

async function requestAccessToken(credentials: Credentials): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await post<{ access_token: string }>('/api/v1/auth/authenticate', credentials)
    if (result.status === 200) {
      return result.body.access_token
    }
    if (result.status !== 500) {
      throw new Error(`Login failed with ${result.status}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 1100))
  }
  throw new Error('Login failed with 500; is the backend running with the dev profile?')
}

/** What the display does first. No authentication. */
export async function initPairing(): Promise<PairInitResponse> {
  const result = await post<PairInitResponse>('/api/v1/devices/pair/init')
  if (result.status !== 200) {
    throw new Error(`init failed with ${result.status}`)
  }
  return result.body
}

/** What the admin panel does to confirm the code shown on a display. */
export function confirmPairing(code: string, accessToken?: string) {
  return post<PairConfirmResponse>('/api/v1/devices/pair/confirm', { code }, accessToken)
}
