// Chargé à part avec le client Supabase : les autres écrans n'attendent pas ce fichier.
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { withMaxWait } from '../../lib/queryClient'
import { unsubscribe } from '../../lib/pushSubscription'
import { getSupabase } from '../../lib/supabase'

export type Account = { id: string; email: string }

/**
 * Donne le compte connecté sur cet appareil, ou `null`. Termine aussi la connexion
 * si l'adresse contient le code donné par Google.
 * Échoue si l'accès a expiré et que le serveur ne répond pas : la personne est peut-être encore connectée.
 */
export async function readAccount(url: string): Promise<Account | null> {
  const code = new URL(url).searchParams.get('code')
  const { data, error } = await withMaxWait(async () => {
    const { auth } = getSupabase()
    // Un code refusé ou déjà utilisé ne change rien : le compte est lu juste après.
    if (code) await auth.exchangeCodeForSession(code)
    return auth.getSession()
  })
  if (isAuthRetryableFetchError(error)) throw error
  return data.session && { id: data.session.user.id, email: data.session.user.email ?? '' }
}

/** Quitte l'application pour la page de Google, qui revient ensuite à l'écran Réglages. */
export async function signInWithGoogle() {
  // Sans cela, le navigateur remplacerait l'application par sa page d'erreur.
  if (!navigator.onLine) throw new Error('Hors ligne')
  const { error } = await getSupabase().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/reglages` },
  })
  if (error) throw error
}

/** Déconnecte cet appareil seulement, même hors ligne : la session est d'abord effacée ici. */
export async function signOut() {
  // La personne suivante ne doit pas recevoir ses notifications.
  await unsubscribe().catch(() => {
    // Ne doit jamais empêcher la déconnexion.
  })
  await getSupabase().auth.signOut({ scope: 'local' })
}
