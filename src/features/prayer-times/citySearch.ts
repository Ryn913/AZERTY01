import { citySchema, type City } from './city'

export type SearchableCity = {
  city: City
  /** Pour chaque nom, le texte à partir de chaque mot : « saintdenis », puis « denis ». */
  keys: string[][]
}

// Lettres que la décomposition Unicode ne change pas.
const SPECIAL_LETTERS: Record<string, string> = {
  œ: 'oe',
  æ: 'ae',
  ß: 'ss',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ı: 'i',
}

function toWords(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[œæßøłđı]/g, (letter) => SPECIAL_LETTERS[letter] ?? letter)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

function toKeys(name: string) {
  const words = toWords(name)
  return words.map((_, index) => words.slice(index).join(''))
}

/** Lit `cities.txt`, créé par `scripts/build-cities.ts`. */
export function parseCities(text: string): SearchableCity[] {
  return text
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [name = '', country = '', region, latitude, longitude, timeZone = '', otherName] =
        line.split('\t')
      const city: City = {
        name,
        country,
        latitude: Number(latitude),
        longitude: Number(longitude),
        timeZone,
      }
      if (region) city.region = region
      return { city, keys: otherName ? [toKeys(name), toKeys(otherName)] : [toKeys(name)] }
    })
}

/** Refuse un fichier qui n'est pas la liste, par exemple une page d'erreur du serveur. */
export function assertCities(cities: SearchableCity[]) {
  citySchema.parse(cities[0]?.city)
}

const NO_MATCH = 3

// 0 : nom exact, 1 : début du nom, 2 : début d'un autre mot du nom.
function rank({ keys }: SearchableCity, search: string) {
  let best = NO_MATCH
  for (const [fullName, ...otherWords] of keys) {
    if (fullName === search) return 0
    if (fullName?.startsWith(search)) best = 1
    else if (best > 2 && otherWords.some((key) => key.startsWith(search))) best = 2
  }
  return best
}

export const MIN_SEARCH_LENGTH = 2

/** Cherche sans tenir compte des accents, des majuscules, des tirets et des espaces. */
export function searchCities(cities: SearchableCity[], query: string): City[] {
  const search = toWords(query).join('')
  if (search.length < MIN_SEARCH_LENGTH) return []

  return cities
    .map((item) => ({ city: item.city, rank: rank(item, search) }))
    .filter((match) => match.rank < NO_MATCH)
    .sort((a, b) => a.rank - b.rank) // le tri garde l'ordre de la liste à rang égal
    .map((match) => match.city)
}
