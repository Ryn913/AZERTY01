import { z } from 'zod'
import { loadStored, removeStored, saveStored } from '../../lib/storage'

const KEY = 'ramadan:invitation'

/** Le jeton créé par la base : 32 chiffres et lettres de a à f. */
const tokenSchema = z.string().regex(/^[0-9a-f]{32}$/)

/** Le jeton est après « # » : le navigateur ne l'envoie jamais au serveur du site. */
export const invitationLink = (token: string) => `${window.location.origin}/rejoindre#${token}`

/** Lit le jeton à la fin de l'adresse, ou `null` s'il n'a pas la bonne forme. */
export const readToken = (hash: string) => tokenSchema.safeParse(hash.slice(1)).data ?? null

/** L'invitation ouverte sur cet appareil, pour la retrouver au retour de Google. */
export const loadInvitation = () => loadStored(KEY, tokenSchema)
export const saveInvitation = (token: string) => saveStored(KEY, token)
export const forgetInvitation = () => removeStored(KEY)
