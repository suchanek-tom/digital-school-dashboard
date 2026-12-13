import { Navigate } from 'react-router-dom'
import {
  LoaderCircle,
  Clock,
  CircleAlert,
  TriangleAlert,
  RefreshCw,
  Radio,
} from 'lucide-react'
import { defaultPairingDeps, type PairingDeps, type PairingErrorKind } from '../pairing/PairingController'
import { formatCountdown, useNow } from '../pairing/useNow'
import { usePairing } from '../pairing/usePairing'

const ERROR_MESSAGES: Record<PairingErrorKind, { title: string; hint: string }> = {
  network: {
    title: 'Nelze se spojit se serverem',
    hint: 'Zkontrolujte připojení obrazovky k síti. Pokus se zopakuje automaticky.',
  },
  server: {
    title: 'Server je momentálně nedostupný',
    hint: 'Server odpověděl chybou. Pokus se zopakuje automaticky.',
  },
  connection: {
    title: 'Spojení se serverem bylo přerušeno',
    hint: 'Párovací kód přestal platit. Načte se nový.',
  },
  storage: {
    title: 'Párování se nepodařilo dokončit',
    hint: 'Prohlížeč neumožnil uložit identifikaci obrazovky. Povolte ukládání dat pro tuto stránku a zkuste to znovu.',
  },
}

const INSTRUCTIONS = [
  'Na počítači nebo telefonu otevřete administraci a přihlaste se.',
  'V menu zvolte „Obrazovky“ a klikněte na přidání nové obrazovky.',
  'Zadejte kód zobrazený na této obrazovce a potvrďte párování.',
]

type Props = {
  deps?: PairingDeps
}

export default function PairingPage({ deps = defaultPairingDeps }: Props) {
  const { state, retry } = usePairing(deps)
  const ticking = state.status === 'waiting' || (state.status === 'error' && state.retryAt !== null)
  const now = useNow(ticking)

  if (state.status === 'paired') {
    return <Navigate to="/display" replace />
  }

  return (
    <main className="flex min-h-screen flex-col bg-[#E3F2FD] text-[#0D47A1]">
      <header className="flex items-center gap-4 bg-[#0D47A1] px-8 py-4 text-white">
        <h1 className="text-[clamp(1.5rem,3vw,2.5rem)] font-bold">
          Párování obrazovky
        </h1>
      </header>

      <section
        className="mx-auto my-8 flex w-[calc(100%-2rem)] max-w-[60rem] flex-1 flex-col items-center justify-center gap-6 rounded-3xl border-2 border-[#90CAF9] bg-white p-[clamp(1.5rem,4vw,3rem)] text-center shadow-[0_10px_30px_rgba(13,71,161,0.12)]"
        aria-label="Párování obrazovky"
      >
        {state.status === 'loading' && (
          <div
            role="status"
            className="flex items-center gap-3 text-[clamp(1rem,1.8vw,1.4rem)] font-semibold"
          >
            <LoaderCircle
              className="h-6 w-6 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            Načítám párovací kód…
          </div>
        )}

        {state.status === 'waiting' && (
          <>
            <h2
              id="pairing-heading"
              className="text-[clamp(1.25rem,2.5vw,2rem)] font-semibold"
            >
              Váš párovací kód
            </h2>

            <p
              className="flex flex-wrap justify-center gap-[clamp(0.4rem,1.2vw,1rem)]"
              aria-label={`Párovací kód: ${state.code.split('').join(' ')}`}
              data-testid="pairing-code"
            >
              {state.code.split('').map((char, index) => (
                <span
                  key={index}
                  className="inline-flex h-[1.6em] w-[1.3em] items-center justify-center rounded-xl border-2 border-[#90CAF9] bg-[#E3F2FD] font-mono text-[clamp(2.5rem,9vw,6rem)] font-bold text-[#0D47A1]"
                  aria-hidden="true"
                >
                  {char}
                </span>
              ))}
            </p>

            <p className="flex flex-wrap items-center justify-center gap-2 text-[clamp(1.1rem,2vw,1.6rem)]">
              <Clock className="h-6 w-6 shrink-0" aria-hidden="true" />
              Platnost kódu vyprší za
              <strong>{formatCountdown(state.expiresAt - now)}</strong>
            </p>

            <ol className="max-w-[44rem] list-decimal space-y-1 pl-6 text-left text-[clamp(1.1rem,2vw,1.5rem)] leading-normal">
              {INSTRUCTIONS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>

            <p
              role="status"
              className="flex items-center gap-3 text-[clamp(1rem,1.8vw,1.4rem)] font-semibold"
            >
              <Radio
                className="h-6 w-6 shrink-0 animate-pulse text-[#2196F3] motion-reduce:animate-none"
                aria-hidden="true"
              />
              Čeká se na potvrzení v administraci…
            </p>
          </>
        )}

        {state.status === 'expired' && (
          <div
            role="alert"
            className="flex flex-col items-center gap-4 rounded-2xl bg-[#FFF4D6] px-8 py-6 text-[clamp(1.1rem,2vw,1.5rem)] text-[#8A5A00]"
          >
            <TriangleAlert size={48} aria-hidden="true" />

            <h2
              id="pairing-heading"
              className="text-[clamp(1.4rem,3vw,2.2rem)] font-bold"
            >
              {state.reason === 'ACK_TIMEOUT'
                ? 'Párování se nepodařilo dokončit'
                : 'Platnost kódu vypršela'}
            </h2>

            <p>Načítám nový kód…</p>

            <button
              type="button"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2196F3] px-8 py-3 font-semibold text-white transition-colors hover:bg-[#0D47A1] focus-visible:bg-[#0D47A1]"
              onClick={retry}
            >
              <RefreshCw size={22} aria-hidden="true" />
              Získat nový kód
            </button>
          </div>
        )}

        {state.status === 'error' && (
          <div
            role="alert"
            className="flex flex-col items-center gap-4 rounded-2xl bg-[#FDECEA] px-8 py-6 text-[clamp(1.1rem,2vw,1.5rem)] text-[#B3261E]"
          >
            <CircleAlert size={48} aria-hidden="true" />

            <h2
              id="pairing-heading"
              className="text-[clamp(1.4rem,3vw,2.2rem)] font-bold"
            >
              {ERROR_MESSAGES[state.kind].title}
            </h2>

            <p>{ERROR_MESSAGES[state.kind].hint}</p>

            {state.retryAt !== null && (
              <p>
                Další pokus za {Math.max(0, Math.ceil((state.retryAt - now) / 1_000))} s
              </p>
            )}

            <button
              type="button"
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2196F3] px-8 py-3 font-semibold text-white transition-colors hover:bg-[#0D47A1] focus-visible:bg-[#0D47A1]"
              onClick={retry}
            >
              <RefreshCw size={22} aria-hidden="true" />
              Zkusit znovu
            </button>
          </div>
        )}
      </section>
    </main>
  )
}