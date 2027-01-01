import { useMutation, useQueryClient } from '@tanstack/react-query'
import { downloadFile, isInstalledOnIphone, share } from '../../lib/sendFile'

const focus = (element: HTMLElement | null) => element?.focus()
const PREPARE_KEY = ['my-data']
const buttonStyle = 'mt-3 rounded-lg border-2 border-night px-5 py-3 font-semibold text-night'

/** Le fichier de toutes les données de la personne, disponible aussi après le retrait de l'accord. */
export function MyDataSection() {
  const queryClient = useQueryClient()
  const prepare = useMutation({
    mutationKey: PREPARE_KEY,
    mutationFn: async () => (await import('./myData')).createDataFile(),
    networkMode: 'always',
    onSuccess: (file) => {
      save.reset()
      if (!isInstalledOnIphone()) downloadFile(file)
    },
  })
  const save = useMutation({
    mutationFn: async (file: File) => {
      if (!(await share({ files: [file] }))) throw new Error('Partage impossible')
    },
    networkMode: 'always',
  })

  return (
    <section className="mt-6">
      <h3 className="text-lg font-bold text-night">Mes données</h3>
      <p className="mt-1">
        Un fichier avec tout ce qui est enregistré sur ce compte. Les données des proches n’y sont pas. La
        ville et les réglages non plus&nbsp;: ils restent sur cet appareil.
      </p>
      <button
        type="button"
        aria-disabled={prepare.isPending}
        onClick={() => {
          if (queryClient.isMutating({ mutationKey: PREPARE_KEY }) === 0) prepare.mutate()
        }}
        className={buttonStyle}
      >
        {prepare.isPending ? 'Préparation…' : 'Télécharger mes données'}
      </button>
      {prepare.isSuccess && (
        <>
          <p ref={focus} tabIndex={-1} className="mt-3 font-semibold text-night outline-none">
            {isInstalledOnIphone() ? 'Le fichier est prêt.' : 'Le fichier est téléchargé.'} Il contient des
            informations personnelles&nbsp;: le garder pour soi.
          </p>
          {/* Un iPhone n'ouvre le menu qu'au moment d'un appui, pas après une attente. */}
          {isInstalledOnIphone() && (
            <button type="button" onClick={() => save.mutate(prepare.data)} className={buttonStyle}>
              Enregistrer le fichier
            </button>
          )}
        </>
      )}
      <div role="alert">
        {prepare.isError && !prepare.isPending && (
          <p className="mt-3 font-semibold text-night">
            Le fichier n’a pas pu être préparé. Vérifier la connexion Internet, puis réessayer.
          </p>
        )}
        {save.isError && !save.isPending && (
          <p className="mt-3 font-semibold text-night">
            Le fichier n’a pas pu être enregistré. Réessayer, ou ouvrir l’application dans Safari.
          </p>
        )}
      </div>
    </section>
  )
}
