const DEFAULT_API_URL = 'http://localhost:8081'
const DEFAULT_WS_URL = 'ws://localhost:8081/ws'

function trimTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, '')
}

export const API_BASE_URL = trimTrailingSlashes(
  import.meta.env.VITE_API_URL ?? DEFAULT_API_URL,
)

/**
 * Backend vystavuje STOMP přes SockJS na `/ws`. Prohlížeč se připojuje přes
 * nativní WebSocket variantu téhož endpointu (`/ws/websocket`), proto
 * `/websocket` doplníme, pokud ho VITE_WS_URL neobsahuje.
 */
export function resolveWsUrl(raw: string | undefined = import.meta.env.VITE_WS_URL): string {
  const base = trimTrailingSlashes(raw ?? DEFAULT_WS_URL)
  return base.endsWith('/websocket') ? base : `${base}/websocket`
}

/** Jak dlouho čekáme na odpověď `POST /pair/init`, než to bereme jako výpadek sítě. */
export const REQUEST_TIMEOUT_MS = 10_000
