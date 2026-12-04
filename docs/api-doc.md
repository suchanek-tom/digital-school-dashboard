# API Documentation

Base URL: `/api/v1`

Unless noted otherwise, protected endpoints require:

```http
Authorization: Bearer <access_token>
```

## Authentication endpoints

### POST `/api/v1/auth/register`

Registers a new user.

**Authentication:** Public

**Request body:**

```json
{
  "username": "jane",
  "email": "jane@example.com",
  "password": "secure-password"
}
```

**Success response:** `201 Created`

```text
registration successful
```

**Possible errors:** `409 Conflict` if the email or username already exists, and `400 Bad Request` if the email or required fields are invalid.

---

### POST `/api/v1/auth/authenticate`

Authenticates a user and returns an access token. A `refreshToken` HTTP-only cookie is set in the response.

**Authentication:** Public

**Request body:**

```json
{
  "email": "jane@example.com",
  "password": "secure-password"
}
```

**Success response:** `200 OK`

```json
{
  "access_token": "<access_token>"
}
```

**Response cookie:**

```text
Set-Cookie: refreshToken=<refresh_token>; Path=/api/v1/auth/refresh; HttpOnly; Secure; SameSite=Strict
```

**Possible errors:** `401 Unauthorized` for invalid credentials.

---

### POST `/api/v1/auth/refresh`

Rotates the refresh token and returns a new access token. The refresh token must be present as the `refreshToken` cookie. The request must also include the bearer access token header.

**Authentication:** Required

**Required header:**

```http
Authorization: Bearer <access_token>
```

**Required cookie:**

```text
refreshToken=<refresh_token>
```

**Success response:** `200 OK`

```json
{
  "access_token": "<new_access_token>"
}
```

A new `refreshToken` cookie is returned.

**Possible errors:** `400 Bad Request` if the refresh cookie is used on another endpoint or is missing in the wrong flow, and `401 Unauthorized` if either token is invalid or their subjects do not match.

---

### GET `/api/v1/auth/validateToken`

Checks that the request reaches the authenticated endpoint successfully.

**Authentication:** Required

**Required header:**

```http
Authorization: Bearer <access_token>
```

**Success response:** `200 OK`

```text
valid
```

**Possible errors:** `401 Unauthorized` if the access token or bearer header is missing or invalid.

---

### POST `/api/v1/auth/logout`

Revokes all valid refresh tokens for the authenticated user and clears the server-side security context.

**Authentication:** Required

**Required header:**

```http
Authorization: Bearer <access_token>
```

**Request body:** None

**Success response:** `200 OK`

```text
logout successful
```

**Possible errors:** `401 Unauthorized` for missing or invalid authentication.

---

## Authentication headers and cookies

The access token is sent through the `Authorization` header:

```http
Authorization: Bearer <access_token>
```

The refresh token is not returned in the JSON response. It is stored in an HTTP-only cookie named `refreshToken` and is scoped to the refresh endpoint.

The following endpoints do not require authentication:

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/authenticate`

All other application endpoints require authentication.

## Error response

Most handled errors use the following JSON structure:

```json
{
  "status": 400,
  "message": "Error description",
  "timestamp": "2026-11-21T19:43:08.011",
  "path": "/api/v1/auth/register"
}
```

## Device pairing endpoints

### POST `/api/v1/devices/pair/init`

Called by a display device (TV) to start pairing. Creates a pairing request with status `PENDING` and a 6-character code (letters `A–Z` and digits `0–9`). The device shows this code on screen.

**Authentication:** Public

**Request body:** None

**Success response:** `200 OK`

```json
{
  "code": "X7K9P2",
  "expiresInMinutes": 5
}
```

| Field              | Type    | Description                                                                                              |
| ------------------ | ------- | -------------------------------------------------------------------------------------------------------- |
| `code`             | string  | 6-character pairing code                                                                                 |
| `expiresInMinutes` | integer | Code lifetime in minutes, derived from the `PAIRING_CODE_EXPIRATION` setting (configured in seconds)     |

---

### POST `/api/v1/devices/pair/confirm`

Called by the admin panel to confirm a code shown on a device. The code must exist, still be valid and be in status `PENDING`. The status is changed to `DELIVERING` atomically, so a code can be confirmed only once, and a new paired device is created. The device token is then pushed to the display over the [pairing WebSocket](#device-pairing-websocket), and the final result is sent to the confirming admin over the same WebSocket. The response only means that delivery started, not that the device is paired.

**Authentication:** Required

**Required header:**

```http
Authorization: Bearer <access_token>
```

**Request body:**

```json
{
  "code": "X7K9P2"
}
```

The code is case-insensitive and must be exactly 6 characters.

**Success response:** `202 Accepted`

```json
{
  "uid": "b3f1c2a4-8d7e-4c55-9a0b-1e2f3a4b5c6d"
}
```

`uid` is the UUID of the newly created paired device.

**Possible errors:** `400 Bad Request` if the code is blank or not 6 characters long, or does not exist, has expired or has already been used. `401 Unauthorized` for missing or invalid authentication.

---

## Device pairing WebSocket

Pairing is finished over STOMP on a SockJS endpoint: `/ws`. All payloads are JSON. Authentication is checked on the STOMP level, not by the HTTP filter, so the SockJS HTTP requests themselves are public.

| Client  | How it connects                                                                                              | What it may do                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Display | No token (it isn't paired yet)                                                                               | Subscribe to `/topic/pairing/{code}` and send the ACK to `/app/pairing/{code}/ack`, nothing else |
| Admin   | `?token=Bearer <access_token>` on the SockJS URL, or an `Authorization: Bearer <access_token>` STOMP header | Subscribe to `/user/queue/pairing`                                                      |

A STOMP `ERROR` frame is sent (and the connection closed) if a client breaks these rules. Wildcard subscriptions are never allowed.

### Display

1. After `POST /api/v1/devices/pair/init`, connect and subscribe to `/topic/pairing/{code}`. The code must be the uppercase one returned by `init`, still `PENDING` and not expired. Only one connection can wait on a code, and one connection can wait on only one code. Otherwise the subscription is rejected with an `ERROR` frame.
2. When the admin confirms the code, the display receives the device token:

   ```json
   { "type": "DEVICE_TOKEN", "deviceToken": "<jwt>" }
   ```

3. Save the token, then send an empty STOMP `SEND` frame to `/app/pairing/{code}/ack`. The pairing is only complete after this ACK; the server then closes the connection.
4. If the display receives an abort, it must stop showing the code and start over with `init`:

   ```json
   { "type": "ABORT", "reason": "EXPIRED" }
   ```

   `reason` is `EXPIRED` (nobody confirmed the code in time) or `ACK_TIMEOUT` (the ACK did not arrive in time). The server closes the connection shortly after.

If the connection is lost at any point before the ACK, the pairing request is invalidated and the display has to start over with `init`. Disable automatic STOMP reconnects for this connection. Send STOMP heartbeats (the server uses 10 s) so that a lost connection is noticed.

### Admin

Subscribe to `/user/queue/pairing` before confirming a code. Only the admin that called the confirm endpoint is notified:

```json
{ "uid": "b3f1c2a4-8d7e-4c55-9a0b-1e2f3a4b5c6d", "status": "PAIRED" }
```

```json
{ "uid": "b3f1c2a4-8d7e-4c55-9a0b-1e2f3a4b5c6d", "status": "FAILED", "reason": "ACK_TIMEOUT" }
```

`uid` is the paired device uid from the confirm response. On `FAILED` the device is removed again. `reason`:

| Reason                 | Meaning                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `DISPLAY_DISCONNECTED` | The display was not connected, or disconnected, before it ACKed                               |
| `ACK_TIMEOUT`          | The token was sent but no ACK arrived within `app.pairing-ack-timeout-seconds` (default `10`) |
| `SERVER_RESTART`       | The backend restarted while the token was being delivered                                     |
| `DELIVERY_ERROR`       | The token could not be sent                                                                   |

Codes that nobody confirmed expire without an admin notification; the display receives the `ABORT` above (within about 5 seconds of the expiry), and a late confirm returns `400 Bad Request`.

---
