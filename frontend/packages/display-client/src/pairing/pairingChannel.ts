import { Client, type IMessage } from '@stomp/stompjs'
import { resolveWsUrl } from '../config'

/** Server posílá ABORT s důvodem `EXPIRED` nebo `ACK_TIMEOUT` (viz docs/api-doc.md). */
export type AbortReason = 'EXPIRED' | 'ACK_TIMEOUT'

export type PairingChannelEvents = {
  /** Admin potvrdil kód, server doručil token zařízení. */
  onToken: (deviceToken: string) => void
  /** Server ukončil čekání na kód; je nutné začít znovu přes `init`. */
  onAbort: (reason: AbortReason) => void
  /** Spojení se ztratilo / server odmítl odběr dřív než přišel token či ABORT. */
  onLost: () => void
}

export type PairingChannel = {
  /** Potvrdí příjem tokenu (až po jeho uložení) a spojení zavře. */
  ack: () => void
  /** Zavře spojení bez dalších událostí. */
  close: () => void
}

export type OpenPairingChannel = (code: string, events: PairingChannelEvents) => PairingChannel

// Server posílá a čeká na heartbeaty po 10 s; díky nim display pozná ztracené spojení.
const HEARTBEAT_MS = 10_000

type RawPairingMessage = {
  type?: string
  deviceToken?: string
  reason?: string
}

/**
 * STOMP kanál pro dokončení párování: odebírá `/topic/pairing/{code}`
 * (anonymně, display ještě nemá token).
 */
export const openStompPairingChannel: OpenPairingChannel = (code, events) => {
  let closed = false

  const client = new Client({
    brokerURL: resolveWsUrl(),
    // Ztracené spojení zneplatní párovací požadavek, automatický reconnect by nic nezachránil.
    reconnectDelay: 0,
    heartbeatIncoming: HEARTBEAT_MS,
    heartbeatOutgoing: HEARTBEAT_MS,
  })

  const lost = () => {
    if (closed) return
    closed = true
    void client.deactivate({ force: true })
    events.onLost()
  }

  const handleMessage = (message: IMessage) => {
    if (closed) return
    let payload: RawPairingMessage
    try {
      payload = JSON.parse(message.body) as RawPairingMessage
    } catch {
      return
    }

    if (payload.type === 'DEVICE_TOKEN' && payload.deviceToken) {
      events.onToken(payload.deviceToken)
    } else if (payload.type === 'ABORT') {
      events.onAbort(payload.reason === 'ACK_TIMEOUT' ? 'ACK_TIMEOUT' : 'EXPIRED')
    }
  }

  client.onConnect = () => {
    client.subscribe(`/topic/pairing/${code}`, handleMessage)
  }
  client.onStompError = lost
  client.onWebSocketError = lost
  client.onWebSocketClose = lost

  client.activate()

  return {
    ack: () => {
      if (closed) return
      closed = true // server po ACK spojení sám zavře, další události už nechceme
      client.publish({ destination: `/app/pairing/${code}/ack`, body: '' })
      void client.deactivate()
    },
    close: () => {
      if (closed) return
      closed = true
      void client.deactivate({ force: true })
    },
  }
}
