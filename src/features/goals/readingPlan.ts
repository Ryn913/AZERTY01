// Calcul seul : ni base de données, ni affichage. Les dates sont au format « 2027-02-08 ».

/** Une quantité dans l'unité de l'objectif : pages, juz… */
export type Progress = { date: string; amount: number }

export type ReadingGoal = { target: number; start_date: string; end_date: string }

/**
 * Le plan dit seulement ce qu'il reste à lire. Il ne donne jamais de « retard » :
 * aucun écran ne doit faire un reproche.
 */
export type ReadingPlan = {
  /** Déjà lu, aujourd'hui compris. */
  done: number
  /** Reste à lire pour atteindre l'objectif. */
  remaining: number
  /** Part du jour, fixée au début de la journée, et ce qu'il en reste. 0 avant le début et après la fin. */
  today: { amount: number; left: number }
  /** Parts prévues après aujourd'hui, si la part du jour est lue. */
  nextDays: Progress[]
}

const DAY = 86_400_000

/** Tous les jours entre deux dates comprises. Rien si la fin est avant le début. */
function listDays(from: string, to: string) {
  const count = (Date.parse(to) - Date.parse(from)) / DAY + 1
  return Array.from({ length: Math.max(0, count) }, (_, index) =>
    new Date(Date.parse(from) + index * DAY).toISOString().slice(0, 10),
  )
}

const sum = (progress: Progress[]) => progress.reduce((total, { amount }) => total + amount, 0)

/** Répartit une quantité en parts entières. S'il y a un reste, les premiers jours en prennent un de plus. */
function share(total: number, dates: string[]): Progress[] {
  const extra = total % dates.length
  return dates.map((date, index) => ({
    date,
    amount: Math.floor(total / dates.length) + (index < extra ? 1 : 0),
  }))
}

/** Répartit ce qui reste à lire sur les jours qui restent, quelle que soit la lecture déjà faite. */
export function getReadingPlan(
  { target, start_date, end_date }: ReadingGoal,
  progress: Progress[],
  today: string,
): ReadingPlan {
  const missing = (read: number) => Math.max(0, target - read)
  const done = sum(progress)
  const doneToday = sum(progress.filter(({ date }) => date === today))

  const dates = listDays(today > start_date ? today : start_date, end_date)
  const isReadingDay = dates[0] === today
  // Sans la lecture d'aujourd'hui : la part du jour ne change pas pendant qu'on lit.
  const amount = isReadingDay ? (share(missing(done - doneToday), dates)[0]?.amount ?? 0) : 0
  const left = Math.max(0, amount - doneToday)

  return {
    done,
    remaining: missing(done),
    today: { amount, left },
    nextDays: share(missing(done + left), isReadingDay ? dates.slice(1) : dates),
  }
}
