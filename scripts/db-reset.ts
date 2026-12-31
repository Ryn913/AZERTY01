// Recrée la base locale. Utilisation : npm run db:reset
// Supabase accepte « --remote » pour vider une base en ligne : ici, toute option est refusée.
import { spawnSync } from 'node:child_process'

if (process.argv.length > 2) {
  console.error(
    `Refusé : ${process.argv.slice(2).join(' ')}\n` +
      'Cette commande vide seulement la base locale. Elle n’accepte aucune option.',
  )
  process.exit(1)
}

// shell : nécessaire pour lancer npx sous Windows.
const { status } = spawnSync('npx supabase db reset', { shell: true, stdio: 'inherit' })
process.exit(status ?? 1)
