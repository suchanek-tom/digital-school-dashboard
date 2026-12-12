export interface Screen {
  uid: string
  name: string | null
  boardUid: string | null
}

export interface Dashboard {
  uid: string
  name: string
}

export interface ScreenSettings {
  name: string
  boardUid: string | null
}
