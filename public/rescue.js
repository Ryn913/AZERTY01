// Évite une page vide quand un fichier de l'application manque, par exemple pendant une mise en ligne.
// Ce fichier ne passe pas par Vite : il doit garder le même nom dans toutes les versions.
/* global document, location, sessionStorage, setTimeout, window */

const KEY = 'ramadan:rescue'
let isFileMissing = false

window.addEventListener(
  'error',
  ({ target }) => {
    if (target.tagName === 'SCRIPT' || target.rel === 'stylesheet') isFileMissing = true
  },
  true,
)

/** Un seul rechargement automatique par minute, pour ne jamais tourner en boucle. */
function canReload() {
  try {
    const isRecent = Date.now() - Number(sessionStorage.getItem(KEY)) < 60_000
    sessionStorage.setItem(KEY, String(Date.now()))
    return !isRecent
  } catch {
    return false // mémoire du navigateur bloquée
  }
}

window.addEventListener('load', () => {
  if (!isFileMissing) return
  const message = document.createElement('div')
  message.className = 'mx-auto max-w-xl px-5 py-10 text-lg'
  message.setAttribute('role', 'alert')
  const text = document.createElement('p')
  message.append(text)
  document.body.prepend(message)

  if (canReload()) {
    text.textContent = 'Mise à jour en cours. L’application va s’ouvrir dans quelques secondes.'
    setTimeout(() => location.reload(), 3000)
    return
  }
  text.textContent =
    'L’application n’a pas pu s’ouvrir. Vérifier la connexion Internet, attendre une minute, puis recharger la page.'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'mt-5 rounded-lg bg-night px-5 py-3 font-semibold text-white outline-night'
  button.textContent = 'Recharger la page'
  button.addEventListener('click', () => location.reload())
  message.append(button)
})
