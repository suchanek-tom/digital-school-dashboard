/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Základní URL backendu (v docker-compose.dev.yml: http://localhost:8081). */
  readonly VITE_API_URL?: string
  /** URL STOMP/SockJS endpointu (v docker-compose.dev.yml: ws://localhost:8081/ws). */
  readonly VITE_WS_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
