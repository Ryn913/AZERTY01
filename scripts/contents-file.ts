import { createHash } from 'node:crypto'
import { z } from 'zod'

/** Colonnes du fichier et colonnes de la table `daily_contents`. */
const COLUMNS = {
  jour: 'day_number',
  verset_reference: 'verse_ref',
  verset_arabe: 'verse_text',
  verset_traduction: 'verse_translation',
  hadith: 'hadith_text',
  hadith_source: 'hadith_source',
  hadith_degre: 'hadith_grade',
  explication: 'explanation',
  action: 'action',
  valide_le: 'validated_at',
  publie_le: 'published_at',
} as const

const NAMES = Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]

/** Lit un fichier CSV d'Excel (;) ou de Google Sheets (,). Le texte des cases n'est jamais modifié. */
export function parseCsv(file: string): string[][] {
  const separator = /^[^\n]*;/.test(file) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let isQuoted = false
  const endCell = () => {
    row.push(cell)
    cell = ''
  }
  const endRow = () => {
    endCell()
    rows.push(row)
    row = []
  }

  for (let i = 0; i < file.length; i++) {
    const char = file[i]
    if (isQuoted) {
      if (char !== '"') cell += char
      else if (file[i + 1] === '"') cell += file[i++]
      else isQuoted = false
    } else if (char === '"' && cell === '') isQuoted = true
    else if (char === separator) endCell()
    else if (char === '\n') endRow()
    else if (char !== '\r' || file[i + 1] !== '\n') cell += char
  }
  if (isQuoted) throw new Error('Un guillemet ouvert n’est jamais fermé : exporter le fichier à nouveau.')
  if (cell || row.length) endRow()
  return rows
}

/** Lit « 20/01/2027 » ou « 2027-01-20 », avec une heure si besoin, et donne « 2027-01-20T00:00Z ». */
function toDate(value: string, context: z.RefinementCtx) {
  const [day = '', time = '00:00'] = value.trim().split(/\s+/)
  const date = `${day.split('/').toReversed().map((part) => part.padStart(2, '0')).join('-')}T${time.padStart(5, '0')}Z`
  if (z.iso.datetime({ precision: -1 }).safeParse(date).success) return date
  context.addIssue('n’est pas une date (exemples : 20/01/2027 ou 20/01/2027 14:30)')
  return z.NEVER
}

const text = z.string().regex(/\S/, 'est vide')

const rowSchema = z.object({
  jour: z
    .string()
    .trim()
    .regex(/^([1-9]|[12]\d|30)$/, 'doit être un nombre de 1 à 30')
    .transform(Number),
  verset_reference: text,
  verset_arabe: text.regex(/\p{Script=Arabic}/u, 'n’est pas en arabe'),
  verset_traduction: text,
  hadith: text,
  hadith_source: text,
  hadith_degre: text,
  explication: text,
  action: text,
  valide_le: text
    .transform(toDate)
    .refine((date) => date.slice(0, 10) <= new Date().toISOString().slice(0, 10), 'est dans le futur'),
  // Vide : la fiche est enregistrée, mais reste cachée.
  publie_le: z.string().transform((value, context) => (value.trim() ? toDate(value, context) : null)),
})

export type Content = z.infer<typeof rowSchema>

/** Donne les fiches triées par jour, ou la liste de tout ce qui ne va pas. */
export function readContents(file: string): { contents: Content[]; problems: string[] } {
  const [header = [], ...rows] = parseCsv(file)
  const titles = header.map((title) => title.trim().toLowerCase())
  const missing = NAMES.filter((name) => !titles.includes(name))
  if (missing.length) return { contents: [], problems: [`Colonnes absentes : ${missing.join(', ')}`] }

  const contents: Content[] = []
  const problems: string[] = []
  rows.forEach((cells, index) => {
    if (cells.every((cell) => !cell.trim())) return
    const values = Object.fromEntries(NAMES.map((name) => [name, cells[titles.indexOf(name)] ?? '']))
    const where = `Ligne ${index + 2} (jour ${values.jour?.trim() || 'inconnu'})`
    const { success, data, error } = rowSchema.safeParse(values)
    if (!success) {
      const messages = new Map(error.issues.toReversed().map((issue) => [issue.path[0], issue.message]))
      for (const name of NAMES) {
        if (messages.has(name)) problems.push(`${where} : « ${name} » ${messages.get(name)}`)
      }
    } else if (contents.some(({ jour }) => jour === data.jour)) {
      problems.push(`${where} : ce jour est déjà dans le fichier`)
    } else {
      contents.push(data)
    }
  })
  if (!contents.length && !problems.length) problems.push('Le fichier ne contient aucune fiche.')
  return { contents: contents.sort((a, b) => a.jour - b.jour), problems }
}

const TEXTS = NAMES.filter((name) => name !== 'valide_le' && name !== 'publie_le')

/**
 * Écrit la commande qui enregistre les fiches. Elle réussit en entier ou ne change rien.
 * À la fin, la base compare l'empreinte de ses textes à celle du fichier relu.
 */
export function toSql(contents: Content[]) {
  const expected = createHash('sha256')
    .update(contents.map((row) => TEXTS.map((name) => row[name]).join('\x1f')).join('\x1e'))
    .digest('hex')
  const columns = NAMES.map((name) => COLUMNS[name])
  const literal = (value: string | number | null) =>
    typeof value === 'string' ? `'${value.replaceAll("'", "''")}'` : String(value)

  return `do $import_${expected}$
begin
  set local standard_conforming_strings = on;
  insert into public.daily_contents (${columns.join(', ')}) values
${contents.map((row) => `    (${NAMES.map((name) => literal(row[name])).join(', ')})`).join(',\n')}
  on conflict (day_number) do update set
${columns.slice(1).map((name) => `    ${name} = excluded.${name}`).join(',\n')};

  if (
    select encode(sha256(convert_to(string_agg(
      concat_ws(E'\\x1f', ${TEXTS.map((name) => COLUMNS[name]).join(', ')}), E'\\x1e' order by day_number
    ), 'UTF8')), 'hex')
    from public.daily_contents where day_number in (${contents.map(({ jour }) => jour).join(', ')})
  ) is distinct from '${expected}' then
    raise exception 'Les textes reçus sont différents du fichier relu : rien n''a été enregistré.';
  end if;
end;
$import_${expected}$;
`
}
