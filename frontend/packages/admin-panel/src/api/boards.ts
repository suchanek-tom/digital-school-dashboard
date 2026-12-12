import { http } from './http'
import type { Dashboard } from '../types/screens'

export async function getBoards(): Promise<Dashboard[]> {
  const response = await http.get<Dashboard[]>(
    '/api/v1/board',
  )

  return response.data
}