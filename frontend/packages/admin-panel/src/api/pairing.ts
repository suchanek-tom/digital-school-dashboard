import { Client } from '@stomp/stompjs'
import SockJS from 'sockjs-client'
import { API_BASE_URL } from './http'

export type PairingFailureReason =
  | 'DISPLAY_DISCONNECTED'
  | 'ACK_TIMEOUT'
  | 'EXPIRED'
  | 'SERVER_RESTART'
  | 'DELIVERY_ERROR'

export type PairingResult = {
  uid: string
  status: 'PAIRED' | 'FAILED'
  reason?: PairingFailureReason
}

export function createPairingClient(
  token: string,
  onResult: (result: PairingResult) => void,
  onConnected: () => void,
  onError: () => void,
): Client {
  const client = new Client({
    webSocketFactory: () =>
      new SockJS(
        `${API_BASE_URL}/ws?token=${encodeURIComponent(`Bearer ${token}`)}`,
      ),
    reconnectDelay: 0,
    connectionTimeout: 10_000,
  })

  client.onConnect = () => {
    client.subscribe('/user/queue/pairing', (message) => {
      onResult(JSON.parse(message.body) as PairingResult)
    })

    onConnected()
  }

  client.onStompError = onError
  client.onWebSocketError = onError
  client.onWebSocketClose = onError

  return client
}