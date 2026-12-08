# Device pairing: detailed sequence diagrams

Full component-level view of the pairing flow. For the shorter scenario-by-scenario view see [pairing-flow-scenarios.md](./pairing-flow-scenarios.md). Endpoints and payloads are described in [api-doc.md](./api-doc.md#device-pairing-websocket).

## 1. Happy path (init → confirm → token delivery → ACK)

```mermaid
sequenceDiagram
    autonumber
    actor Display as Display (TV)
    actor Admin as Admin panel
    participant Ctl as DevicePairingController
    participant PSvc as DevicePairingService
    participant Jwt as JwtService
    participant Life as PairingLifecycleService
    participant Reg as PairingSessionRegistry
    participant WS as STOMP interceptors<br/>(Handshake, Auth, Access)
    participant WSCtl as PairingWebSocketController
    participant Broker as SimpMessagingTemplate<br/>(simple broker)
    participant ReqRepo as DevicePairingRequestRepository
    participant DevRepo as PairedDeviceRepository

    Note over Display,ReqRepo: 1. Init (public HTTP)
    Display->>Ctl: POST /api/v1/devices/pair/init
    Ctl->>PSvc: initPairing()
    PSvc->>ReqRepo: save(status=PENDING, code, expiresAt)
    PSvc-->>Ctl: PairInitResponse
    Ctl-->>Display: 200 PairInitResponse {code, expiresInSeconds}

    Note over Display,ReqRepo: 2. Display waits on its code (anonymous WebSocket)
    Display->>WS: SockJS connect /ws (no token)
    WS-->>Display: handshake OK (anonymous), STOMP CONNECTED
    Display->>WS: SUBSCRIBE /topic/pairing/{code}
    WS->>Reg: bind(code, sessionId)
    Reg-->>WS: true (code and session both unused)
    WS->>ReqRepo: existsByCodeAndStatusAndExpiresAtAfter(code, PENDING, now)
    ReqRepo-->>WS: true
    WS-->>Display: subscription accepted

    Note over Admin,ReqRepo: 3. Admin listens for the result
    Admin->>WS: SockJS connect /ws?token=Bearer JWT
    WS->>WS: validate JWT, principal = user uid
    Admin->>WS: SUBSCRIBE /user/queue/pairing
    WS-->>Admin: accepted (authenticated)

    Note over Admin,DevRepo: 4. Confirm (authenticated HTTP)
    Admin->>Ctl: POST /api/v1/devices/pair/confirm PairConfirmRequest {code}
    Ctl->>Ctl: AuthUtilService.getAuthenticatedUser() → adminUid
    Ctl->>PSvc: confirmPairing(request, adminUid)
    activate PSvc
    PSvc->>ReqRepo: transitionStatus(code, PENDING→DELIVERING, now)
    ReqRepo-->>PSvc: 1 (0 → InvalidRequestException → 400)
    PSvc->>DevRepo: save(new PairedDevice)
    PSvc->>Jwt: generateDeviceToken(deviceUid)
    Jwt-->>PSvc: device JWT
    PSvc->>PSvc: device.token = JWT
    PSvc->>ReqRepo: findByCode(code) then set deviceUid and confirmedByUid
    deactivate PSvc
    Note right of PSvc: transaction commits here
    PSvc-->>Ctl: PairConfirmResponse {uid}

    Note over Ctl,Display: 5. Token delivery (after commit)
    Ctl->>Life: deliverToken(deviceUid)
    Life->>ReqRepo: findByDeviceUid(deviceUid)
    Life->>Reg: sessionIdFor(code)
    Life->>DevRepo: findById(deviceUid) → token
    Life->>Life: scheduleAckTimeout(code) (default 10 s)
    Life->>Broker: convertAndSend(/topic/pairing/{code}, PairingMessage.deviceToken)
    Broker-->>Display: {type: DEVICE_TOKEN, deviceToken}
    Ctl-->>Admin: 202 Accepted PairConfirmResponse {uid}

    Note over Display,Admin: 6. ACK and completion
    Display->>Display: save device token
    Display->>WS: SEND /app/pairing/{code}/ack (anonymous allowed only for this)
    WS->>WSCtl: acknowledge(code, sessionId)
    WSCtl->>Life: acknowledge(code, sessionId)
    Life->>Reg: sessionIdFor(code) == sessionId ?
    Life->>Life: ACK timer exists ?
    Life->>ReqRepo: transitionFrom(code, DELIVERING→PAIRED)
    Life->>Life: cancelAckTimer(code)
    Life->>Reg: unbindCode(code)
    Life->>Reg: close(sessionId)
    Reg-->>Display: WebSocket closed
    Life->>ReqRepo: findByCode(code)
    Life->>Broker: convertAndSendToUser(adminUid, /queue/pairing, PairingResultMessage.paired)
    Broker-->>Admin: {uid, status: PAIRED}
```

## 2. Failure, expiry and timeout paths

```mermaid
sequenceDiagram
    autonumber
    actor Display as Display (TV)
    actor Admin as Admin panel
    participant Life as PairingLifecycleService
    participant Sched as pairingTaskScheduler
    participant Reg as PairingSessionRegistry
    participant ReqRepo as DevicePairingRequestRepository
    participant DevRepo as PairedDeviceRepository
    participant Broker as SimpMessagingTemplate

    rect rgb(255,248,225)
    Note over Sched,Display: A. Code expires unconfirmed (sweep every 5 s)
    Sched->>Life: sweep()
    Life->>ReqRepo: findByStatusAndExpiresAtLessThanEqual(PENDING, now)
    loop each expired request
        Life->>ReqRepo: transitionFrom(code, PENDING→EXPIRED)
        Life->>Reg: unbindCode(code) → sessionId
        Life->>Broker: send /topic/pairing/{code} PairingMessage.abort(EXPIRED)
        Broker-->>Display: {type: ABORT, reason: EXPIRED}
        Life->>Sched: schedule(close session, +1 s)
        Sched->>Reg: close(sessionId)
    end
    Life->>ReqRepo: deleteByStatusInAndExpiresAtBefore(PAIRED/FAILED/EXPIRED, now-1d)
    Note right of Admin: admin is not notified on expiry
    end

    rect rgb(255,235,235)
    Note over Life,Admin: B. Failure while DELIVERING. fail(code, reason) is shared by C, D, E, F
    Life->>ReqRepo: transitionFrom(code, PENDING or DELIVERING → FAILED)
    Note right of ReqRepo: 0 rows means someone else already finished it, so stop
    Life->>Life: cancelAckTimer(code)
    Life->>Reg: unbindCode(code) → sessionId
    Life->>ReqRepo: findByCode(code)
    Life->>DevRepo: deleteById(deviceUid)
    opt display still connected
        Life->>Broker: send /topic/pairing/{code} PairingMessage.abort(reason)
        Broker-->>Display: {type: ABORT, reason}
        Life->>Sched: schedule(close session, +1 s)
    end
    Life->>Broker: convertAndSendToUser(adminUid, /queue/pairing, PairingResultMessage.failed)
    Broker-->>Admin: {uid, status: FAILED, reason}
    end

    rect rgb(235,245,255)
    Note over Life,Admin: C. Display not connected at delivery time
    Life->>Life: deliverToken: registry.sessionIdFor(code) empty → fail(DISPLAY_DISCONNECTED)
    Note over Life,Admin: D. Token missing or send throws
    Life->>Life: fail(DELIVERY_ERROR)
    end

    rect rgb(240,255,240)
    Note over Display,Life: E. No ACK in time
    Sched->>Life: onAckTimeout(code) after 10 s
    Life->>Life: timer removed? if not, ACK won the race, so stop
    Life->>Life: fail(ACK_TIMEOUT)
    Note over Display,Life: F. Display drops the connection before ACK
    Display--xLife: SessionDisconnectEvent
    Life->>Reg: unbindSession(sessionId) → code
    Life->>Life: fail(DISPLAY_DISCONNECTED)
    end

    rect rgb(245,240,255)
    Note over Life,ReqRepo: G. Backend restart
    Life->>Life: ContextRefreshedEvent → failOrphanedDeliveries()
    Life->>ReqRepo: findByStatus(DELIVERING)
    loop each orphan
        Life->>Life: fail(code, SERVER_RESTART)
    end
    Note right of Admin: only the admin gets a message, because every WebSocket was dropped
    end
```

## 3. Connection and security layer (what WebSocketConfig wires together)

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant HS as WebSocketHandshakeInterceptor
    participant Dec as WebSocketHandlerDecorator
    participant Auth as WebSocketAuthInterceptor
    participant Acc as WebSocketAccessInterceptor
    participant Reg as PairingSessionRegistry

    Client->>HS: HTTP upgrade /ws[?token=Bearer JWT]
    alt no token
        HS-->>Client: allow (anonymous)
    else token starts with "Bearer "
        HS->>HS: store token in session attributes
    else malformed token
        HS-->>Client: 401
    end
    HS->>Dec: connection established
    Dec->>Reg: register(WebSocketSession)
    Note right of Reg: gives the server a handle to close the socket later

    Client->>Auth: STOMP CONNECT
    alt token present and valid
        Auth->>Auth: load user, set principal = user uid, store SecurityContext
    else token present but invalid
        Auth-->>Client: reject (null)
    else no token
        Auth->>Auth: leave user null (anonymous)
    end

    Client->>Acc: SUBSCRIBE or SEND
    alt SUBSCRIBE: wildcard or null destination
        Acc-->>Client: ERROR "Invalid subscription destination"
    else SUBSCRIBE /topic/pairing/XXXXXX
        Acc->>Reg: bind(code, sessionId)
        alt code or session already bound
            Acc-->>Client: ERROR "Pairing code is already in use"
        else bound
            Acc->>Acc: request must be PENDING and not expired
            Acc-->>Client: invalid → unbind + ERROR, valid → OK
        end
    else SUBSCRIBE other and anonymous
        Acc-->>Client: ERROR "Authentication required"
    else SEND and anonymous and not /app/pairing/XXXXXX/ack
        Acc-->>Client: ERROR "Authentication required"
    end

    Client--xDec: connection closed
    Dec->>Reg: forget(sessionId)
    Note over Dec: Spring also publishes SessionDisconnectEvent → PairingLifecycleService
```

## 4. Request status state machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: init
    PENDING --> DELIVERING: confirm (atomic, not expired)
    PENDING --> EXPIRED: sweep()
    DELIVERING --> PAIRED: display ACK
    PENDING --> FAILED: display disconnected
    DELIVERING --> FAILED: ACK_TIMEOUT / DISPLAY_DISCONNECTED / DELIVERY_ERROR / SERVER_RESTART
    PAIRED --> [*]: deleted after 1 day
    FAILED --> [*]: deleted after 1 day
    EXPIRED --> [*]: deleted after 1 day
```

Every status change goes through `transitionFrom` / `transitionStatus`, which return 1 only for the single winner. A late timer, an ACK and a disconnect therefore can't all act on the same request.
