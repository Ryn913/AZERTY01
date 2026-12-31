import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { parseCsv, readContents, toSql } from './contents-file.ts'

const example = readFileSync('scripts/example-contents.csv', 'utf8').replaceAll('\r\n', '\n')
const [header = ''] = example.split('\n')

/** Une ligne complète, avec des cases à changer. Textes fictifs. */
function line(changes: Record<string, string> = {}) {
  const values: Record<string, string> = {
    jour: '3',
    verset_arabe: 'هذا نص تجريبي',
    valide_le: '2026-12-30',
    publie_le: '',
    ...changes,
  }
  return header
    .split(',')
    .map((name) => `"${(values[name] ?? 'EXEMPLE').replaceAll('"', '""')}"`)
    .join(',')
}
const read = (...lines: string[]) => readContents([header, ...lines].join('\n'))

describe('lecture du fichier', () => {
  test('garde les virgules, guillemets et retours à la ligne des cases', () => {
    expect(parseCsv('a,b\r\n"1,5","dit ""oui""\r\nfin "\r\n,\n')).toEqual([
      ['a', 'b'],
      ['1,5', 'dit "oui"\r\nfin '],
      ['', ''],
    ])
  })

  test('lit aussi les points-virgules d’Excel en français', () => {
    expect(parseCsv('a;b\r\n1,5;2')).toEqual([['a', 'b'], ['1,5', '2']])
  })

  test('refuse un guillemet jamais fermé', () => {
    expect(() => parseCsv('a,b\n"1,2')).toThrow('jamais fermé')
  })

  test('l’exemple du dépôt est accepté et clairement fictif', () => {
    const { contents, problems } = readContents(example)
    expect(problems).toEqual([])
    expect(contents.map(({ jour }) => jour)).toEqual([1, 2])
    expect(contents[0]?.explication).toBe(
      'EXEMPLE : premier paragraphe.\n\nEXEMPLE : second paragraphe, avec des "guillemets".',
    )
    expect(contents[0]).toMatchObject({
      valide_le: '2026-12-30T00:00Z',
      publie_le: '2027-02-05T00:00Z',
    })
    for (const { hadith, verset_traduction } of contents) {
      expect(hadith).toContain('EXEMPLE')
      expect(verset_traduction).toContain('EXEMPLE')
    }
  })
})

describe('vérification des fiches', () => {
  test.each([
    'verset_reference',
    'verset_arabe',
    'verset_traduction',
    'hadith',
    'hadith_source',
    'hadith_degre',
    'explication',
    'action',
    'valide_le',
  ])('refuse une fiche sans « %s » et le dit', (name) => {
    expect(read(line({ [name]: '  ' }))).toEqual({
      contents: [],
      problems: [`Ligne 2 (jour 3) : « ${name} » est vide`],
    })
  })

  test('donne tous les problèmes en une fois', () => {
    expect(
      read(
        line({ hadith_source: '', hadith_degre: '' }),
        line({ jour: '31' }),
        line({ jour: '4', verset_arabe: '????', valide_le: '31/02/2026' }),
        line({ jour: '5', valide_le: '2999-01-01', publie_le: 'demain' }),
        line({ jour: '6' }),
        line({ jour: '6' }),
      ).problems,
    ).toEqual([
      'Ligne 2 (jour 3) : « hadith_source » est vide',
      'Ligne 2 (jour 3) : « hadith_degre » est vide',
      'Ligne 3 (jour 31) : « jour » doit être un nombre de 1 à 30',
      'Ligne 4 (jour 4) : « verset_arabe » n’est pas en arabe',
      'Ligne 4 (jour 4) : « valide_le » n’est pas une date (exemples : 20/01/2027 ou 20/01/2027 14:30)',
      'Ligne 5 (jour 5) : « valide_le » est dans le futur',
      'Ligne 5 (jour 5) : « publie_le » n’est pas une date (exemples : 20/01/2027 ou 20/01/2027 14:30)',
      'Ligne 7 (jour 6) : ce jour est déjà dans le fichier',
    ])
  })

  // Avec une heure, un texte peut être corrigé et validé deux fois le même jour.
  test.each([
    ['5/1/2026', '2026-01-05T00:00Z'],
    ['05/01/2026 9:05', '2026-01-05T09:05Z'],
    ['2026-01-05 14:30', '2026-01-05T14:30Z'],
  ])('lit la date « %s »', (value, date) => {
    expect(read(line({ valide_le: value })).contents[0]?.valide_le).toBe(date)
  })

  test('refuse un fichier sans fiche ou sans une colonne', () => {
    expect(read(',,').problems).toEqual(['Le fichier ne contient aucune fiche.'])
    expect(readContents(example.replace('hadith_degre', 'degré')).problems).toEqual([
      'Colonnes absentes : hadith_degre',
    ])
  })

  test('sans date de publication, la fiche est acceptée mais reste cachée', () => {
    const { contents } = read(line())
    expect(contents[0]?.publie_le).toBeNull()
    expect(toSql(contents)).toMatch(/'2026-12-30T00:00Z', null\)/)
  })
})

test('le texte ne peut pas sortir de sa case dans la commande', () => {
  const text = `EXEMPLE'); drop table public.daily_contents; --$$ \\' fin`
  const sql = toSql(read(line({ action: text })).contents)
  expect(sql).toContain(`'${text.replaceAll("'", "''")}'`)
})

test.each([
  ['absent', 'absent.csv', 'Fichier introuvable'],
  ['pas en UTF-8', 'public/icon-192.png', 'CSV UTF-8'],
])('la commande s’arrête avec un message clair : fichier %s', (_name, path, message) => {
  const command = [resolve('scripts/import-contents.ts'), resolve(path)]
  // Dans un autre dossier : la commande efface l'ancien résultat, qui peut être un vrai.
  const { status, stderr } = spawnSync(process.execPath, command, { encoding: 'utf8', cwd: tmpdir() })
  expect(stderr).toContain(message)
  expect(status).toBe(1)
})
