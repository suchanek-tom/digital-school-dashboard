export const config = {
  apiUrl: process.env.API_URL ?? 'http://localhost:8081',
  wsUrl: process.env.WS_URL ?? 'ws://localhost:8081/ws/websocket',

  // must match the backend: app.pairing-ack-timeout-seconds
  ackTimeoutSeconds: Number(process.env.ACK_TIMEOUT_SECONDS ?? 3),

  // the backend sweeps expired codes every 5 s
  expirySweepSeconds: 5,

  // users created by the backend in the dev profile
  admin: { email: 'test1@email.com', password: 'testuserone' },
  otherAdmin: { email: 'test2@email.com', password: 'testusertwo' },
}

export type Credentials = typeof config.admin
