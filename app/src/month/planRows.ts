// Plan rows for a group's Categories view: one per category, and one for the whole group (shown in the section header).
import { t } from '@/i18n'
import type { Category, Group } from '@/budget/types'
import { budget, categoryPlan, categoryUsed, groupPlan, groupUsed, totals } from '@/budget/store'

export interface PlanRow {
  key: string
  name: string
  group: Group
  used: number // Total: paid + to pay (Savings: deposits)
  paid: number // done only
  plan?: number
  own: boolean // changed for this month
  target: { group: Group } | { categoryId: string }
  isGroup: boolean
  defaultPlan?: number
}

export function categoryRow(month: string, c: Category): PlanRow {
  const cp = categoryPlan(month, c)
  return {
    key: c.id, name: c.name, group: c.group, used: categoryUsed(month, c.id), paid: categoryUsed(month, c.id, true),
    plan: cp.value, own: cp.own, target: { categoryId: c.id }, isGroup: false, defaultPlan: c.plan,
  }
}

export function groupRow(month: string, g: Group): PlanRow {
  const tot = totals(month)
  const gp = groupPlan(month, g)
  return {
    key: g, name: t(`groups.${g}`), group: g, used: groupUsed(tot, g), paid: groupUsed(tot.done as typeof tot, g),
    plan: gp.value, own: gp.own, target: { group: g }, isGroup: true, defaultPlan: budget.value.plans.groups[g],
  }
}

/** Going past a savings plan is not an error: its Left stops at 0. */
export const fillsUp = (g: Group) => g === 'savings'
export const leftOf = (r: PlanRow) => (!r.plan ? undefined : fillsUp(r.group) ? Math.max(0, r.plan - r.used) : r.plan - r.used)

/** Words for the three bar steps; Savings has no status (Deposited / Scheduled, Left to save). */
export const stepWords = (g: Group) =>
  fillsUp(g)
    ? { done: t('month.deposits'), open: t('month.details.scheduled'), left: t('month.leftToSave') }
    : { done: t('month.details.paid'), open: t('month.details.toPay'), left: t('month.details.left') }

export const groupFill: Record<Group, string> = { income: 'bg-income', expenses: 'bg-expenses', bills: 'bg-bills', debt: 'bg-debt', savings: 'bg-savings' }
export const groupInk: Record<Group, string> = { income: 'text-income', expenses: 'text-expenses', bills: 'text-bills', debt: 'text-debt', savings: 'text-savings' }
/** "To pay" part of a bar: stripes in the group color. */
export const stripes = { backgroundImage: 'repeating-linear-gradient(135deg, currentColor 0 1.5px, transparent 1.5px 3.5px)' }
