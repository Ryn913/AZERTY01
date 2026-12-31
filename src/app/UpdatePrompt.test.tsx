import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { RegisterSWOptions } from 'virtual:pwa-register/react'
import { UpdatePrompt } from './UpdatePrompt'

const fake = vi.hoisted(() => ({
  isUpdateReady: false,
  options: undefined as RegisterSWOptions | undefined,
  install: vi.fn(async () => {}),
}))

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options: RegisterSWOptions) => {
    fake.options = options
    return {
      needRefresh: useState(fake.isUpdateReady),
      offlineReady: useState(false),
      updateServiceWorker: fake.install,
    }
  },
}))

beforeEach(() => {
  fake.isUpdateReady = true
  fake.install.mockClear()
})

afterEach(cleanup)

const button = (name: string) => screen.getByRole('button', { name })
const status = () => screen.getByRole('status').textContent

test('ne montre rien quand l’application est à jour', () => {
  fake.isUpdateReady = false
  render(<UpdatePrompt />)
  expect(status()).toBe('')
})

test('installe la nouvelle version seulement après un accord', () => {
  render(<UpdatePrompt />)
  expect(status()).toContain('Nouvelle version disponible')
  expect(fake.install).not.toHaveBeenCalled()

  fireEvent.click(button('Mettre à jour'))
  expect(fake.install).toHaveBeenCalledTimes(1)
})

test('« Plus tard » cache le message et garde la version actuelle', () => {
  render(<UpdatePrompt />)
  fireEvent.click(button('Plus tard'))
  expect(status()).toBe('')
  expect(fake.install).not.toHaveBeenCalled()
})

test('cherche une nouvelle version au retour dans l’application, même hors ligne', () => {
  const update = vi.fn(() => Promise.reject(new TypeError('hors ligne')))
  render(<UpdatePrompt />)
  fake.options?.onRegisteredSW?.('/sw.js', { update } as unknown as ServiceWorkerRegistration)
  expect(update).not.toHaveBeenCalled()

  const visibility = vi.spyOn(document, 'visibilityState', 'get')
  visibility.mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(update).not.toHaveBeenCalled()

  visibility.mockReturnValue('visible')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(update).toHaveBeenCalledTimes(1)
  visibility.mockRestore()
})
