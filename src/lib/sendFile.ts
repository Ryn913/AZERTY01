/** Vrai seulement sur iPhone et iPad, quand l'application est ouverte depuis l'écran d'accueil. */
export const isInstalledOnIphone = () => (navigator as { standalone?: boolean }).standalone === true

/**
 * Télécharge un fichier créé sur l'appareil. À éviter si `isInstalledOnIphone()` : l'écran y reste
 * bloqué, sans retour possible (bugs.webkit.org/show_bug.cgi?id=290847).
 */
export function downloadFile(file: File) {
  const link = document.createElement('a')
  // L'adresse n'est jamais libérée : Safari la relit quand la personne accepte le fichier.
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
}

/** Ouvre le menu de partage de l'appareil. Donne `false` si ce n'est pas possible. */
export async function shareFile(file: File) {
  try {
    await navigator.share({ files: [file] })
    return true
  } catch (error) {
    // Menu fermé sans partager, ou déjà ouvert par un premier appui : ce ne sont pas des erreurs.
    return error instanceof DOMException && ['AbortError', 'InvalidStateError'].includes(error.name)
  }
}
