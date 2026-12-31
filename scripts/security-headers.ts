// Écrit le fichier _headers, que Cloudflare joint à chaque réponse. Voir docs/ARCHITECTURE.md, partie 8.
import type { Plugin } from 'vite'

/**
 * Protections appliquées par le navigateur. L'application charge seulement ses propres fichiers
 * et parle seulement à sa base. Tout le reste est bloqué.
 */
export function securityHeaders(databaseUrl?: string) {
  const database = databaseUrl ? ` ${new URL(databaseUrl).origin}` : ''
  return {
    'Content-Security-Policy': [
      "default-src 'self'",
      `connect-src 'self'${database}`,
      // blob : les images à partager, dessinées sur l'appareil.
      "img-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      // Aucun autre site ne peut afficher l'application dans une de ses pages.
      "frame-ancestors 'none'",
    ].join('; '),
    // Un fichier qui n'est pas un script ne peut pas être lancé comme un script.
    'X-Content-Type-Options': 'nosniff',
  }
}

export function headersFile(headers: Record<string, string>) {
  return `# Créé par scripts/security-headers.ts, lu par Cloudflare.
/*
${Object.entries(headers)
  .map(([name, value]) => `  ${name}: ${value}`)
  .join('\n')}

# Les adresses de test (workers.dev) ne doivent pas apparaître dans Google.
https://:project.:account.workers.dev/*
  X-Robots-Tag: noindex
`
}

/** Ajoute les protections au site construit, et à « vite preview » pour les tests de parcours. */
export function securityHeadersPlugin(): Plugin {
  let headers: Record<string, string> = {}
  return {
    name: 'security-headers',
    configResolved({ env }) {
      headers = securityHeaders(env.VITE_SUPABASE_URL)
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: headersFile(headers) })
    },
    configurePreviewServer({ middlewares }) {
      middlewares.use((_request, response, next) => {
        for (const [name, value] of Object.entries(headers)) response.setHeader(name, value)
        next()
      })
    },
  }
}
