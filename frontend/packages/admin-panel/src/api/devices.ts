import { http } from './http'

export type Device = {
  uid: string
  name: string | null
  boardUid: string | null
}

export type PairingResponse = {
  deviceUid: string
}

export async function confirmPairing(
  code: string,
): Promise<PairingResponse> {
  const response = await http.post<PairingResponse>(
    '/api/v1/devices/pair/confirm',
    { code },
  )

  return response.data
}

export async function getDevices(): Promise<Device[]> {
  const response = await http.get<Device[]>(
    '/api/v1/devices',
  )

  return response.data
}