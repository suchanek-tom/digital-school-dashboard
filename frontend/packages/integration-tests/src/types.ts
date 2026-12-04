// Mirrors the backend DTOs in com.dashboard.dto.devices and com.dashboard.enums.

export type PairingFailureReason =
  | 'DISPLAY_DISCONNECTED'
  | 'ACK_TIMEOUT'
  | 'EXPIRED'
  | 'SERVER_RESTART'
  | 'DELIVERY_ERROR'

/** POST /api/v1/devices/pair/init */
export interface PairInitResponse {
  code: string
  expiresInSeconds: number
}

/** POST /api/v1/devices/pair/confirm */
export interface PairConfirmResponse {
  deviceUid: string
}

/** Pushed to the display on /topic/pairing/{code}. */
export type PairingMessage =
  | { type: 'DEVICE_TOKEN'; deviceToken: string }
  | { type: 'ABORT'; reason: PairingFailureReason }

/** Pushed to the confirming admin on /user/queue/pairing. `uid` is the `deviceUid` of the confirm response. */
export interface PairingResultMessage {
  uid: string
  status: 'PAIRED' | 'FAILED'
  reason?: PairingFailureReason
}
