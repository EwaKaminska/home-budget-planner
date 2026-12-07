// Settings lists: names in alphabetical order, the built-in "Other" last.
export const byName = <T extends { name: string; other?: true }>(list: T[]) =>
  [...list].sort((a, b) => (a.other ? 1 : 0) - (b.other ? 1 : 0) || a.name.localeCompare(b.name))
export const groupDot = { income: 'bg-income', expenses: 'bg-expenses', bills: 'bg-bills', debt: 'bg-debt', savings: 'bg-savings' } as const
