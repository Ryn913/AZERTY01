// Crée les clés d'envoi des notifications, à coller dans Supabase sous le nom PUSH_KEYS.
// Windows, pour les copier sans les afficher : node scripts/create-push-keys.ts | clip
// À faire une seule fois par base : avec de nouvelles clés, chaque appareil doit être inscrit à nouveau.
import { createPushKeys } from '../supabase/functions/_shared/webPush.ts'

if (process.stdout.isTTY) {
  console.error('Refusé : ces clés sont secrètes. Voir le début de ce fichier pour les copier sans les afficher.')
  process.exit(1)
}
process.stdout.write(await createPushKeys())
