type RetryMessageProps = {
  title: string
  isRetrying: boolean
  onRetry: () => unknown
}

/** Panne du serveur : dit ce qui manque, ce qui marche encore, et permet de réessayer. */
export function RetryMessage({ title, isRetrying, onRetry }: RetryMessageProps) {
  return (
    <div className="rounded-lg border border-moon bg-white p-5 text-night">
      <p className="font-semibold">{title}</p>
      <p className="mt-1">Les horaires restent disponibles.</p>
      <button
        type="button"
        aria-disabled={isRetrying}
        onClick={() => {
          if (!isRetrying) onRetry()
        }}
        className="mt-2 py-[0.625em] font-semibold underline underline-offset-4"
      >
        {isRetrying ? 'Nouvel essai…' : 'Réessayer'}
      </button>
    </div>
  )
}
