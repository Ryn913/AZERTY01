import { expect, test } from 'vitest'
import { isInAppBrowser } from './inAppBrowser'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 7'
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.0.0 Mobile Safari/537.36'

test.each([
  ['Instagram, iPhone', `${IPHONE} Mobile/15E148 Instagram 385.0.0.0 (iPhone15,2; iOS 18_5; fr_FR)`],
  ['Instagram, Android', `${ANDROID} Build/BP1A; wv) ${CHROME} Instagram 385.0.0.0 Android`],
  ['TikTok, iPhone', `${IPHONE} Mobile/15E148 musical_ly_40.1.0 JsSdk/2.0 BytedanceWebview/d8a21c6`],
  ['TikTok, Android', `${ANDROID} Build/BP1A; wv) ${CHROME} trill_400103 BytedanceWebview/d8a21c6`],
  ['Facebook, iPhone', `${IPHONE} Mobile/15E148 [FBAN/FBIOS;FBAV/510.0.0;FBLC/fr_FR]`],
])('%s : navigateur intégré', (_name, userAgent) => {
  expect(isInAppBrowser(userAgent)).toBe(true)
})

test.each([
  ['Safari, iPhone', `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`],
  ['Chrome, iPhone', `${IPHONE} CriOS/138.0.0.0 Mobile/15E148 Safari/604.1`],
  ['application installée, iPhone', `${IPHONE} Mobile/15E148`],
  ['Chrome ou application installée, Android', `${ANDROID}) ${CHROME.replace('Version/4.0 ', '')}`],
])('%s : vrai navigateur', (_name, userAgent) => {
  expect(isInAppBrowser(userAgent)).toBe(false)
})
