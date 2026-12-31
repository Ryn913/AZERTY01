import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createQueryClient } from '../../lib/queryClient'
import { ReportForm } from './ReportForm'

const send = vi.hoisted(() => vi.fn<(name: string, values: unknown) => Promise<unknown>>())

vi.mock('../../lib/supabase', () => ({
  getSupabase: () => ({
    rpc: (name: string, values: unknown) => {
      const query = { abortSignal: () => query, throwOnError: () => send(name, values) }
      return query
    },
  }),
}))

beforeEach(() => {
  send.mockReset()
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ReportForm day={3} />
    </QueryClientProvider>,
  )
})

afterEach(cleanup)

const field = () => screen.getByLabelText<HTMLTextAreaElement>('Quelle est l’erreur ?')
function submit(text: string) {
  fireEvent.change(field(), { target: { value: text } })
  fireEvent.submit(field())
}

test('envoie le jour et le message, puis remercie', async () => {
  send.mockResolvedValue({})
  submit('  EXEMPLE faute  ')

  const thanks = await screen.findByText('Merci, le signalement est envoyé.')
  expect(send).toHaveBeenCalledWith('report_content', { day_number: 3, message: 'EXEMPLE faute' })
  expect(document.activeElement).toBe(thanks)
})

test('n’envoie pas un message vide', () => {
  submit('   ')
  expect(field().value).toBe('')
  expect(send).not.toHaveBeenCalled()
})

test('n’envoie qu’une fois si on appuie deux fois', async () => {
  send.mockReturnValue(new Promise(() => {}))
  submit('EXEMPLE')
  await screen.findByRole('button', { name: 'Envoi…', hidden: true })
  fireEvent.submit(field())
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1))
})

test.each([
  ['trop d’envois', { code: 'TOO_MANY_REPORTS' }, 'Trop de signalements envoyés.'],
  ['panne', {}, 'Le signalement n’a pas été envoyé.'],
])('en cas d’échec (%s), garde le texte et permet de réessayer', async (_name, details, message) => {
  send.mockRejectedValue(Object.assign(new Error('Failed to fetch'), details))
  submit('EXEMPLE faute')

  await screen.findByText(message, { exact: false })
  expect(screen.queryByText('Failed to fetch', { exact: false })).toBeNull()
  expect(field().value).toBe('EXEMPLE faute')

  send.mockResolvedValue({})
  fireEvent.submit(field())
  await screen.findByText('Merci, le signalement est envoyé.')
})
