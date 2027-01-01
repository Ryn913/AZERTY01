import { formatDay } from '../../lib/formatDay'

/** Range des jours qui se suivent par semaines, du lundi au dimanche. */
export function splitWeeks(days: string[]) {
  const weeks: string[][] = []
  for (const day of days) {
    const week = weeks.at(-1)
    const isMonday = new Date(day).getUTCDay() === 1
    if (week && !isMonday) week.push(day)
    else weeks.push([day])
  }
  return weeks
}

/** La semaine à montrer d'abord : celle d'aujourd'hui, sinon la prochaine, sinon la dernière. */
export function currentWeek(weeks: string[][], today: string) {
  const index = weeks.findIndex((week) => week.some((day) => day >= today))
  return index === -1 ? weeks.length - 1 : index
}

/** Par exemple « Du 8 au 14 février ». */
export function weekLabel(week: string[]) {
  const first = week[0] ?? ''
  const last = week.at(-1) ?? first
  const end = formatDay(last, { day: 'numeric', month: 'long' })
  if (first === last) return `Le ${end}`
  const isSameMonth = first.slice(0, 7) === last.slice(0, 7)
  return `Du ${formatDay(first, { day: 'numeric', month: isSameMonth ? undefined : 'long' })} au ${end}`
}
