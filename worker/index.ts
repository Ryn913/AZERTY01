/**
 * Petit programme lancé par Cloudflare, seulement si l'adresse demandée n'est pas un fichier du site.
 * Un fichier introuvable donne une vraie erreur. Sinon, le navigateur recevrait la page d'accueil
 * à la place d'un script, et l'application resterait vide.
 */
export default {
  fetch(request: Request, { ASSETS }: { ASSETS: { fetch(request: Request): Promise<Response> } }) {
    const isFile = /\.[^/]*$/.test(new URL(request.url).pathname)
    // Une page comme /mois : l'application s'ouvre et affiche le bon écran.
    if (!isFile) return ASSETS.fetch(request)
    // Pendant une mise en ligne, le fichier peut arriver juste après : ne pas garder cette erreur.
    return new Response('Fichier introuvable', {
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    })
  },
}
