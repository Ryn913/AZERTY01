import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createQueryClient } from '../../lib/queryClient'
import { DailyContentCard } from './DailyContentCard'

const read = vi.hoisted(() => vi.fn<(day: number) => Promise<{ data: unknown }>>())

vi.mock('../../lib/supabase', () => ({
  getSupabase: () => {
    let day = 0
    const query = {
      from: () => query,
      select: () => query,
      eq: (_column: string, value: number) => {
        day = value
        return query
      },
      abortSignal: () => query,
      maybeSingle: () => query,
      throwOnError: () => read(day),
    }
    return query
  },
}))

// Textes fictifs : aucun vrai verset ni hadith dans le dépôt public.
const example = {
  day_number: 3,
  verse_ref: 'EXEMPLE référence',
  verse_text: 'هذا نص تجريبي', // « ceci est un texte d'essai »
  verse_translation: 'EXEMPLE traduction',
  hadith_text: 'EXEMPLE hadith',
  hadith_source: 'EXEMPLE source',
  hadith_grade: 'EXEMPLE degré',
  explanation: 'EXEMPLE explication',
  action: 'EXEMPLE action',
}

beforeEach(() => {
  read.mockReset()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  onlineManager.setOnline(true)
})

/** Chaque appel repart sans mémoire, comme une application rouverte. */
function openDay(day: number) {
  cleanup()
  render(
    <QueryClientProvider client={createQueryClient()}>
      <DailyContentCard day={day} />
    </QueryClientProvider>,
  )
}

const status = () => screen.getByRole('status').textContent

test('affiche toute la fiche du jour demandé, avec la source et le degré', async () => {
  read.mockResolvedValue({ data: example })
  openDay(3)
  expect(status()).toBe('Chargement…')

  await screen.findByText('EXEMPLE traduction')
  expect(read).toHaveBeenCalledWith(3)
  for (const text of ['référence', 'hadith', 'explication', 'action']) {
    expect(screen.getByText(`EXEMPLE ${text}`)).toBeTruthy()
  }
  expect(screen.getByText('Source : EXEMPLE source')).toBeTruthy()
  expect(screen.getByText('Degré : EXEMPLE degré')).toBeTruthy()
  expect(status()).toBe('')
})

test('écrit le verset en arabe, de droite à gauche', async () => {
  read.mockResolvedValue({ data: example })
  openDay(3)

  const verse = await screen.findByText(example.verse_text)
  expect(verse.lang).toBe('ar')
  expect(verse.dir).toBe('rtl')
})

test('dit quand la fiche n’est pas publiée', async () => {
  read.mockResolvedValue({ data: null })
  openDay(3)
  await waitFor(() => expect(status()).toContain('n’est pas disponible pour le moment'))
})

test.each(['hadith_source', 'hadith_grade'])('refuse une fiche sans %s', async (field) => {
  read.mockResolvedValue({ data: { ...example, [field]: ' ' } })
  openDay(3)
  await screen.findByRole('button', { name: 'Réessayer' })
  expect(screen.queryByText('EXEMPLE hadith')).toBeNull()
})

test('en cas de panne, prévient puis affiche la fiche après un nouvel essai', async () => {
  read.mockRejectedValue(new TypeError('Failed to fetch'))
  openDay(3)
  const button = await screen.findByRole('button', { name: 'Réessayer' })
  expect(status()).toContain('Le contenu du jour n’a pas pu être chargé.')
  expect(status()).not.toContain('Failed to fetch')

  read.mockResolvedValue({ data: example })
  fireEvent.click(button)
  await screen.findByText('EXEMPLE hadith')
  expect(status()).toBe('')
})

test('une fiche déjà lue reste visible hors ligne, pas les autres', async () => {
  read.mockResolvedValue({ data: example })
  openDay(3)
  await screen.findByText('EXEMPLE hadith')

  onlineManager.setOnline(false)
  read.mockClear()
  openDay(3)
  expect(screen.getByText('EXEMPLE hadith')).toBeTruthy()
  expect(status()).toBe('')

  openDay(4)
  expect(status()).toContain('Pas de connexion Internet')
  expect(read).not.toHaveBeenCalled()

  read.mockResolvedValue({ data: { ...example, day_number: 4, hadith_text: 'EXEMPLE jour 4' } })
  onlineManager.setOnline(true)
  await screen.findByText('EXEMPLE jour 4')
})

test('une fiche déjà lue reste visible si le serveur ne répond pas', async () => {
  read.mockResolvedValue({ data: example })
  openDay(3)
  await screen.findByText('EXEMPLE hadith')

  read.mockRejectedValue(new TypeError('Failed to fetch'))
  openDay(3)
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(screen.getByText('EXEMPLE hadith')).toBeTruthy()
  expect(status()).toBe('')
})

test('une correction remplace la copie, et une fiche retirée disparaît de l’appareil', async () => {
  read.mockResolvedValue({ data: example })
  openDay(3)
  await screen.findByText('EXEMPLE hadith')

  read.mockResolvedValue({ data: { ...example, hadith_text: 'EXEMPLE corrigé' } })
  openDay(3)
  await screen.findByText('EXEMPLE corrigé')
  expect(screen.queryByText('EXEMPLE hadith')).toBeNull()

  read.mockResolvedValue({ data: null })
  openDay(3)
  await waitFor(() => expect(status()).toContain('n’est pas disponible pour le moment'))

  onlineManager.setOnline(false)
  openDay(3)
  expect(screen.queryByText('EXEMPLE corrigé')).toBeNull()
})
