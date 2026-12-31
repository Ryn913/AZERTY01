import { describe, expect, test } from 'vitest'
import { getReadingPlan, type Progress } from './readingPlan'

/** 100 pages en 10 jours, du 1er au 10 mars. */
const goal = { target: 100, start_date: '2027-03-01', end_date: '2027-03-10' }
const day = (n: number) => `2027-03-${String(n).padStart(2, '0')}`
/** Lit la même quantité chaque jour, du 1er mars au jour donné. */
const readUntil = (last: number, amount: number): Progress[] =>
  Array.from({ length: last }, (_, index) => ({ date: day(index + 1), amount }))
const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0)
const amounts = (plan: { nextDays: { amount: number }[] }) => plan.nextDays.map(({ amount }) => amount)

describe('répartition', () => {
  test('donne la même part chaque jour', () => {
    const plan = getReadingPlan(goal, [], day(1))
    expect(plan).toMatchObject({ done: 0, remaining: 100, today: { amount: 10, left: 10 } })
    expect(plan.nextDays).toHaveLength(9)
    expect(plan.nextDays[0]).toEqual({ date: day(2), amount: 10 })
    expect(plan.nextDays.at(-1)).toEqual({ date: day(10), amount: 10 })
  })

  test('sans compte rond, les premiers jours ont une page de plus', () => {
    const plan = getReadingPlan({ ...goal, target: 32 }, [], day(1))
    expect([plan.today.amount, ...amounts(plan)]).toEqual([4, 4, 3, 3, 3, 3, 3, 3, 3, 3])
  })

  test('sur les 30 jours du Ramadan, à cheval sur deux mois', () => {
    const month = { target: 604, start_date: '2027-02-08', end_date: '2027-03-09' }
    const plan = getReadingPlan(month, [], '2027-02-08')
    expect([plan.today.amount, ...amounts(plan)]).toEqual([...Array(4).fill(21), ...Array(26).fill(20)])
    expect(plan.nextDays.at(-1)?.date).toBe('2027-03-09')
  })

  test('avec moins de pages que de jours, la lecture finit avant la fin', () => {
    const plan = getReadingPlan({ ...goal, target: 3 }, [], day(1))
    expect([plan.today.amount, ...amounts(plan)]).toEqual([1, 1, 1, 0, 0, 0, 0, 0, 0, 0])
  })

  test('avant le premier jour, tout commence au premier jour', () => {
    const plan = getReadingPlan(goal, [], '2027-02-20')
    expect(plan.today).toEqual({ amount: 0, left: 0 })
    expect(plan.nextDays).toHaveLength(10)
    expect(plan.nextDays[0]).toEqual({ date: day(1), amount: 10 })
  })
})

describe('nouveau calcul', () => {
  test('après des jours sans lecture, le reste est réparti sur les jours suivants', () => {
    const plan = getReadingPlan(goal, readUntil(2, 10), day(6))
    expect(plan).toMatchObject({ done: 20, remaining: 80, today: { amount: 16, left: 16 } })
    expect(amounts(plan)).toEqual([16, 16, 16, 16])
  })

  test('avec beaucoup d’avance, les jours suivants sont plus légers', () => {
    const plan = getReadingPlan(goal, [{ date: day(1), amount: 91 }], day(2))
    expect(plan.today.amount).toBe(1)
    expect(sum(amounts(plan))).toBe(8)
  })

  test('la part du jour ne change pas pendant la lecture', () => {
    const plan = getReadingPlan(goal, [...readUntil(1, 10), { date: day(2), amount: 4 }], day(2))
    expect(plan).toMatchObject({ done: 14, today: { amount: 10, left: 6 } })
    expect(amounts(plan)).toEqual(Array(8).fill(10))
  })

  test('lire plus que la part du jour allège tout de suite les jours suivants', () => {
    const plan = getReadingPlan(goal, [{ date: day(1), amount: 28 }], day(1))
    expect(plan.today).toEqual({ amount: 10, left: 0 })
    expect(amounts(plan)).toEqual(Array(9).fill(8))
  })

  test('le dernier jour, la part est tout ce qui reste', () => {
    const plan = getReadingPlan(goal, [...readUntil(9, 9), { date: day(10), amount: 5 }], day(10))
    expect(plan).toEqual({ done: 86, remaining: 14, today: { amount: 19, left: 14 }, nextDays: [] })
  })

  test('objectif atteint ou dépassé : plus rien à lire', () => {
    for (const amount of [100, 130]) {
      const plan = getReadingPlan(goal, [{ date: day(1), amount }], day(3))
      expect(plan).toMatchObject({ done: amount, remaining: 0, today: { amount: 0, left: 0 } })
      expect(sum(amounts(plan))).toBe(0)
    }
  })

  test('après la fin, le reste est connu mais aucune part n’est demandée', () => {
    expect(getReadingPlan(goal, readUntil(5, 10), day(11))).toEqual({
      done: 50,
      remaining: 50,
      today: { amount: 0, left: 0 },
      nextDays: [],
    })
  })
})

describe('aucune page perdue', () => {
  // Des façons de lire très différentes, rejouées jour après jour.
  const readers: [string, (part: number, n: number) => number][] = [
    ['suit le plan', (part) => part],
    ['lit un jour sur trois', (part, n) => (n % 3 ? 0 : part)],
    ['lit toujours un peu moins', (part) => Math.max(0, part - 1)],
    ['lit beaucoup plus', (part) => part * 3 + 1],
    ['lit seulement le dernier jour', (part, n) => (n === 10 ? part : 0)],
  ]

  test.each(readers)('une personne qui %s', (_name, read) => {
    for (const target of [1, 7, 10, 30, 101, 604]) {
      const progress: Progress[] = []
      for (let n = 1; n <= 10; n++) {
        const before = getReadingPlan({ ...goal, target }, progress, day(n))
        const amount = read(before.today.amount, n)
        if (amount) progress.push({ date: day(n), amount })
        const plan = getReadingPlan({ ...goal, target }, progress, day(n))
        const total = plan.done + plan.today.left + sum(amounts(plan))
        expect(total, `${target} pages, jour ${n}`).toBe(Math.max(target, plan.done))
      }
    }
  })

  test('suivre le plan ne change jamais les parts prévues, et l’objectif est atteint', () => {
    const planned = getReadingPlan({ ...goal, target: 604 }, [], day(1))
    const parts = [planned.today.amount, ...amounts(planned)]
    const progress: Progress[] = []
    parts.forEach((part, index) => {
      const plan = getReadingPlan({ ...goal, target: 604 }, progress, day(index + 1))
      expect(plan.today.amount).toBe(part)
      progress.push({ date: day(index + 1), amount: part })
    })
    expect(getReadingPlan({ ...goal, target: 604 }, progress, day(10)).remaining).toBe(0)
  })

  test('une lecture notée à une autre date compte aussi, par exemple en voyage', () => {
    const plan = getReadingPlan(goal, [{ date: day(3), amount: 10 }], day(2))
    expect(plan.done + plan.today.left + sum(amounts(plan))).toBe(100)
  })
})
