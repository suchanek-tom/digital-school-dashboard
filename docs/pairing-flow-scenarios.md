# Device pairing: scenario sequence diagrams

One simplified diagram per scenario. For the component-level view see [pairing-flow-detailed.md](./pairing-flow-detailed.md). Endpoints and payloads are described in [api-doc.md](./api-doc.md#device-pairing-websocket).

## 1. Success path

```mermaid
sequenceDiagram
    participant D as TV Display
    participant B as Backend
    participant A as Admin Panel

    D->>B: POST /api/v1/devices/pair/init
    B->>B: save DevicePairingRequest (PENDING, code, expiresAt)
    B-->>D: 200 { code: X7K9P2, expiresInSeconds }

    D->>B: SockJS connect /ws (no token, anonymous)
    D->>B: STOMP SUBSCRIBE /topic/pairing/X7K9P2
    B->>B: registry.bind(code, session) and check PENDING + not expired
    B-->>D: subscription accepted
    D->>D: show code on screen

    A->>B: WS connect /ws?token=Bearer JWT
    A->>B: SUBSCRIBE /user/queue/pairing
    A->>B: POST /api/v1/devices/pair/confirm { code: X7K9P2 }
    B->>B: TX: atomic PENDING (not expired) → DELIVERING
    B->>B: TX: create PairedDevice + device JWT, set deviceUid + confirmedByUid
    B->>B: TX commits
    B->>B: start ACK timer (10 s)
    B->>D: /topic/pairing/X7K9P2 { type: DEVICE_TOKEN, deviceToken }
    B-->>A: 202 Accepted { uid }

    D->>D: persist deviceToken (e.g. IndexedDB)
    D->>B: SEND /app/pairing/X7K9P2/ack (empty frame)
    B->>B: ACK came from the bound session and timer exists
    B->>B: atomic DELIVERING → PAIRED, cancel ACK timer
    B->>B: unbind code, close display WebSocket
    B->>A: /user/queue/pairing { uid, status: PAIRED }

    Note over D,B: Not implemented yet: the display connecting to a screen endpoint with deviceToken
```

## 2. Code expires before the admin confirms

```mermaid
sequenceDiagram
    participant D as TV Display
    participant B as Backend
    participant A as Admin Panel
    participant W as Sweep (every 5 s)

    D->>B: POST /api/v1/devices/pair/init
    B-->>D: 200 { code: X7K9P2, expiresInSeconds }
    D->>B: SUBSCRIBE /topic/pairing/X7K9P2
    D->>D: show code

    Note over A: Admin never confirms in time

    W->>B: sweep(): PENDING requests with expiresAt <= now
    B->>B: atomic PENDING → EXPIRED
    B->>D: /topic/pairing/X7K9P2 { type: ABORT, reason: EXPIRED }
    B->>B: unbind code, close socket after 1 s grace
    D->>D: stop showing code, call /init again

    A->>B: POST /devices/pair/confirm { code: X7K9P2 } (late)
    B-->>A: 400 Bad Request (invalid, expired or already used)

    Note over A: Admin is not notified on expiry (no confirmation existed)
    Note over B: Finished requests are deleted 1 day after expiresAt
```

## 3. Display loses the WebSocket while still PENDING

```mermaid
sequenceDiagram
    participant D as TV Display
    participant B as Backend
    participant A as Admin Panel

    D->>B: POST /api/v1/devices/pair/init
    B-->>D: 200 { code: X7K9P2 }
    D->>B: SUBSCRIBE /topic/pairing/X7K9P2
    D->>D: show code

    D--xB: connection drops (network, reload, power loss)
    B->>B: SessionDisconnectEvent → registry.unbindSession → code
    B->>B: fail(DISPLAY_DISCONNECTED): atomic PENDING → FAILED
    Note over B: No device exists yet and no admin is linked, so nothing to delete or notify

    A->>B: POST /devices/pair/confirm { code: X7K9P2 }
    B-->>A: 400 Bad Request (not PENDING anymore)

    D->>B: reconnect, SUBSCRIBE /topic/pairing/X7K9P2
    B-->>D: STOMP ERROR "Invalid or expired pairing code"
    D->>B: POST /devices/pair/init (start over)
```

## 4. Race: display disconnects right after the admin confirms

```mermaid
sequenceDiagram
    participant D as TV Display
    participant B as Backend
    participant A as Admin Panel

    D->>B: connected, subscribed (PENDING)
    A->>B: POST /devices/pair/confirm { code: X7K9P2 }
    B->>B: TX: PENDING → DELIVERING, create device + token, commit
    D--xB: connection drops

    alt disconnect handled before deliverToken
        B->>B: onSessionDisconnect → fail(DISPLAY_DISCONNECTED)
        B->>B: atomic DELIVERING → FAILED, delete PairedDevice
        B->>A: /user/queue/pairing { uid, status: FAILED, reason: DISPLAY_DISCONNECTED }
        B->>B: deliverToken sees status != DELIVERING, does nothing
    else disconnect after the token was pushed
        B->>B: DEVICE_TOKEN went to a topic with no subscriber (the send does not fail)
        B->>B: onSessionDisconnect (or ACK timeout at 10 s) → fail(...)
        B->>B: atomic DELIVERING → FAILED, delete PairedDevice (token revoked)
        B->>A: /user/queue/pairing { uid, status: FAILED, reason }
    end
    B-->>A: 202 Accepted { uid } (already sent, the final result arrives over WS)

    Note over D: Display must restart from /init when it comes back
```

Detection relies on the disconnect event, so the server uses 10 s STOMP heartbeats to notice a vanished display. Device tokens never expire; revoking one means deleting the `PairedDevice`. Checking the device on connect belongs to the screen endpoint, which doesn't exist yet.

## 5. Display gets the token but never ACKs

```mermaid
sequenceDiagram
    participant D as TV Display
    participant B as Backend
    participant A as Admin Panel

    A->>B: POST /devices/pair/confirm { code: X7K9P2 }
    B->>B: PENDING → DELIVERING (committed)
    B->>B: start ACK timer (app.pairing-ack-timeout-seconds, default 10)
    B->>D: { type: DEVICE_TOKEN, deviceToken }
    B-->>A: 202 Accepted { uid }

    Note over D: Save fails, app error, or the ACK is lost

    B->>B: timer fires, onAckTimeout → fail(ACK_TIMEOUT)
    B->>B: atomic DELIVERING → FAILED, delete PairedDevice (token revoked)
    B->>D: { type: ABORT, reason: ACK_TIMEOUT } (best effort)
    B->>B: close display socket after 1 s grace
    B->>A: /user/queue/pairing { uid, status: FAILED, reason: ACK_TIMEOUT }

    opt ACK arrives after the timeout
        D->>B: SEND /app/pairing/X7K9P2/ack
        B->>B: no ACK timer and status is not DELIVERING → ignored
    end

    D->>D: on ABORT, delete stored token, back to init state
```

## 6. Confirm processed at or after expiry

```mermaid
sequenceDiagram
    participant D as TV Display
    participant B as Backend
    participant A as Admin Panel
    participant W as Sweep (every 5 s)

    D->>B: subscribed, waiting (PENDING, expiresAt = T)
    A->>B: POST /devices/pair/confirm { code: X7K9P2 } (sent just before T)
    Note over B: Processed at or after T (network or queue delay)

    B->>B: atomic update requires status = PENDING AND expiresAt > now → 0 rows
    B-->>A: 400 Bad Request (server time is authoritative)

    W->>B: next sweep (up to about 5 s later)
    B->>B: PENDING → EXPIRED
    B->>D: { type: ABORT, reason: EXPIRED }
    D->>D: stop showing code, call /init again
```

## 7. Server restart during delivery

```mermaid
sequenceDiagram
    participant D as TV Display
    participant B as Backend
    participant A as Admin Panel

    Note over B: Request is DELIVERING, then the backend restarts and every WebSocket drops
    B->>B: ContextRefreshedEvent → failOrphanedDeliveries()
    B->>B: for each DELIVERING request: fail(SERVER_RESTART)
    B->>B: atomic DELIVERING → FAILED, delete PairedDevice
    Note over D,A: Both sockets are gone, so neither is pushed to. The admin sees no WS result and must retry
    D->>B: POST /init (display starts over)
```
