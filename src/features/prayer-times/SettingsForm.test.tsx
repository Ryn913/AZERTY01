import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { METHODS } from './prayerTimes'
import { SettingsForm } from './SettingsForm'

beforeEach(() => {
  vi.useFakeTimers()
  render(<SettingsForm />)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const field = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name })
const choose = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } })
const message = () => document.querySelector('[aria-live=polite]')?.textContent

test('propose toutes les méthodes de calcul', () => {
  const values = [...field('Méthode de calcul').options].map((option) => option.value)
  expect(values.sort()).toEqual(Object.keys(METHODS).sort())
})

test('confirme l’enregistrement, puis efface le message', () => {
  expect(message()).toBe('')
  choose('Asr', '2')
  expect(message()).toBe('Réglages enregistrés sur cet appareil.')

  act(() => vi.advanceTimersByTime(5000))
  expect(message()).toBe('')
  expect(field('Asr').selectedOptions[0]?.textContent).toBe('+2 min')
})

test('si l’appareil refuse, garde l’ancien choix et laisse le message', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('plein', 'QuotaExceededError')
  })
  choose('Méthode de calcul', 'angle12')

  expect(field('Méthode de calcul').value).toBe('angle18')
  act(() => vi.advanceTimersByTime(60_000))
  expect(message()).toContain('n’ont pas pu être enregistrés')
})
