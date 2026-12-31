import { expect, test } from 'vitest'
import { headersFile, securityHeaders } from './security-headers'

const policy = (databaseUrl?: string) => securityHeaders(databaseUrl)['Content-Security-Policy']

test('autorise seulement nos fichiers et l’adresse exacte de la base', () => {
  expect(policy()).toContain("connect-src 'self';")
  expect(policy('https://exemple.supabase.co/rest/v1')).toContain(
    "connect-src 'self' https://exemple.supabase.co;",
  )
})

test('n’ouvre aucune exception dangereuse', () => {
  const [images, others] = [/img-src 'self' blob:;/, policy('https://exemple.supabase.co')]
  expect(others).toMatch(images)
  expect(others.replace(images, '')).not.toMatch(/unsafe-|\*|data:|blob:/)
})

test('protège toutes les adresses et cache seulement celles de test à Google', () => {
  const [everywhere, testOnly] = headersFile(securityHeaders()).split('\n\n')
  expect(everywhere).toMatch(/^\/\*$/m)
  expect(everywhere).toMatch(/^ {2}Content-Security-Policy: .*frame-ancestors 'none'$/m)
  expect(everywhere).not.toContain('noindex')
  expect(testOnly).toMatch(/^https:\/\/:project\.:account\.workers\.dev\/\*$/m)
  expect(testOnly).toMatch(/^ {2}X-Robots-Tag: noindex$/m)
})
