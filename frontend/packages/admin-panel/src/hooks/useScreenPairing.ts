import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import type { Client } from '@stomp/stompjs'
import axios from 'axios'
import { confirmPairing } from '../api/devices'
import { createPairingClient } from '../api/pairing'
import type { PairingResult, PairingFailureReason } from '../api/pairing'
import { useAuthStore } from '../store/authStore'
import type { SubmitEvent } from 'react'

type ScreenPairingFormData = {
  pairingCode: string
}

type PairingStatus = 'idle' | 'connecting' | 'waiting' | 'success' | 'error'

const failureMessages: Record<PairingFailureReason, string> = {
  DISPLAY_DISCONNECTED: 'Obrazovka byla odpojena. Zkontrolujte její připojení.',
  ACK_TIMEOUT: 'Obrazovka nepotvrdila párování včas.',
  EXPIRED: 'Platnost párovacího kódu vypršela.',
  SERVER_RESTART: 'Server byl restartován. Zkuste párování znovu.',
  DELIVERY_ERROR: 'Nepodařilo se doručit přihlašovací údaje obrazovce.',
}

export function useScreenPairing() {
  const navigate = useNavigate()
  const token = useAuthStore((state) => state.token)

  const [status, setStatus] = useState<PairingStatus>('idle')
  const [pairingError, setPairingError] = useState('')

  const clientRef = useRef<Client | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const redirectRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const attemptRef = useRef(0)

  const isPairing = status === 'connecting' || status === 'waiting'
  const isDisabled = isPairing || status === 'success'

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ScreenPairingFormData>({
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  })

  useEffect(() => {
    return () => {
      attemptRef.current += 1

      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      if (redirectRef.current) clearTimeout(redirectRef.current)

      void clientRef.current?.deactivate()
    }
  }, [])

  const onSubmit = (data: ScreenPairingFormData) => {
    if (isDisabled) return

    if (!token) {
      setPairingError('Nejste přihlášeni.')
      setStatus('error')
      return
    }

    const attempt = ++attemptRef.current
    let finished = false
    let deviceUid: string | null = null
    const pendingResults: PairingResult[] = []

    const isActive = () =>
      !finished && attemptRef.current === attempt

    const cleanup = () => {
      finished = true

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }

      void clientRef.current?.deactivate()
      clientRef.current = null
    }

    const fail = (message: string) => {
      if (!isActive()) return

      cleanup()
      setPairingError(message)
      setStatus('error')
    }

    const handleResult = (result: PairingResult) => {
      if (!isActive()) return

      if (!deviceUid) {
        pendingResults.push(result)
        return
      }

      if (result.uid !== deviceUid) return

      if (result.status === 'PAIRED') {
        cleanup()
        setStatus('success')

        redirectRef.current = setTimeout(() => {
          navigate('/screens')
        }, 1500)

        return
      }

      fail(
        result.reason
          ? failureMessages[result.reason] ?? 'Párování se nezdařilo.'
          : 'Párování se nezdařilo.',
      )
    }

    setPairingError('')
    setStatus('connecting')

    const client = createPairingClient(
      token,
      handleResult,
      async () => {
        if (!isActive()) return

        setStatus('waiting')

        try {
          const response = await confirmPairing(
            data.pairingCode.trim().toUpperCase(),
          )

          if (!isActive()) return

          deviceUid = response.deviceUid

          if (!deviceUid) {
            fail('Server nevrátil identifikátor obrazovky.')
            return
          }

          pendingResults.forEach(handleResult)
        } catch (error) {
          if (axios.isAxiosError(error) && error.response?.status === 400) {
            fail('Párovací kód je neplatný, již použitý nebo jeho platnost vypršela.')
          } else {
            fail('Párování se nezdařilo. Zkuste to prosím znovu.')
          }
        }
      },
      () => {
        fail('Spojení se serverem bylo přerušeno. Zkuste párování znovu.')
      },
    )

    clientRef.current = client

    timeoutRef.current = setTimeout(() => {
      fail('Výsledek párování se nepodařilo získat včas. Zkontrolujte seznam obrazovek.')
    }, 30_000)

    client.activate()
  }

  const pairingCodeField = register('pairingCode', {
    required: 'Zapomněli jste zadat párovací kód.',
    validate: (value) =>
      /^[A-Z0-9]{6}$/.test(value.trim().toUpperCase()) ||
      'Párovací kód musí obsahovat 6 znaků.',
  })

  return {
    status,
    pairingError,
    isPairing,
    isDisabled,
    errors,
    pairingCodeField,
    submitPairing: (event: SubmitEvent<HTMLFormElement>) =>
    void handleSubmit(onSubmit)(event),
  }
}
