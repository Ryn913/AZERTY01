export const UNITS = ['juz', 'pages']

/** Écrit une quantité avec son unité : « 1 page », « 12 pages », « 3 juz ». Ils restent sur la même ligne. */
export const formatAmount = (amount: number, unit: string) =>
  `${amount}\u00a0${unit === 'pages' && amount < 2 ? 'page' : unit}`
