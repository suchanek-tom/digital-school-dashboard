import { Link } from 'react-router-dom'
import { ArrowLeft, CircleAlert, LoaderCircle, CheckCircle } from 'lucide-react'
import { useScreenPairing } from '../hooks/useScreenPairing'

export default function ScreenPairingPage() {
  const {
    status,
    pairingError,
    isPairing,
    isDisabled,
    errors,
    pairingCodeField,
    submitPairing,
  } = useScreenPairing()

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

        <form onSubmit={(event) => void submitPairing(event)} noValidate>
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
                {...pairingCodeField}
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
