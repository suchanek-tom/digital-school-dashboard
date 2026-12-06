import { Navigate } from 'react-router-dom'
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
  /** Jen pro testy – ve výchozím stavu se používá skutečný backend. */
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
    <main className="pairing">
      <header className="pairing__header">
        <h1>Párování obrazovky</h1>
      </header>

      <section className="pairing__card" aria-label="Párování obrazovky">
        {state.status === 'loading' && (
          <div role="status" className="pairing__status">
            <span className="pairing__spinner" aria-hidden="true" />
            Načítám párovací kód…
          </div>
        )}

        {state.status === 'waiting' && (
          <>
            <h2 id="pairing-heading" className="pairing__label">
              Váš párovací kód
            </h2>
            <p
              className="pairing__code"
              aria-label={`Párovací kód: ${state.code.split('').join(' ')}`}
              data-testid="pairing-code"
            >
              {state.code.split('').map((char, index) => (
                <span key={index} className="pairing__char" aria-hidden="true">
                  {char}
                </span>
              ))}
            </p>
            <p className="pairing__countdown">
              Platnost kódu vyprší za <strong>{formatCountdown(state.expiresAt - now)}</strong>
            </p>

            <ol className="pairing__steps">
              {INSTRUCTIONS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>

            <p role="status" className="pairing__status">
              <span className="pairing__dot" aria-hidden="true" />
              Čeká se na potvrzení v administraci…
            </p>
          </>
        )}

        {state.status === 'expired' && (
          <div role="alert" className="pairing__notice pairing__notice--warning">
            <h2 id="pairing-heading">
              {state.reason === 'ACK_TIMEOUT'
                ? 'Párování se nepodařilo dokončit'
                : 'Platnost kódu vypršela'}
            </h2>
            <p>Načítám nový kód…</p>
            <button type="button" className="pairing__button" onClick={retry}>
              Získat nový kód
            </button>
          </div>
        )}

        {state.status === 'error' && (
          <div role="alert" className="pairing__notice pairing__notice--error">
            <h2 id="pairing-heading">{ERROR_MESSAGES[state.kind].title}</h2>
            <p>{ERROR_MESSAGES[state.kind].hint}</p>
            {state.retryAt !== null && (
              <p>Další pokus za {Math.max(0, Math.ceil((state.retryAt - now) / 1_000))} s</p>
            )}
            <button type="button" className="pairing__button" onClick={retry}>
              Zkusit znovu
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
