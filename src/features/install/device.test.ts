import { expect, test } from 'vitest'
import { readDevice } from './device'

const iphone = (version: string, end: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS ${version} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${end}`
const safari = (version: string) => `Version/${version} Mobile/15E148 Safari/604.1`
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const android = (end: string) =>
  `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) ${end}`

test.each([
  ['Safari, iOS 26 (version bloquée à 18)', iphone('18_7', safari('26.2')), 'safari', undefined],
  ['Safari, iOS 16.4 : juste assez récent', iphone('16_4', safari('16.4')), 'safari', undefined],
  ['Safari, iOS 16.3 : juste trop ancien', iphone('16_3_1', safari('16.3')), 'safari', '16.3'],
  ['Safari, iOS 15.8', iphone('15_8_2', safari('15.6.6')), 'safari', '15.8'],
  ['Chrome, iOS 26', iphone('26_0_0', 'CriOS/142.0.0.0 Mobile/15E148 Safari/604.1'), 'chrome', undefined],
  ['Chrome, iOS 15', iphone('15_8', 'CriOS/126.0.0.0 Mobile/15E148 Safari/604.1'), 'other', '15.8'],
  ['Firefox', iphone('18_7', 'FxiOS/145.0 Mobile/15E148 Safari/605.1.15'), 'other', undefined],
  ['application Google', iphone('18_7', 'GSA/390.0 Mobile/15E148 Safari/604.1'), 'other', undefined],
  ['Instagram', iphone('18_7', 'Mobile/15E148 Instagram 385.0.0.0'), 'other', undefined],
  ['application installée', iphone('18_7', 'Mobile/15E148'), 'safari', undefined],
])('iPhone, %s', (_name, userAgent, browser, oldVersion) => {
  expect(readDevice(userAgent, 5)).toEqual({ kind: 'iphone', browser, oldVersion })
})

test('un iPad se présente comme un Mac, mais son écran est tactile', () => {
  expect(readDevice(`${MAC} Version/26.1 Safari/605.1.15`, 5)).toEqual({ kind: 'ipad', browser: 'safari' })
  expect(readDevice(`${MAC} Version/15.6 Safari/605.1.15`, 5).oldVersion).toBe('15.6')
  expect(readDevice(`${MAC} Version/15.6 Safari/605.1.15`, 0)).toEqual({ kind: 'computer', browser: 'other' })
})

test.each([
  ['Chrome', 'Chrome/142.0.0.0 Mobile Safari/537.36', 'chrome'],
  ['navigateur de Samsung', 'SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36', 'other'],
  ['Edge', 'Chrome/142.0.0.0 Mobile Safari/537.36 EdgA/142.0.0.0', 'other'],
])('Android, %s', (_name, end, browser) => {
  expect(readDevice(android(end), 5)).toEqual({ kind: 'android', browser })
})

test('Android, Firefox et Instagram : il faut ouvrir Chrome', () => {
  const firefox = 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0'
  const instagram =
    'Mozilla/5.0 (Linux; Android 15; Pixel 7 Build/BP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.0.0 Mobile Safari/537.36 Instagram 385.0.0.0 Android'
  for (const userAgent of [firefox, instagram]) {
    expect(readDevice(userAgent, 5)).toEqual({ kind: 'android', browser: 'other' })
  }
})

test('un ordinateur', () => {
  const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142.0.0.0 Safari/537.36'
  expect(readDevice(windows, 10).kind).toBe('computer')
})
