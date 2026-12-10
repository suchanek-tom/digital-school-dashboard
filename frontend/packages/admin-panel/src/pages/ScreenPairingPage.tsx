import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, CircleAlert, LoaderCircle, CheckCircle } from 'lucide-react'
import type { Client } from '@stomp/stompjs'
import axios from 'axios'
import { confirmPairing } from '../api/devices'
import { createPairingClient } from '../api/pairing'
import type { PairingResult, PairingFailureReason } from '../api/pairing'
import { useAuthStore } from '../store/authStore'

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

export default function ScreenPairingPage() {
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

  return (
    <div>
      <div className="border-b border-[#90CAF9] px-6 py-5">
        <h2 className="text-3xl font-bold text-[#0D47A1] md:text-4xl">
          Párování obrazovky se systémem
        </h2>
      </div>

      <div className="p-6">
        <p className="mb-6 text-lg text-[#0D47A1]">
          Zadejte kód zobrazený na obrazovce, kterou chcete
          spojit se systémem.
        </p>

        <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} noValidate>
          <div className="flex flex-wrap items-start gap-4">
            <div className="w-full sm:w-72">
              <input
                id="pairingCode"
                type="text"
                aria-label="Párovací kód"
                autoComplete="off"
                placeholder="Zadejte párovací kód"
                maxLength={6}
                disabled={isDisabled}
                aria-invalid={!!errors.pairingCode}
                aria-describedby={
                  errors.pairingCode ? 'pairing-code-error' : undefined
                }
                className={`w-full rounded-lg border-2 px-4 py-3 uppercase text-[#0D47A1] outline-none transition-colors disabled:bg-gray-100 ${
                  errors.pairingCode
                    ? 'border-[#90CAF9] border-b-red-500 focus:border-b-red-600'
                    : 'border-[#90CAF9] focus:border-[#2196F3]'
                }`}
                {...register('pairingCode', {
                  required: 'Zapomněli jste zadat párovací kód.',
                  validate: (value) =>
                    /^[A-Z0-9]{6}$/.test(value.trim().toUpperCase()) ||
                    'Párovací kód musí obsahovat 6 znaků.',
                })}
              />

              {errors.pairingCode && (
                <p
                  id="pairing-code-error"
                  role="alert"
                  className="mt-2 flex items-center gap-2 text-sm font-medium text-red-600"
                >
                  <CircleAlert size={16} aria-hidden="true" />
                  {errors.pairingCode.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isDisabled}
              className="flex cursor-pointer items-center gap-2 rounded-lg bg-[#2196F3] px-6 py-3 font-semibold text-white transition-colors hover:bg-[#0D47A1] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPairing && (
                <LoaderCircle size={20} className="animate-spin" />
              )}
              {isPairing ? 'Párování...' : 'Párovat'}
            </button>
          </div>
        </form>

        {isPairing && (
          <div
            role="status"
            className="mt-6 flex items-center gap-3 rounded-lg bg-[#E3F2FD] p-4 text-[#0D47A1]"
          >
            <LoaderCircle size={22} className="animate-spin" />
            {status === 'connecting'
              ? 'Připojování k serveru...'
              : 'Čekání na potvrzení obrazovky...'}
          </div>
        )}

        {status === 'error' && (
          <div
            role="alert"
            className="mt-6 flex items-center gap-3 rounded-lg bg-red-50 p-4 text-red-700"
          >
            <CircleAlert size={22} />
            {pairingError}
          </div>
        )}

        {status === 'success' && (
          <div
            role="status"
            className="mt-6 flex items-center gap-3 rounded-lg bg-green-50 p-4 text-green-700"
          >
            <CheckCircle size={22} />
            Obrazovka byla úspěšně spárována.
          </div>
        )}

        <Link
          to="/screens"
          className="mt-8 inline-flex items-center gap-2 font-semibold text-[#0D47A1] hover:text-[#2196F3]"
        >
          <ArrowLeft size={20} />
          Zpět na obrazovky
        </Link>
      </div>
    </div>
  )
}
