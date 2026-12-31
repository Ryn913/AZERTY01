import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createQueryClient } from '../lib/queryClient'
import { ServerStatus } from './ServerStatus'

const read = vi.hoisted(() => vi.fn<() => Promise<unknown>>())

vi.mock('../lib/supabase', () => ({
  getSupabase: () => {
    const query = {
      from: () => query,
      select: () => query,
      limit: () => query,
      abortSignal: () => query,
      throwOnError: read,
    }
    return query
  },
}))

beforeEach(() => {
  read.mockReset()
})

afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
})

function renderStatus() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ServerStatus />
    </QueryClientProvider>,
  )
}

const status = () => screen.getByRole('status').textContent
const retryButton = () => screen.findByRole('button', { name: 'Réessayer' })

test('ne montre rien pendant la lecture, ni quand la base répond', async () => {
  let answer: (value: unknown) => void = () => {}
  read.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  renderStatus()
  await waitFor(() => expect(read).toHaveBeenCalledTimes(1))
  expect(status()).toBe('')

  answer({ data: [] })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(status()).toBe('')
})

test('prévient si la base ne répond pas, puis disparaît quand elle revient', async () => {
  read.mockRejectedValue(new TypeError('Failed to fetch'))
  renderStatus()
  const button = await retryButton()
  expect(status()).toContain('Notre serveur ne répond pas')
  expect(status()).toContain('Les horaires restent disponibles')
  expect(status()).not.toContain('Failed to fetch')

  read.mockResolvedValue({ data: [] })
  fireEvent.click(button)
  await waitFor(() => expect(status()).toBe(''))
})

test('garde le message et le bouton pendant un nouvel essai, sans en lancer deux', async () => {
  read.mockRejectedValue(new TypeError('Failed to fetch'))
  renderStatus()
  const button = await retryButton()
  button.focus()

  let fail: (error: Error) => void = () => {}
  read.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)))
  fireEvent.click(button)
  await waitFor(() => expect(button.textContent).toBe('Nouvel essai…'))
  fireEvent.click(button)
  expect(read).toHaveBeenCalledTimes(2)
  expect(document.activeElement).toBe(button)

  fail(new TypeError('Failed to fetch'))
  await waitFor(() => expect(button.textContent).toBe('Réessayer'))
  expect(document.activeElement).toBe(button)
})

test('hors ligne, ne lit pas la base et n’affiche pas de panne', async () => {
  onlineManager.setOnline(false)
  renderStatus()
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(read).not.toHaveBeenCalled()
  expect(status()).toBe('')

  read.mockResolvedValue({ data: [] })
  onlineManager.setOnline(true)
  await waitFor(() => expect(read).toHaveBeenCalledTimes(1))
})
