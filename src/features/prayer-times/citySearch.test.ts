import { describe, expect, test } from 'vitest'
import citiesText from './cities.txt?raw'
import { cityDetails, citySchema } from './city'
import { assertCities, parseCities, searchCities } from './citySearch'

const cities = parseCities(citiesText)
const names = (query: string) => searchCities(cities, query).map((city) => city.name)
const first = (query: string) => {
  const city = searchCities(cities, query)[0]
  return city && [city.name, city.region, city.country]
}

describe('recherche', () => {
  test.each([
    ['saint-étienne', ['Saint-Étienne', '42', 'FR']],
    ['SAINT ETIENNE', ['Saint-Étienne', '42', 'FR']],
    ['  saintetienne ', ['Saint-Étienne', '42', 'FR']],
    ['evry', ['Évry', '91', 'FR']],
    ['ÉVRY', ['Évry', '91', 'FR']],
    ['marrakech', ['Marrakech', undefined, 'MA']],
    ['fes', ['Fès', undefined, 'MA']],
    ['bejaia', ['Béjaïa', undefined, 'DZ']],
    ['diyarbakir', ['Diyarbakır', undefined, 'TR']],
  ])('« %s » trouve la bonne ville', (query, expected) => {
    expect(first(query)).toEqual(expected)
  })

  test.each([
    ['st denis', 'Saint-Denis'],
    ['St-Étienne', 'Saint-Étienne'],
    ['st. malo', 'Saint-Malo'],
    ['ste marie', 'Sainte-Marie'],
    ['STE GENEVIEVE', 'Sainte-Geneviève-des-Bois'],
    ['bourg st m', 'Bourg-Saint-Maurice'],
  ])('« %s » trouve %s', (query, expected) => {
    expect(names(query)[0]).toBe(expected)
  })

  test('les villes qui s’écrivent vraiment « St » restent trouvées', () => {
    expect(names('st helens')).toEqual(['St Helens'])
    expect(names('st albans')).toEqual(['St Albans'])
    expect(names('st louis')).toEqual(expect.arrayContaining(['St. Louis', 'Saint-Louis']))
  })

  test('« st » seul reste le début d’un nom', () => {
    expect(names('st')).toContain('Strasbourg')
    expect(names('st').filter((name) => name.startsWith('Saint'))).toEqual([])
    expect(names('ste').filter((name) => name.startsWith('Sainte'))).toEqual([])
  })

  test('accepte les accents écrits en deux caractères, comme sur certains claviers', () => {
    expect(first('Évry'.normalize('NFD'))).toEqual(['Évry', '91', 'FR'])
  })

  test('trouve une ville par un mot au milieu de son nom', () => {
    expect(names('mecque')).toContain('La Mecque')
  })

  test('trouve une ville par son autre nom', () => {
    expect(first('Brussels')).toEqual(['Bruxelles', undefined, 'BE'])
    expect(first('Makkah')).toEqual(['La Mecque', undefined, 'SA'])
  })

  test('place le nom exact avant les noms plus longs', () => {
    expect(names('pau')[0]).toBe('Pau')
  })

  test('distingue les villes du même nom', () => {
    const places = searchCities(cities, 'saint-denis')
      .filter((city) => city.name === 'Saint-Denis')
      .map((city) => [city.region, city.country])
    expect(places).toEqual(expect.arrayContaining([['93', 'FR'], [undefined, 'RE']]))
  })

  test('ne donne rien pour une ville inconnue ou une recherche trop courte', () => {
    expect(names('xyzville')).toEqual([])
    expect(names('p')).toEqual([])
    expect(names(' - ')).toEqual([])
    expect(names('')).toEqual([])
  })
})

describe('liste des villes', () => {
  test('chaque ville est valide, avec un fuseau horaire connu', () => {
    expect(cities.length).toBeGreaterThan(15_000)
    const invalid = cities.filter(({ city }) => !citySchema.safeParse(city).success)
    expect(invalid).toEqual([])
    const zones = new Set(cities.map(({ city }) => city.timeZone))
    for (const timeZone of zones) {
      expect(() => new Intl.DateTimeFormat('fr', { timeZone })).not.toThrow()
    }
  })

  test('deux villes ne s’affichent jamais de la même façon', () => {
    const labels = cities.map(({ city }) => city.name + cityDetails(city))
    const seen = new Set<string>()
    const duplicates = labels.filter((label) => seen.size === seen.add(label).size)
    expect(duplicates).toEqual([])
  })

  test('n’affiche pas le pays quand le sujet est sensible', () => {
    const label = (query: string) =>
      searchCities(cities, query)
        .slice(0, 1)
        .map((city) => city.name + cityDetails(city))
    expect(label('jerusalem')).toEqual(['Jérusalem'])
    expect(label('laayoune')).toEqual(['Laayoune'])
    expect(label('alger')).toEqual(['Alger, Algérie'])

    const shown = cities.map(({ city }) => city.name + cityDetails(city))
    expect(shown.filter((text) => /isra[eë]l|sahara occidental/i.test(text))).toEqual([])
  })

  test('refuse un fichier qui n’est pas la liste', () => {
    expect(() => assertCities(parseCities('<!doctype html>\n<html></html>'))).toThrow()
    expect(() => assertCities(parseCities(''))).toThrow()
  })
})
