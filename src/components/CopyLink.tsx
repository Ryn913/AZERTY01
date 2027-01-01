import { useMutation } from '@tanstack/react-query'

type CopyLinkProps = {
  link: string
  /** Ce qu'il reste à faire une fois le lien copié. */
  next: string
}

/** Copie un lien. Si l'appareil refuse, l'affiche pour le recopier. */
export function CopyLink({ link, next }: CopyLinkProps) {
  const copy = useMutation({
    mutationFn: () => navigator.clipboard.writeText(link),
    networkMode: 'always',
  })

  return (
    <>
      <button
        type="button"
        onClick={() => copy.mutate()}
        className="mt-2 py-[0.625em] font-semibold text-night underline underline-offset-4"
      >
        Copier le lien
      </button>
      <div role="status">
        {copy.isSuccess && <p>Lien copié. {next}</p>}
        {copy.isError && <p className="wrap-anywhere">Adresse à recopier : {link}</p>}
      </div>
    </>
  )
}
