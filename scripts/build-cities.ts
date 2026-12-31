// Prépare la liste des villes de l'application à partir du fichier GeoNames « cities5000.txt ».
// Fichier à télécharger : https://download.geonames.org/export/dump/cities5000.zip (licence CC BY 4.0)
// Utilisation : node scripts/build-cities.ts chemin/vers/cities5000.txt
import { readFileSync, writeFileSync } from 'node:fs'

const OUTPUT = new URL('../src/features/prayer-times/cities.txt', import.meta.url)

// Pays francophones : villes dès 5 000 habitants. Ailleurs : dès 50 000, plus les capitales.
const FRENCH_SPEAKING = new Set(
  (
    'FR BE CH LU MC CA RE YT GP MQ GF PM BL MF NC PF WF ' +
    'MA DZ TN SN ML CI GN MR NE TD DJ KM BF BJ TG CM GA CG CD CF BI RW MG'
  ).split(' '),
)

// Quartiers, lieux abandonnés, détruits ou historiques.
const EXCLUDED_TYPES = new Set(['PPLX', 'PPLQ', 'PPLW', 'PPLH', 'PPLCH', 'PPLA5'])
const DISTRICT_NAME = /^(Paris|Lyon|Marseille) \d|\(Kreis/

// Noms français à afficher. Le script vérifie que chacun existe déjà dans GeoNames.
const FRENCH_NAMES: Record<string, Record<string, string>> = {
  BE: {
    Brussels: 'Bruxelles', Antwerp: 'Anvers', Gent: 'Gand', Brugge: 'Bruges', Leuven: 'Louvain',
    Aalst: 'Alost', Mechelen: 'Malines', Kortrijk: 'Courtrai', Ostend: 'Ostende',
    Roeselare: 'Roulers', Dendermonde: 'Termonde',
    Vilvoorde: 'Vilvorde', Ieper: 'Ypres', Halle: 'Hal', Lier: 'Lierre', Menen: 'Menin',
    Oudenaarde: 'Audenarde', Tienen: 'Tirlemont', Geraardsbergen: 'Grammont',
    Tongeren: 'Tongres', 'Sint-Truiden': 'Saint-Trond',
  },
  CH: {
    Zürich: 'Zurich', Geneva: 'Genève', Basel: 'Bâle', Bern: 'Berne', Winterthur: 'Winterthour',
    Luzern: 'Lucerne', 'Sankt Gallen': 'Saint-Gall', Thun: 'Thoune', 'Biel/Bienne': 'Bienne',
    Bellinzona: 'Bellinzone', Schaffhausen: 'Schaffhouse', Chur: 'Coire', Sitten: 'Sion',
    Zug: 'Zoug', Solothurn: 'Soleure', 'Martigny-Ville': 'Martigny',
  },
  MA: {
    Fes: 'Fès', Tangier: 'Tanger', Marrakesh: 'Marrakech', Meknes: 'Meknès', Kenitra: 'Kénitra',
    'Beni Mellal': 'Béni Mellal', 'Al Fqih Ben Çalah': 'Fquih Ben Salah',
  },
  DZ: { Algiers: 'Alger', 'Sidi Bel Abbes': 'Sidi Bel Abbès' },
  TN: {
    Sukrah: 'La Soukra', Aryanah: 'Ariana', 'Sīdī Ḥusayn': 'Sidi Husayn', Rawad: 'Raoued',
    Medenine: 'Médenine', 'El Kef': 'Le Kef', 'Ar Rudayyif': 'Redeyef',
  },
  IT: {
    Palermo: 'Palerme', Genoa: 'Gênes', Bologna: 'Bologne',
    Verona: 'Vérone', Messina: 'Messine', Padua: 'Padoue', Taranto: 'Tarente', Parma: 'Parme',
    Modena: 'Modène', Venice: 'Venise', Livorno: 'Livourne', Catania: 'Catane',
  },
  ES: {
    Barcelona: 'Barcelone', Valencia: 'Valence', Zaragoza: 'Saragosse', Sevilla: 'Séville',
    Málaga: 'Malaga', Murcia: 'Murcie', Córdoba: 'Cordoue', Granada: 'Grenade',
    Cartagena: 'Carthagène', Pamplona: 'Pampelune', 'A Coruña': 'La Corogne',
    'Donostia / San Sebastián': 'Saint-Sébastien', 'Gasteiz / Vitoria': 'Vitoria',
  },
  DE: {
    Hamburg: 'Hambourg', Köln: 'Cologne', 'Frankfurt am Main': 'Francfort', Dresden: 'Dresde',
    Bremen: 'Brême', Hannover: 'Hanovre', Duisburg: 'Duisbourg', Augsburg: 'Augsbourg',
    Aachen: 'Aix-la-Chapelle', Mainz: 'Mayence', Magdeburg: 'Magdebourg', Freiburg: 'Fribourg-en-Brisgau',
    Saarbrücken: 'Sarrebruck', Trier: 'Trèves', Regensburg: 'Ratisbonne',
  },
  GB: { London: 'Londres', Edinburgh: 'Édimbourg' },
  NL: { 'The Hague': 'La Haye', Groningen: 'Groningue', Nijmegen: 'Nimègue' },
  PT: { Lisbon: 'Lisbonne' },
  AT: { Vienna: 'Vienne', Salzburg: 'Salzbourg' },
  DK: { Copenhagen: 'Copenhague' },
  PL: { Warsaw: 'Varsovie', Kraków: 'Cracovie' },
  RU: { Moscow: 'Moscou', 'Saint Petersburg': 'Saint-Pétersbourg' },
  UA: { Kyiv: 'Kiev' },
  RO: { Bucharest: 'Bucarest' },
  GR: { Athens: 'Athènes', Thessaloníki: 'Thessalonique' },
  CY: { Nicosia: 'Nicosie' },
  MT: { Valletta: 'La Valette' },
  VA: { 'Vatican City': 'Vatican' },
  AD: { 'Andorra la Vella': 'Andorre-la-Vieille' },
  EG: {
    Cairo: 'Le Caire', Alexandria: 'Alexandrie', Giza: 'Gizeh', 'Port Said': 'Port-Saïd',
    'Al Mansurah': 'Mansourah', Assiut: 'Assiout', Luxor: 'Louxor', Aswān: 'Assouan',
    Damietta: 'Damiette', Rosetta: 'Rosette', Ismailia: 'Ismaïlia',
  },
  SA: {
    Makkah: 'La Mecque', Madinah: 'Médine', Jeddah: 'Djeddah', Riyadh: 'Riyad',
    "Ta’if": 'Taëf', Tabuk: 'Tabouk',
  },
  PS: { Hebron: 'Hébron', Nablus: 'Naplouse' },
  IL: { Jerusalem: 'Jérusalem', Haifa: 'Haïfa' },
  LB: { Beirut: 'Beyrouth', Sidon: 'Saïda', Tyre: 'Tyr' },
  SY: { Damascus: 'Damas', Aleppo: 'Alep', Latakia: 'Lattaquié', 'Ar Raqqah': 'Raqqa', 'Ḩamāh': 'Hama' },
  IQ: { Baghdad: 'Bagdad', Mosul: 'Mossoul', Basrah: 'Bassorah', Kirkuk: 'Kirkouk' },
  IR: { Tehran: 'Téhéran', Isfahan: 'Ispahan' },
  OM: { Muscat: 'Mascate' },
  KW: { 'Kuwait City': 'Koweït' },
  AE: { Dubai: 'Dubaï', 'Abu Dhabi': 'Abou Dabi' },
  AF: { Kabul: 'Kaboul' },
  LY: { Misratah: 'Misrata' },
  SO: { Mogadishu: 'Mogadiscio' },
  ET: { 'Addis Ababa': 'Addis-Abeba' },
  ZA: { 'Cape Town': 'Le Cap' },
  TR: { İzmir: 'Izmir' },
  UZ: { Tashkent: 'Tachkent', Samarkand: 'Samarcande' },
  GE: { Tbilisi: 'Tbilissi' },
  AM: { Yerevan: 'Erevan' },
  AZ: { Baku: 'Bakou' },
  BD: { Dhaka: 'Dacca' },
  CN: { Beijing: 'Pékin' },
  KR: { Seoul: 'Séoul' },
  SG: { Singapore: 'Singapour' },
  NP: { Kathmandu: 'Katmandou' },
  VN: { 'Ho Chi Minh City': 'Hô Chi Minh Ville', Hanoi: 'Hanoï' },
  PH: { Manila: 'Manille' },
  US: { 'New York City': 'New York', Philadelphia: 'Philadelphie', 'New Orleans': 'La Nouvelle-Orléans' },
  MX: { 'Mexico City': 'Mexico' },
  CU: { Havana: 'La Havane' },
  DO: { 'Santo Domingo': 'Saint Domingue' },
}

type Row = {
  name: string
  alternateNames: string[]
  latitude: number
  longitude: number
  type: string
  country: string
  admin1: string
  admin2: string
  population: number
  timeZone: string
}

function parseRow(line: string): Row {
  const cells = line.split('\t')
  const cell = (index: number) => {
    const value = cells[index]
    if (value === undefined) throw new Error(`Ligne GeoNames incomplète : ${line.slice(0, 80)}`)
    return value
  }
  return {
    name: cell(1),
    alternateNames: cell(3).split(','),
    latitude: Number(cell(4)),
    longitude: Number(cell(5)),
    type: cell(7),
    country: cell(8),
    admin1: cell(10),
    admin2: cell(11),
    population: Number(cell(14)),
    timeZone: cell(17),
  }
}

function isKept(row: Row) {
  if (EXCLUDED_TYPES.has(row.type) || DISTRICT_NAME.test(row.name)) return false
  const minimum = FRENCH_SPEAKING.has(row.country) ? 5_000 : 50_000
  return row.type === 'PPLC' || row.population >= minimum
}

// Département, canton ou État : seulement là où le code est connu du public.
function regionOf(row: Row) {
  if (row.country === 'FR') return row.admin2
  if (row.country === 'CH' || row.country === 'US') return row.admin1
  return ''
}

// Les villes de France remontent dans les résultats, sans cacher les très grandes villes.
const weight = (row: Row) => row.population * (row.country === 'FR' ? 10 : 1)

const input = process.argv[2]
if (!input) throw new Error('Indiquer le chemin du fichier cities5000.txt')

const rows = readFileSync(input, 'utf8')
  .split(/\r?\n/)
  .filter(Boolean)
  .map(parseRow)
  .filter(isKept)
  .sort((a, b) => weight(b) - weight(a))

const unusedNames = new Set(
  Object.entries(FRENCH_NAMES).flatMap(([country, names]) =>
    Object.keys(names).map((name) => `${country} ${name}`),
  ),
)
const unknownNames: string[] = []
const sharedNames: string[] = []
const seen = new Set<string>()
const seenLabels = new Set<string>()
const lines: string[] = []

for (const row of rows) {
  const region = regionOf(row)
  // Deux villes impossibles à distinguer à l'écran : on garde la plus peuplée.
  const key = [row.country, region, row.name].join('|')
  if (seen.has(key)) continue
  seen.add(key)

  const frenchName = FRENCH_NAMES[row.country]?.[row.name]
  if (frenchName) {
    unusedNames.delete(`${row.country} ${row.name}`)
    if (frenchName !== row.name && !row.alternateNames.includes(frenchName)) {
      unknownNames.push(`${row.country} ${row.name} → ${frenchName}`)
    }
  }
  const name = frenchName ?? row.name
  const label = [row.country, region, name].join('|')
  if (seenLabels.has(label)) sharedNames.push(label)
  seenLabels.add(label)
  lines.push(
    [
      name,
      row.country,
      region,
      // Deux décimales : environ 1 km, soit moins de 5 secondes sur les horaires.
      row.latitude.toFixed(2),
      row.longitude.toFixed(2),
      row.timeZone,
      name === row.name ? '' : row.name,
    ].join('\t'),
  )
}

if (unusedNames.size > 0 || unknownNames.length > 0 || sharedNames.length > 0) {
  throw new Error(
    `Noms français à corriger.\nVille absente : ${[...unusedNames].join(', ')}\n` +
      `Nom absent de GeoNames : ${unknownNames.join(', ')}\n` +
      `Nom déjà pris par une autre ville : ${sharedNames.join(', ')}`,
  )
}

writeFileSync(OUTPUT, lines.join('\n') + '\n')
console.log(`${lines.length} villes écrites.`)
