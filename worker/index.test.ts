import { expect, test } from 'vitest'
import worker from './index'

const ASSETS = { fetch: () => Promise.resolve(new Response('page d’accueil')) }
const open = (path: string) => worker.fetch(new Request(`https://exemple.test${path}`), { ASSETS })

test.each(['/assets/index-ancien.js', '/assets/index-ancien.css', '/image.png?v=1'])(
  'un fichier introuvable donne une vraie erreur : %s',
  async (path) => {
    const response = await open(path)
    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  },
)

test.each(['/mois', '/reglages?depuis=fichier.js', '/page/inconnue'])(
  'une page ouvre toujours l’application : %s',
  async (path) => {
    const response = await open(path)
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('page d’accueil')
  },
)
