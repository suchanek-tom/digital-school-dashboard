import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { ArrowLeft, CircleAlert } from 'lucide-react'

type ScreenPairingFormData = {
  pairingCode: string
}

export default function ScreenPairingPage() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ScreenPairingFormData>({
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  })

  const onSubmit = (data: ScreenPairingFormData) => {
    console.log('Pairing code submitted', data.pairingCode)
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

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="flex flex-wrap items-start gap-4">
            <div className="w-full sm:w-72">
              <input
                id="pairingCode"
                type="text"
                aria-label="Párovací kód"
                autoComplete="off"
                placeholder="Zadejte párovací kód"
                aria-invalid={!!errors.pairingCode}
                aria-describedby={
                  errors.pairingCode ? 'pairing-code-error' : undefined
                }
                className={`w-full rounded-lg border-2 px-4 py-3 text-[#0D47A1] outline-none transition-colors ${
                  errors.pairingCode
                    ? 'border-[#90CAF9] border-b-red-500 focus:border-b-red-600'
                    : 'border-[#90CAF9] focus:border-[#2196F3]'
                }`}
                {...register('pairingCode', {
                  required: 'Zapomněli jste zadat párovací kód.',
                  validate: (value) =>
                    value.trim().length > 0 ||
                    'Zadejte párovací kód.',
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
              className="cursor-pointer rounded-lg bg-[#2196F3] px-6 py-3 font-semibold text-white transition-colors hover:bg-[#0D47A1]"
            >
              Párovat
            </button>
          </div>
        </form>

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