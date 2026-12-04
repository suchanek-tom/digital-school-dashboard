export interface Screen {
  id: number
  name: string
  dashboardId: number | null
}

export interface Dashboard {
  id: number
  name: string
}

export interface ScreenSettings {
  name: string
  dashboardId: number | null
}
