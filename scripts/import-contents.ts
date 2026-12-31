// Prépare l'import des fiches relues. Utilisation : npm run contents:prepare
// Lit contenus/fiches.csv et crée contenus/import.sql. Git ignore ce dossier : le dépôt est public.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { readContents, toSql } from './contents-file.ts'

const SOURCE = process.argv[2] ?? 'contenus/fiches.csv'
const RESULT = 'contenus/import.sql'

function stop(...lines: string[]): never {
  console.error(lines.join('\n'))
  process.exit(1)
}

function readSource() {
  let bytes: Buffer
  try {
    bytes = readFileSync(SOURCE)
  } catch {
    stop(`Fichier introuvable : ${SOURCE}`, 'Modèle à suivre : scripts/example-contents.csv')
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    stop('Les accents et l’arabe sont abîmés : enregistrer le fichier au format « CSV UTF-8 ».')
  }
}

// Un ancien fichier ne doit pas être importé par erreur après un refus.
rmSync(RESULT, { force: true })
const { contents, problems } = readContents(readSource())
if (problems.length) stop('Import refusé, rien n’a été créé.', ...problems.map((problem) => `- ${problem}`))

mkdirSync('contenus', { recursive: true })
writeFileSync(RESULT, toSql(contents))

const list = (days: number[]) => days.join(', ')
const absent = Array.from({ length: 30 }, (_, index) => index + 1).filter(
  (day) => !contents.some(({ jour }) => jour === day),
)
const hidden = contents.filter(({ publie_le }) => !publie_le).map(({ jour }) => jour)
console.log(`${contents.length} fiche(s) prête(s) dans ${RESULT}`)
if (absent.length) console.log(`Attention, jours absents du fichier : ${list(absent)}`)
if (hidden.length) console.log(`Attention, sans date de publication, donc cachées : ${list(hidden)}`)
console.log('À faire : copier tout ce fichier dans « SQL Editor » sur le site de Supabase, puis « Run ».')
