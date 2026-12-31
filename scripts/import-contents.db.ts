// Essaie l'import dans la base locale, avec des textes fictifs. Lancé par npm run test:db.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { toSql, type Content } from './contents-file.ts'

const folder = mkdtempSync(join(tmpdir(), 'import-'))
const file = join(folder, 'import.sql')

/** Sans « --remote », Supabase parle seulement à la base locale. */
function run(sql: string) {
  writeFileSync(file, sql)
  const { status, stdout, stderr } = spawnSync(`npx supabase db query --file "${file}"`, {
    shell: true, // nécessaire pour lancer npx sous Windows
    encoding: 'utf8',
  })
  return { isDone: status === 0, output: stdout + stderr }
}
function succeeds(sql: string) {
  const { isDone, output } = run(sql)
  assert.ok(isDone, output)
}
function fails(sql: string, message: string) {
  const { isDone, output } = run(sql)
  assert.ok(!isDone, 'La base aurait dû refuser')
  assert.ok(output.includes(message), output)
}

/** La base compare elle-même, avec un texte codé en base 64 que rien ne peut abîmer. */
function assertSaved(content: Content) {
  const same = (column: string, value: string) =>
    `${column} = convert_from(decode('${Buffer.from(value).toString('base64')}', 'base64'), 'UTF8')`
  succeeds(`do $$ begin
    if not exists (
      select from public.daily_contents where day_number = ${content.jour}
        and ${same('verse_text', content.verset_arabe)}
        and ${same('explanation', content.explication)}
        and validated_at = '${content.valide_le}'
        and published_at is not distinct from ${content.publie_le ? `'${content.publie_le}'::timestamptz` : 'null'}
    ) then raise exception 'Fiche ${content.jour} différente'; end if;
  end $$;`)
}

const example: Content = {
  jour: 29,
  verset_reference: 'EXEMPLE',
  verset_arabe: ' هَٰذَا نَصٌّ تَجْرِيبِيٌّ ',
  verset_traduction: 'EXEMPLE',
  hadith: 'EXEMPLE',
  hadith_source: 'EXEMPLE',
  hadith_degre: 'EXEMPLE',
  explication: "EXEMPLE : l'apostrophe ''double'', \\n, $$ et %\r\nfin de ligne  ",
  action: 'EXEMPLE',
  valide_le: '2026-12-30T00:00Z',
  publie_le: '2027-02-05T00:00Z',
}
const draft: Content = { ...example, jour: 30, publie_le: null }

after(() => {
  run('delete from public.daily_contents where day_number in (29, 30);')
  rmSync(folder, { recursive: true })
})

test('les textes enregistrés sont identiques au fichier, même au second import', () => {
  for (let n = 0; n < 2; n++) {
    succeeds(toSql([example, draft]))
    assertSaved(example)
    assertSaved(draft)
  }
})

test('un texte corrigé demande une nouvelle date de validation', () => {
  const corrected = { ...example, explication: 'EXEMPLE corrigé' }
  fails(toSql([corrected, draft]), 'nouvelle date de validation')
  assertSaved(example)

  const validated = { ...corrected, valide_le: '2026-12-30T14:30Z' }
  succeeds(toSql([validated, draft]))
  assertSaved(validated)
})

test('un texte abîmé en route annule tout l’import', () => {
  const next = { ...example, valide_le: '2026-12-31T00:00Z', explication: 'EXEMPLE suivant' }
  succeeds(toSql([next, draft]))
  const damaged = toSql([{ ...next, explication: 'EXEMPLE reçu' }, draft])
    .replace('EXEMPLE reçu', 'EXEMPLE recu')
    .replace("'2026-12-31T00:00Z'", "'2027-01-01T00:00Z'")
  fails(damaged, 'différents du fichier relu')
  assertSaved(next)
})
