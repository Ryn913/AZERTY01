import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { App } from './App'

test("affiche le nom de l'application", () => {
  render(<App />)

  const title = screen.getByRole('heading', { level: 1 })
  expect(title.textContent).toBe('Ramadan en famille')
})
