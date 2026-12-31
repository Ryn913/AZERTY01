import { z } from 'zod'

// Zod crée du code à la volée pour aller plus vite. Nos protections l'interdisent (scripts/security-headers.ts).
// À charger en premier : Zod choisit sa méthode dès la création d'un schéma.
z.config({ jitless: true })
