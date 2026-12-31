import { expect, test } from 'vitest'
import { readServerConfig } from './serverConfig'

const url = 'https://exemple.supabase.co'
const key = 'sb_publishable_exemple'

test('lit l’adresse et la clé publique', () => {
  expect(
    readServerConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key }),
  ).toEqual({ url, publishableKey: key })
})

test.each([
  {},
  { VITE_SUPABASE_URL: url },
  { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: '' },
  { VITE_SUPABASE_PUBLISHABLE_KEY: key },
])('ne donne rien s’il manque une valeur : %o', (env) => {
  expect(readServerConfig(env)).toBeUndefined()
})

test.each(['sb_secret_exemple', 'ancienne.cle.exemple'])(
  'refuse une clé qui n’est pas publique, sans l’écrire dans le message',
  (wrongKey) => {
    const read = () =>
      readServerConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: wrongKey })
    expect(read).toThrow('clé publique attendue')
    expect(read).not.toThrow(wrongKey)
  },
)

test.each(['exemple.supabase.co', 'postgresql://exemple:5432/postgres'])(
  'refuse une adresse qui n’est pas celle d’un site : %s',
  (wrongUrl) => {
    const read = () =>
      readServerConfig({ VITE_SUPABASE_URL: wrongUrl, VITE_SUPABASE_PUBLISHABLE_KEY: key })
    expect(read).toThrow('adresse du projet Supabase attendue')
    expect(read).not.toThrow(wrongUrl)
  },
)
