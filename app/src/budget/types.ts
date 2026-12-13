// The budget data (model v2, see PLAN.md → "Budget model (v2)").
// Amounts are whole grosze/cents (1234,56 zł = 123456), so sums never get rounding errors.
// Dates are 'YYYY-MM-DD' text, months 'YYYY-MM'.

export const GROUPS = ['income', 'expenses', 'bills', 'debt', 'savings'] as const
export type Group = (typeof GROUPS)[number]

/** What each group uses in the app (owner, 6 Dec 2026). Every group stores the same data (items, categories, plans);
 * these switches only steer the UI and the sums, so a group's behavior can change later without moving data.
 * - plan: the group and its categories can have plans. Income: no; future income is entered as Expected items.
 * - status: the person marks items Paid / Received. Off: an item counts as done on its date (Savings).
 * - direction: items go both ways, deposit / withdrawal (Savings). */
export interface GroupFeatures { plan: boolean; status: boolean; direction: boolean }
export const GROUP_FEATURES: Record<Group, GroupFeatures> = {
  income: { plan: false, status: true, direction: false },
  expenses: { plan: true, status: true, direction: false },
  bills: { plan: true, status: true, direction: false },
  debt: { plan: true, status: true, direction: false },
  savings: { plan: true, status: false, direction: true },
}
export const has = (g: Group, f: keyof GroupFeatures) => GROUP_FEATURES[g][f]
export type Direction = 'deposit' | 'withdrawal'
/** A savings withdrawal used for everyday spending (a switch, off = 'planned'; owner, 6 Dec 2026): a warning sign. */
export type Purpose = 'planned' | 'everyday'

export interface Category {
  id: string
  group: Group
  name: string
  plan?: number // default monthly plan
  month?: string // set = a one-month category, only in this month
  other?: true // the built-in "Other" of its group: can't be deleted or renamed (owner, 6 Dec 2026)
}

export interface Place {
  id: string
  name: string
  groups: Group[] // where it can be picked
  other?: true // the built-in "Other", in every group
}

export interface Goal {
  id: string
  name: string
  target?: number
  deadline?: string
}

export interface ItemFields {
  group: Group
  title: string
  categoryId: string
  placeId: string
  amount: number
  formula?: string // what was typed, e.g. "53*2", when it was a sum
  direction?: Direction // Savings only
  purpose?: Purpose // Savings withdrawals only; default 'planned'
  goalId?: string
  note?: string
  accountId?: string // Savings only, for the later Assets module; no UI yet
}

export interface Item extends ItemFields {
  id: string
  date: string
  done: boolean // Paid / Received
  ruleId?: string // made by a repeating rule
  ruleDate?: string // the rule's date it was made for; stays when Paid moves the item (server: rule_date)
}

export type Repeat =
  | { kind: 'weekly'; interval: number; weekdays: number[] } // 0 = Sunday … 6 = Saturday
  | { kind: 'days'; interval: number }
  | { kind: 'monthly'; interval: number }

export interface Rule {
  id: string
  start: string
  until?: string
  repeat: Repeat
  template: ItemFields
  done: string[] // dates already created (or deleted on purpose), never created again
}

export interface MonthPlan {
  groups?: Partial<Record<Group, number | null>> // null = no plan this month, even if there is a default
  categories?: Record<string, number | null>
}

export interface Budget {
  version: 2
  anchorMonth?: string // demo only
  categories: Category[]
  places: Place[]
  goals: Goal[]
  items: Item[]
  rules: Rule[]
  plans: { groups: Partial<Record<Group, number>> } // default group plans
  monthPlans: Record<string, MonthPlan>
  /** Money at the start of a month, entered by the person to match the bank; other months carry over (owner, 6 Dec 2026). */
  openings?: Record<string, number>
}

export const isInflow = (item: Pick<ItemFields, 'group' | 'direction'>) =>
  item.group === 'income' || (item.group === 'savings' && item.direction === 'withdrawal')
