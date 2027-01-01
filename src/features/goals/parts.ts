/** Une part prise, par exemple un juz sur 30. Une part libre n'a pas de ligne. */
export type Part = {
  part_number: number
  /** `null` si la personne n'est plus dans le groupe. */
  assigned_to: string | null
  /** Quand elle a été lue. */
  completed_at: string | null
}

export type SharedGoal = {
  id: string
  type: string
  title: string
  target: number
  start_date: string
  end_date: string
  /** Celui qui reste modifiable sans Premium. Un seul par groupe. */
  is_active: boolean
  goal_parts: Part[]
}

export type PartChange = { goalId: string; number: number } & (
  | { type: 'take'; userId: string }
  | { type: 'read'; isRead: boolean }
  | { type: 'giveBack' }
)

/** Les objectifs après un changement accepté par la base, en attendant de les relire. */
export function applyPartChange(goals: SharedGoal[], change: PartChange, now: string): SharedGoal[] {
  return goals.map((goal) => {
    if (goal.id !== change.goalId) return goal
    const others = goal.goal_parts.filter((part) => part.part_number !== change.number)
    const part = goal.goal_parts.find((part) => part.part_number === change.number)
    switch (change.type) {
      case 'take': {
        const taken = { part_number: change.number, assigned_to: change.userId, completed_at: null }
        return { ...goal, goal_parts: [...others, taken] }
      }
      case 'read': {
        const completed_at = change.isRead ? now : null
        return part ? { ...goal, goal_parts: [...others, { ...part, completed_at }] } : goal
      }
      case 'giveBack':
        return { ...goal, goal_parts: others }
    }
  })
}

/** « Juz 3 ». L'écran ne crée que des objectifs en juz : « Part 3 » est là pour une autre unité. */
export const namePart = ({ type }: SharedGoal, number: number) => `${type === 'juz' ? 'Juz' : 'Part'} ${number}`

/** L'avancée du groupe. Jamais le total d'une personne : il n'y a aucun classement. */
export function countParts({ target, goal_parts }: SharedGoal) {
  return {
    read: goal_parts.filter((part) => part.completed_at !== null).length,
    free: target - goal_parts.length,
  }
}
