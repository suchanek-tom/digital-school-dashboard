import { useCallback, useEffect, useRef, useState } from 'react'
import {
  defaultPairingDeps,
  PairingController,
  type PairingDeps,
  type PairingState,
} from './PairingController'

export function usePairing(deps: PairingDeps = defaultPairingDeps) {
  const [state, setState] = useState<PairingState>({ status: 'loading' })
  const controllerRef = useRef<PairingController | null>(null)

  useEffect(() => {
    const controller = new PairingController(setState, deps)
    controllerRef.current = controller
    controller.start()
    return () => {
      controller.dispose()
      controllerRef.current = null
    }
  }, [deps])

  const retry = useCallback(() => controllerRef.current?.retry(), [])

  return { state, retry }
}
