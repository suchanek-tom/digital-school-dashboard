# FE Tests

End-to-end tests for device pairing. They talk to a **running backend** the way the real
clients will: the display (REST `init` + anonymous STOMP) and the admin panel (login, REST
`confirm`, authenticated STOMP). See `docs/api-doc.md` for the protocol.

## Run

1. Start Postgres and the backend with the `dev` profile (it creates the `test1@email.com` and
   `test2@email.com` users) and **short timeouts**, so the failure scenarios don't take minutes:

   ```sh
   cd backend
   ./mvnw spring-boot:run \
     -Dspring-boot.run.arguments="--app.paring-code-expiration=10000 --app.pairing-ack-timeout-seconds=3"
   ```

2. Run the tests:

   ```sh
   cd frontend/packages
   npm install
   npm test -w integration-tests
   ```

| Variable              | Default                           | Notes                                                    |
| --------------------- | --------------------------------- | -------------------------------------------------------- |
| `API_URL`             | `http://localhost:8081`           |                                                          |
| `WS_URL`              | `ws://localhost:8081/ws/websocket` | raw WebSocket transport of the SockJS endpoint           |
| `ACK_TIMEOUT_SECONDS` | `3`                               | must equal the backend's `app.pairing-ack-timeout-seconds` |

If the code lifetime is longer than 30 s, the EXPIRED test is skipped.

## Covered

- **Happy path:** token delivery, ACK, `PAIRED` for the confirming admin only.
- **Failures:** `ACK_TIMEOUT`, `DISPLAY_DISCONNECTED` (before and after the token, or never connected),
  `EXPIRED`, ACK from a foreign connection, double and simultaneous confirm, unknown code, no auth.
- **Access control:** one subscriber per code, one code per connection, wildcards, malformed or
  unknown codes, anonymous clients limited to the pairing topic and ACK, invalid token.

Not covered because they can't be triggered from a client: `SERVER_RESTART` and `DELIVERY_ERROR`
(see the unit tests in `backend/src/test`).

## Device configuration persistence test

`DeviceConfigurationPersistenceTest` runs only when the following variables
point to a **dedicated disposable PostgreSQL database**. Hibernate updates its
schema; do not use a shared or production database.

```sh
export DEVICE_CONFIGURATION_TEST_DATABASE_URL=jdbc:postgresql://localhost:5432/device_test
export DEVICE_CONFIGURATION_TEST_DATABASE_USER=device_test
export DEVICE_CONFIGURATION_TEST_DATABASE_PASSWORD=device_test
cd backend
./mvnw -Dtest=DeviceConfigurationPersistenceTest test
```
