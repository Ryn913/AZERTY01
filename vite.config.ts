import { securityHeadersPlugin } from './scripts/security-headers.ts'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { readServerConfig } from './src/lib/serverConfig.ts'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Arrête la construction si une clé secrète est mise à la place de la clé publique.
    { name: 'server-config', configResolved: ({ env }) => void readServerConfig(env) },
    VitePWA({
      // La nouvelle version attend l'accord de l'utilisateur : voir UpdatePrompt.
      registerType: 'prompt',
      manifest: {
        id: '/',
        name: 'Ramadan en famille',
        short_name: 'Ramadan',
        description: 'Les horaires du Ramadan, même sans Internet.',
        lang: 'fr',
        display: 'standalone',
        // Mêmes couleurs que « mist » dans src/index.css.
        theme_color: '#f4f7fb',
        background_color: '#f4f7fb',
        // Icône provisoire, en attendant le logo : public/icon.svg et ses copies PNG.
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      includeManifestIcons: false, // déjà dans la liste ci-dessous
      // Tout le site est gardé sur l'appareil, avec la liste des villes (txt) et la police arabe (woff2).
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,txt,woff2}'],
        importScripts: ['notifications.js'], // affiche les notifications reçues : public/notifications.js
      },
    }),
    securityHeadersPlugin(),
  ],
  test: {
    environment: 'jsdom',
    // Le vrai fichier de ce module virtuel : sous Windows, Vitest refuse son adresse sans disque (C:).
    alias: { 'virtual:pwa-register/react': 'vite-plugin-pwa/dist/client/dev/react.js' },
    include: ['{src,scripts,supabase/functions,worker}/**/*.test.{ts,tsx}'],
  },
})
