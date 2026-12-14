// The budget on the server (step 12 part 1): reads an account's budget from the Supabase tables of step 8 and saves
// changes back. The app keeps working on one Budget object in memory (store.ts); after a change, `saveChanges` compares
// it with the last version saved and sends only the rows that differ (added or changed: upsert; gone: delete).
// Row level security makes every query touch only the logged-in person's rows.
import { supabase } from '@/lib/supabase'
import type { Budget, Category, Goal, Group, Item, ItemFields, MonthPlan, Place, Repeat, Rule } from './types'
import { GROUPS } from './types'

type Row = Record<string, unknown>
const orNull = <T>(v: T | undefined) => (v === undefined ? null : v)
const orUndef = <T>(v: T | null | undefined) => (v === null || v === undefined ? undefined : v)
/** Copies only the keys that hold a value (the app's objects leave empty fields out). */
const compact = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

// ---------------------------------------------------------------- budget ⇄ rows
const fieldsRow = (f: ItemFields): Row => ({
  grp: f.group,
  title: f.title,
  category_id: f.categoryId,
  place_id: f.placeId,
  amount: f.amount,
  formula: orNull(f.formula),
  direction: orNull(f.direction),
  purpose: orNull(f.purpose),
  goal_id: orNull(f.goalId),
  note: orNull(f.note),
  account: orNull(f.accountId),
})
const fieldsOf = (r: Row): ItemFields =>
  compact({
    group: r.grp as Group,
    title: r.title as string,
    categoryId: r.category_id as string,
    placeId: r.place_id as string,
    amount: Number(r.amount),
    formula: orUndef(r.formula as string | null),
    direction: orUndef(r.direction as ItemFields['direction'] | null),
    purpose: orUndef(r.purpose as ItemFields['purpose'] | null),
    goalId: orUndef(r.goal_id as string | null),
    note: orUndef(r.note as string | null),
    accountId: orUndef(r.account as string | null),
  })

/** Tables in the order they are filled (a row's links point only to tables above it). */
const TABLES = ['places', 'goals', 'categories', 'recurrence_rules', 'items', 'group_plans', 'month_plans', 'openings'] as const
type Table = (typeof TABLES)[number]
type Rows = Record<Table, Map<string, Row>>

// One-month plans have their own ids on the server; the app knows them by month + group or category.
const monthPlanIds = new Map<string, string>()
const monthPlanKey = (month: string, kind: 'g' | 'c', id: string) => `${month}|${kind}|${id}`
const monthPlanId = (key: string) => {
  let id = monthPlanIds.get(key)
  if (!id) monthPlanIds.set(key, (id = crypto.randomUUID()))
  return id
}

/** The budget as table rows, each table keyed by the row's id (or its natural key). */
function rowsOf(b: Budget, userId: string): Rows {
  const t = Object.fromEntries(TABLES.map((n) => [n, new Map<string, Row>()])) as Rows
  // the built-in "Other" keeps its name on the server (the app shows it in its language)
  for (const p of b.places) t.places.set(p.id, { id: p.id, name: p.other ? 'Other' : p.name, groups: p.groups })
  for (const g of b.goals) t.goals.set(g.id, { id: g.id, name: g.name, target: orNull(g.target), deadline: orNull(g.deadline) })
  for (const c of b.categories)
    t.categories.set(c.id, { id: c.id, grp: c.group, name: c.other ? 'Other' : c.name, plan: orNull(c.plan), month: orNull(c.month) })
  for (const r of b.rules)
    t.recurrence_rules.set(r.id, {
      id: r.id,
      start_date: r.start,
      until_date: orNull(r.until),
      repeat_kind: r.repeat.kind,
      repeat_interval: r.repeat.interval,
      weekdays: r.repeat.kind === 'weekly' ? r.repeat.weekdays : null,
      done_dates: [...r.done].sort(),
      ...fieldsRow(r.template),
    })
  for (const i of b.items)
    t.items.set(i.id, {
      id: i.id,
      ...fieldsRow(i),
      date: i.date,
      done: i.done,
      rule_id: orNull(i.ruleId),
      rule_date: i.ruleId ? (i.ruleDate ?? i.date) : null,
    })
  for (const [g, amount] of Object.entries(b.plans.groups))
    if (amount !== undefined) t.group_plans.set(g, { user_id: userId, grp: g, amount })
  for (const [month, p] of Object.entries(b.monthPlans)) {
    for (const [g, amount] of Object.entries(p.groups ?? {})) {
      if (amount === undefined) continue
      const key = monthPlanKey(month, 'g', g)
      t.month_plans.set(key, { id: monthPlanId(key), month, grp: g, category_id: null, amount })
    }
    for (const [c, amount] of Object.entries(p.categories ?? {})) {
      if (amount === undefined) continue
      const key = monthPlanKey(month, 'c', c)
      t.month_plans.set(key, { id: monthPlanId(key), month, grp: null, category_id: c, amount })
    }
  }
  for (const [month, amount] of Object.entries(b.openings ?? {})) t.openings.set(month, { user_id: userId, month, amount })
  return t
}

/** Reads every row of a table (the server gives at most 1000 at a time). */
async function readAll(table: Table): Promise<Row[]> {
  const out: Row[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select('*').order(table === 'group_plans' ? 'grp' : table === 'openings' ? 'month' : 'id').range(from, from + 999)
    if (error) throw error
    out.push(...(data as Row[]))
    if (data.length < 1000) return out
  }
}

export interface ServerProfile {
  currency: string
  theme: string
  language: string
  ui: Record<string, unknown>
  photo?: string
  noGooglePhoto: boolean
}

/** Reads an account's budget and profile settings. Throws when the server can't be reached. */
export async function loadAccount(userId: string): Promise<{ budget: Budget; profile: ServerProfile }> {
  const [places, goals, categories, rules, items, groupPlans, monthPlans, openings, prof] = await Promise.all([
    ...TABLES.map(readAll),
    supabase.from('profiles').select('currency, theme, language, ui, photo, no_google_photo').eq('id', userId).single().then(({ data, error }) => {
      if (error) throw error
      return data
    }),
  ])
  monthPlanIds.clear()
  const b: Budget = {
    version: 2,
    places: (places as Row[]).map(
      (r): Place => compact({ id: r.id as string, name: r.name as string, groups: GROUPS.filter((g) => (r.groups as string[]).includes(g)), other: r.is_other ? (true as const) : undefined }),
    ),
    goals: (goals as Row[]).map(
      (r): Goal => compact({ id: r.id as string, name: r.name as string, target: r.target === null ? undefined : Number(r.target), deadline: orUndef(r.deadline as string | null) }),
    ),
    categories: (categories as Row[]).map(
      (r): Category =>
        compact({
          id: r.id as string,
          group: r.grp as Group,
          name: r.name as string,
          plan: r.plan === null ? undefined : Number(r.plan),
          month: orUndef(r.month as string | null),
          other: r.is_other ? (true as const) : undefined,
        }),
    ),
    rules: (rules as Row[]).map((r): Rule => {
      const kind = r.repeat_kind as Repeat['kind']
      const interval = Number(r.repeat_interval)
      const repeat: Repeat = kind === 'weekly' ? { kind, interval, weekdays: (r.weekdays as number[]).map(Number) } : { kind, interval }
      return compact({
        id: r.id as string,
        start: r.start_date as string,
        until: orUndef(r.until_date as string | null),
        repeat,
        template: fieldsOf(r),
        done: (r.done_dates as string[]) ?? [],
      })
    }),
    items: (items as Row[]).map(
      (r): Item =>
        compact({
          ...fieldsOf(r),
          id: r.id as string,
          date: r.date as string,
          done: !!r.done,
          ruleId: orUndef(r.rule_id as string | null),
          ruleDate: r.rule_id ? (r.rule_date as string) : undefined,
        }),
    ),
    plans: { groups: Object.fromEntries((groupPlans as Row[]).map((r) => [r.grp, Number(r.amount)])) },
    monthPlans: {},
    openings: Object.fromEntries((openings as Row[]).map((r) => [r.month, Number(r.amount)])),
  }
  for (const r of monthPlans as Row[]) {
    const p: MonthPlan = (b.monthPlans[r.month as string] ??= {})
    const amount = r.amount === null ? null : Number(r.amount)
    const key = r.grp ? monthPlanKey(r.month as string, 'g', r.grp as string) : monthPlanKey(r.month as string, 'c', r.category_id as string)
    monthPlanIds.set(key, r.id as string)
    if (r.grp) (p.groups ??= {})[r.grp as Group] = amount
    else (p.categories ??= {})[r.category_id as string] = amount
  }
  const pr = prof as { currency: string; theme: string; language: string; ui: Record<string, unknown> | null; photo: string | null; no_google_photo: boolean }
  return {
    budget: b,
    profile: { currency: pr.currency, theme: pr.theme, language: pr.language, ui: pr.ui ?? {}, photo: pr.photo ?? undefined, noGooglePhoto: pr.no_google_photo },
  }
}

// ---------------------------------------------------------------- saving
const CONFLICT: Partial<Record<Table, string>> = { group_plans: 'user_id,grp', openings: 'user_id,month' }
const chunks = <T>(a: T[], size = 500) => Array.from({ length: Math.ceil(a.length / size) }, (_, i) => a.slice(i * size, i * size + size))

/** A server problem; `offline` = the server couldn't be reached (no internet). */
export class SaveError extends Error {
  offline: boolean
  constructor(message: string, offline: boolean) {
    super(message)
    this.offline = offline
  }
}
const fail = (table: string, error: { message: string; details?: string; code?: string }) =>
  new SaveError(
    `${table}: ${error.message}${error.details ? ` (${error.details})` : ''}`,
    !navigator.onLine || /fetch|network|load failed/i.test(error.message + (error.details ?? '')),
  )
/** True when an error means "no internet" (also errors thrown by fetch itself). */
export const isOffline = (e: unknown) =>
  !navigator.onLine || (e instanceof SaveError ? e.offline : /fetch|network|load failed/i.test(String((e as Error)?.message ?? e)))

/** Saves rows. Items a repeating rule made on this device for the first time are only added when the rule has no item
 * for that date yet (another device may have made it first): returns how many were skipped. */
async function upsert(table: Table, rows: Row[], old?: Map<string, Row>): Promise<number> {
  let skipped = 0
  const fresh = table === 'items' ? rows.filter((r) => r.rule_id && !old?.has(r.id as string)) : []
  const rest = fresh.length ? rows.filter((r) => !fresh.includes(r)) : rows
  for (const part of chunks(fresh)) {
    const { data, error } = await supabase.from(table).upsert(part, { onConflict: 'rule_id,rule_date', ignoreDuplicates: true }).select('id')
    if (error) throw fail(table, error)
    skipped += part.length - (data?.length ?? 0)
  }
  for (const part of chunks(rest)) {
    const { error } = await supabase.from(table).upsert(part, CONFLICT[table] ? { onConflict: CONFLICT[table] } : undefined)
    if (error) throw fail(table, error)
  }
  return skipped
}
async function remove(table: Table, keys: string[], gone: Map<string, Row>) {
  for (const part of chunks(keys, 200)) {
    const q = supabase.from(table).delete()
    const { error } =
      table === 'group_plans'
        ? await q.in('grp', part)
        : table === 'openings'
          ? await q.in('month', part)
          : await q.in('id', part.map((k) => gone.get(k)!.id as string))
    if (error) throw fail(table, error)
  }
}

/** What changed between two versions of the budget, per table. */
function changes(before: Budget, after: Budget, userId: string) {
  const a = rowsOf(before, userId)
  const b = rowsOf(after, userId)
  return TABLES.map((table) => {
    const put: Row[] = []
    for (const [k, row] of b[table]) {
      const old = a[table].get(k)
      if (!old || JSON.stringify(old) !== JSON.stringify(row)) put.push(row)
    }
    const gone = [...a[table].keys()].filter((k) => !b[table].has(k))
    return { table, put, gone, old: a[table] }
  })
}

/** Sends the difference between the last saved budget and the new one. Throws on a server problem (nothing is
 * lost: the caller keeps the old "saved" version and tries again with the next change). */
export async function saveChanges(before: Budget, after: Budget, userId: string): Promise<{ skipped: number }> {
  const diff = changes(before, after, userId)
  let skipped = 0
  if (diff.every((d) => !d.put.length && !d.gone.length)) return { skipped }
  try {
    // usual order: new and changed rows first (e.g. items moved to another category), then the deleted ones
    for (const d of diff) if (d.put.length) skipped += await upsert(d.table, d.put, d.old)
    for (const d of [...diff].reverse()) if (d.gone.length) await remove(d.table, d.gone, d.old)
  } catch (e) {
    if (isOffline(e)) throw e
    // a name freed and taken again in one save (delete "Food", add a new "Food"): deletes first, then the rest
    skipped = 0
    for (const d of [...diff].reverse()) if (d.gone.length) await remove(d.table, d.gone, d.old)
    for (const d of diff) if (d.put.length) skipped += await upsert(d.table, d.put, d.old)
  }
  return { skipped }
}

/** Removes all of an account's budget data on the server (the built-in "Other" category and place stay: the database
 * keeps them), then saves `next` as the whole budget. Used by "Restore a backup". */
export async function replaceAll(next: Budget, userId: string) {
  for (const table of [...TABLES].reverse()) {
    const q = supabase.from(table).delete().eq('user_id', userId)
    const { error } = table === 'categories' || table === 'places' ? await q.eq('is_other', false) : await q
    if (error) throw fail(table, error)
  }
  monthPlanIds.clear()
  const empty: Budget = { version: 2, places: [], goals: [], categories: [], items: [], rules: [], plans: { groups: {} }, monthPlans: {} }
  const diff = changes(empty, next, userId)
  for (const d of diff) if (d.put.length) await upsert(d.table, d.put)
}

/** Saves the profile's settings (currency, theme, view choices). */
/** The account's language also lives in the login data (user metadata), so Supabase's emails (sign-up, reset, email
 *  change) come in it (step 13 part 2): the email templates pick the text by `.Data.language`. Sent only when it differs;
 *  without internet it waits for the next login or language change. */
let emailLanguage = ''
let emailLanguageQueue: Promise<unknown> = Promise.resolve()
export function keepEmailLanguage(language: string) {
  emailLanguage = language
  // one at a time and only the latest: two quick changes (e.g. while logging in) can't finish in the wrong order
  emailLanguageQueue = emailLanguageQueue.then(async () => {
    if (emailLanguage !== language) return
    const { data } = await supabase.auth.getSession()
    const user = data.session?.user
    if (!user || user.user_metadata?.language === language) return
    await supabase.auth.updateUser({ data: { language } })
  }).catch(() => undefined)
}

export async function saveProfile(userId: string, change: Partial<{ currency: string; theme: string; language: string; ui: Record<string, unknown>; photo: string | null; no_google_photo: boolean }>) {
  const { error } = await supabase.from('profiles').update(change).eq('id', userId)
  if (error) throw error
}
