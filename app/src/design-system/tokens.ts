// Reads the color tokens straight from src/style.css, so the design system page
// always shows what is really there: primitives, which primitive each role uses, and WCAG contrast.
import css from '@/style.css?raw'

type Decls = Record<string, string>

function blocks(selector: string): Decls[] {
  const out: Decls[] = []
  const re = new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'g')
  for (const m of css.matchAll(re)) {
    const decls: Decls = {}
    for (const d of m[1]!.matchAll(/--([\w-]+):\s*([^;]+);/g)) decls[d[1]!] = d[2]!.trim()
    out.push(decls)
  }
  return out
}

const roots = blocks(':root')
const primitiveDecls = roots.find((b) => 'white' in b) ?? {}
const lightDecls = roots.find((b) => 'background' in b) ?? {}
const darkDecls = blocks('.dark')[0] ?? {}

// Primitives grouped into palettes: { plum: [{ step: '50', name: 'plum-50', hex }], ... }
export const palettes: { name: string; steps: { step: string; name: string; hex: string }[] }[] = []
for (const [name, hex] of Object.entries(primitiveDecls)) {
  const m = name.match(/^(.+)-(\d+)$/)
  if (!m) continue
  let p = palettes.find((x) => x.name === m[1])
  if (!p) palettes.push((p = { name: m[1]!, steps: [] }))
  p.steps.push({ step: m[2]!, name, hex })
}

const ref = (value: string | undefined) => value?.match(/^var\(--([\w-]+)\)$/)?.[1]

export type Theme = 'light' | 'dark'
/** The primitive a role points to, e.g. primitiveOf('primary', 'light') === 'plum-600'. */
export function primitiveOf(role: string, theme: Theme): string | undefined {
  const own = theme === 'dark' ? darkDecls[role] ?? lightDecls[role] : lightDecls[role]
  const target = ref(own)
  if (target && (target in lightDecls || target in darkDecls)) return primitiveOf(target, theme) // e.g. chart-1 -> expenses
  return target
}
export function hexOf(role: string, theme: Theme): string {
  const p = primitiveOf(role, theme)
  return (p && primitiveDecls[p]) || '#000000'
}

// WCAG 2.x contrast
function channels(hex: string) {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
}
function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}
function mix(fg: string, bg: string, alpha: number) {
  const f = channels(fg), b = channels(bg)
  return '#' + f.map((c, i) => Math.round((c * alpha + b[i]! * (1 - alpha)) * 255).toString(16).padStart(2, '0')).join('')
}

// Every text/background pair the components use. 4.5:1 for text (WCAG 1.4.3),
// 3:1 for field borders, focus ring, checked controls and bars (WCAG 1.4.11).
const pairs: { fg: string; bg: string; min: number; use: string; tint?: number }[] = [
  { fg: 'foreground', bg: 'background', min: 4.5, use: 'Text' },
  { fg: 'foreground', bg: 'card', min: 4.5, use: 'Text on a card' },
  { fg: 'foreground', bg: 'muted', min: 4.5, use: 'Active tab' },
  { fg: 'muted-foreground', bg: 'background', min: 4.5, use: 'Hints' },
  { fg: 'muted-foreground', bg: 'card', min: 4.5, use: 'Hints on a card' },
  { fg: 'muted-foreground', bg: 'muted', min: 4.5, use: 'Other tabs' },
  { fg: 'primary-foreground', bg: 'primary', min: 4.5, use: 'Main button' },
  { fg: 'primary', bg: 'background', min: 4.5, use: 'Link' },
  { fg: 'primary', bg: 'card', min: 4.5, use: 'Link on a card' },
  { fg: 'secondary-foreground', bg: 'secondary', min: 4.5, use: 'Secondary button' },
  { fg: 'brand-side-foreground', bg: 'brand-side', min: 4.5, use: 'Login screens: brand side text' },
  { fg: 'brand-side-muted', bg: 'brand-side', min: 4.5, use: 'Login screens: brand side lead' },
  { fg: 'destructive', bg: 'card', min: 4.5, use: 'Error text' },
  { fg: 'destructive', bg: 'card', min: 4.5, use: 'Delete button (10% red tint)', tint: 0.1 },
  { fg: 'input', bg: 'background', min: 3, use: 'Field border' },
  { fg: 'input', bg: 'card', min: 3, use: 'Field border on a card' },
  { fg: 'ring', bg: 'background', min: 3, use: 'Focus ring' },
  { fg: 'primary', bg: 'card', min: 3, use: 'Checked box, switch' },
  { fg: 'expenses', bg: 'card', min: 3, use: 'Expenses bar' },
  { fg: 'savings', bg: 'card', min: 3, use: 'Savings bar' },
  { fg: 'bills', bg: 'card', min: 3, use: 'Bills bar' },
  { fg: 'debt', bg: 'card', min: 3, use: 'Debt bar' },
  { fg: 'income', bg: 'card', min: 3, use: 'Income bar' },
  { fg: 'plan', bg: 'card', min: 3, use: 'Plan bar' },
  { fg: 'done', bg: 'card', min: 3, use: 'Paid / Received check icon' },
  { fg: 'figure', bg: 'card', min: 4.5, use: 'Big number in a tile' },
  { fg: 'warning', bg: 'card', min: 3, use: 'Warning icon' },
  { fg: 'quiet-icon', bg: 'card', min: 3, use: 'Small icon in a tile' },
  { fg: 'disclaimer', bg: 'background', min: 4.5, use: 'Small print: privacy line on the login screens' },
  { fg: 'destructive', bg: 'card', min: 3, use: 'Over-plan bar' },
]

export function contrastChecks(theme: Theme) {
  return pairs.map((p) => {
    const fg = hexOf(p.fg, theme)
    const bg = p.tint ? mix(fg, hexOf(p.bg, theme), p.tint) : hexOf(p.bg, theme)
    const ratio = contrast(fg, bg)
    return { ...p, fgHex: fg, bgHex: bg, ratio, ok: ratio >= p.min }
  })
}
