<script setup lang="ts">
// Design system documentation: every component with its rules, light and dark.
// Shown only on the local dev server at /design-system (see App.vue); never in the built app.
import { computed, ref, watchEffect } from 'vue'
import { contrastChecks, hexOf, palettes, primitiveOf, type Theme } from './tokens'
import * as icons from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Progress } from '@/components/ui/progress'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { PlusIcon, TriangleAlertIcon, Trash2Icon, DownloadIcon, InfoIcon, LogOutIcon, MoonIcon, SettingsIcon, SunIcon, UserIcon } from '@/components/icons'

// ?theme=light or ?theme=dark forces a theme (used for screenshots).
const forced = new URLSearchParams(location.search).get('theme')
const dark = ref(forced ? forced === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches)
// Colors come from src/style.css through tokens.ts, so this page always shows the current tokens.
const colorGroups = [
  {
    title: 'Surfaces and text',
    colors: [
      { name: 'background', use: 'Page background' },
      { name: 'card', use: 'Cards, menus, windows' },
      { name: 'muted', use: 'Quiet fills: tab bar, progress track' },
      { name: 'foreground', use: 'Main text' },
      { name: 'muted-foreground', use: 'Secondary text, hints, "Skip tour"' },
      { name: 'border', use: 'Card and divider lines (decoration only)' },
      { name: 'input', use: 'Field borders (3:1, so fields are visible)' },
    ],
  },
  {
    title: 'Accent and states',
    colors: [
      { name: 'primary', use: 'Main button, links, checked controls' },
      { name: 'primary-foreground', use: 'Text on primary' },
      { name: 'secondary', use: 'Secondary button, hover fill' },
      { name: 'brand-side', use: 'Login screens, left side (plum-950 in dark)' },
      { name: 'ring', use: 'Keyboard focus outline' },
      { name: 'overlay', use: 'Dims the page behind windows (with opacity)' },
      { name: 'destructive', use: 'Errors, over plan, Delete' },
    ],
  },
  {
    title: 'Budget series (bars and charts)',
    colors: [
      { name: 'expenses', use: 'Expenses (chart-1)' },
      { name: 'bills', use: 'Bills' },
      { name: 'debt', use: 'Debt' },
      { name: 'savings', use: 'Savings (chart-2)' },
      { name: 'income', use: 'Income (chart-3)' },
      { name: 'plan', use: 'Plan (chart-4)' },
      { name: 'remaining', use: 'Left to spend (chart-5, decoration only)' },
    ],
  },
]
const mode = computed<Theme>(() => (dark.value ? 'dark' : 'light'))
const checks = computed(() => contrastChecks(mode.value))
const failing = computed(() => checks.value.filter((c) => !c.ok).length)
watchEffect(() => document.documentElement.classList.toggle('dark', dark.value))

const iconList = Object.entries(icons).map(([name, component]) => ({ name: name.replace(/Icon$/, ''), component }))

const sections = [
  ['colors', 'Colors'],
  ['type', 'Type'],
  ['buttons', 'Buttons'],
  ['fields', 'Form fields'],
  ['cards', 'Cards and bars'],
  ['overlays', 'Menus and windows'],
  ['icons', 'Icons'],
]

const currency = ref('PLN')
const nativeCurrency = ref('PLN')
const theme = ref('system')
const demo = ref(false)

const categories = [
  { name: 'Home', spent: 2410, plan: 2600 },
  { name: 'Food', spent: 1385, plan: 1500 },
  { name: 'Transport', spent: 312, plan: 400 },
  { name: 'Fun', spent: 525, plan: 450 },
]
const zl = (n: number) => n.toLocaleString('pl-PL').replace(/ /g, ' ') + ' zł'
</script>

<template>
  <TooltipProvider>
    <div class="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <header class="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold tracking-tight">Home Budget Planner design system</h1>
          <p class="text-muted-foreground text-sm">
            shadcn-vue (style vega) with the prototype colors. Components live in <code>src/components/ui</code>, colors in <code>src/style.css</code>.
          </p>
        </div>
        <Button variant="outline" @click="dark = !dark">
          <component :is="dark ? SunIcon : MoonIcon" data-icon="inline-start" />
          {{ dark ? 'Light' : 'Dark' }}
        </Button>
      </header>

      <nav aria-label="Sections" class="bg-background/90 sticky top-0 z-10 -mx-4 mb-10 flex flex-wrap gap-x-4 gap-y-1 border-b px-4 py-3 text-sm backdrop-blur sm:-mx-6 sm:px-6">
        <a v-for="[id, label] in sections" :key="id" :href="`#${id}`" class="text-muted-foreground hover:text-foreground">{{ label }}</a>
      </nav>

      <!-- Colors -->
      <section id="colors" class="mb-12 scroll-mt-16">
        <h2 class="mb-1 text-lg font-semibold">Colors</h2>
        <p class="text-muted-foreground mb-4 text-sm">
          Three layers in <code>src/style.css</code>. Temporary values: the prototype's plum. Final colors replace only layer 1.
        </p>
        <ol class="text-muted-foreground mb-8 list-decimal space-y-1 pl-5 text-sm">
          <li><b class="text-foreground font-medium">Primitives</b>: raw palettes, steps 50 (lightest) to 950 (darkest). Same lightness per step in every palette. No meaning.</li>
          <li><b class="text-foreground font-medium">Roles</b>: what a color is for (<code>primary</code>, <code>muted-foreground</code>). Each points to a primitive; dark mode points to other steps. Pairs: <code>x</code> is a background, <code>x-foreground</code> is text on it.</li>
          <li><b class="text-foreground font-medium">Tailwind classes</b>: <code>bg-primary</code>, <code>text-muted-foreground</code>. Code uses only these, never a primitive or a hex value. Tailwind's own palette is switched off, so <code>bg-red-600</code> does nothing.</li>
        </ol>

        <h3 class="mb-3 text-sm font-medium">1. Primitives</h3>
        <div class="mb-8 space-y-3 overflow-x-auto">
          <div v-for="p in palettes" :key="p.name" class="flex min-w-[720px] items-stretch gap-1">
            <span class="w-20 shrink-0 self-center text-sm font-medium">{{ p.name }}</span>
            <div v-for="s in p.steps" :key="s.name" class="flex-1">
              <div class="h-10 rounded-md" :style="{ background: s.hex }" />
              <p class="mt-1 text-[11px] leading-tight"><span class="font-medium">{{ s.step }}</span><br /><span class="text-muted-foreground">{{ s.hex }}</span></p>
            </div>
          </div>
        </div>

        <h3 class="mb-1 text-sm font-medium">2. Roles ({{ mode }})</h3>
        <p class="text-muted-foreground mb-3 text-xs">Switch Light / Dark at the top to see the dark steps.</p>
        <div class="mb-8 space-y-6">
          <div v-for="g in colorGroups" :key="g.title">
            <h4 class="text-muted-foreground mb-2 text-xs font-medium">{{ g.title }}</h4>
            <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div v-for="c in g.colors" :key="c.name" class="flex items-center gap-3 rounded-lg border p-2">
                <div class="size-10 shrink-0 rounded-md border" :style="{ background: `var(--${c.name})` }" />
                <div class="min-w-0 text-sm">
                  <p class="font-medium">{{ c.name }}</p>
                  <p class="text-muted-foreground text-xs">→ {{ primitiveOf(c.name, mode) }} · {{ hexOf(c.name, mode) }}</p>
                  <p class="text-muted-foreground truncate text-xs">{{ c.use }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <h3 class="mb-1 text-sm font-medium">Contrast check ({{ mode }}): {{ failing ? `${failing} failing` : 'all pass' }}</h3>
        <p class="text-muted-foreground mb-3 text-xs">
          WCAG AA: text needs 4.5:1 (1.4.3, WCAG 2.0). Field borders, focus ring, checked controls and bars need 3:1 (1.4.11, WCAG 2.1).
          Calculated here from the tokens, so it updates when colors change.
        </p>
        <div class="overflow-x-auto rounded-lg border">
          <table class="w-full text-sm">
            <thead class="text-muted-foreground text-left text-xs">
              <tr class="border-b"><th class="p-2 font-medium">Sample</th><th class="p-2 font-medium">Where</th><th class="p-2 font-medium">Role on role</th><th class="p-2 text-right font-medium">Ratio</th><th class="p-2 text-right font-medium">Needs</th><th class="p-2 font-medium">Result</th></tr>
            </thead>
            <tbody>
              <tr v-for="(c, i) in checks" :key="i" class="border-b last:border-0">
                <td class="p-2">
                  <span class="inline-flex h-7 w-14 items-center justify-center rounded border text-xs font-medium" :style="{ background: c.bgHex, color: c.fgHex, borderColor: c.min === 3 ? c.fgHex : 'transparent' }">Aa</span>
                </td>
                <td class="p-2">{{ c.use }}</td>
                <td class="text-muted-foreground p-2 text-xs">{{ c.fg }} on {{ c.bg }}</td>
                <td class="p-2 text-right tabular-nums">{{ c.ratio.toFixed(2) }}</td>
                <td class="text-muted-foreground p-2 text-right tabular-nums">{{ c.min }}</td>
                <td class="p-2" :class="c.ok ? '' : 'text-destructive font-medium'">{{ c.ok ? 'Pass' : 'Fail' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <Separator class="mb-12" />

      <!-- Type -->
      <section id="type" class="mb-12 scroll-mt-16">
        <h2 class="mb-1 text-lg font-semibold">Type, corners, spacing</h2>
        <p class="text-muted-foreground mb-4 text-sm">One font: Inter. Amounts use <code>tabular-nums</code>, so digits line up in columns.</p>
        <div class="divide-y rounded-lg border">
          <div class="flex items-baseline justify-between gap-4 p-3"><span class="text-3xl font-semibold tracking-tight tabular-nums">{{ zl(3818) }}</span><span class="text-muted-foreground text-xs">Key amount · text-3xl semibold</span></div>
          <div class="flex items-baseline justify-between gap-4 p-3"><span class="text-2xl font-semibold tracking-tight">Page title</span><span class="text-muted-foreground text-xs">text-2xl semibold</span></div>
          <div class="flex items-baseline justify-between gap-4 p-3"><span class="text-lg font-semibold">Section title</span><span class="text-muted-foreground text-xs">text-lg semibold</span></div>
          <div class="flex items-baseline justify-between gap-4 p-3"><span class="text-sm">Body text, labels, buttons</span><span class="text-muted-foreground text-xs">text-sm</span></div>
          <div class="flex items-baseline justify-between gap-4 p-3"><span class="text-muted-foreground text-xs">Hints, "Step 3 of 14"</span><span class="text-muted-foreground text-xs">text-xs muted</span></div>
        </div>
        <ul class="text-muted-foreground mt-4 list-disc space-y-1 pl-5 text-sm">
          <li>Corner radius is small: 8 px on cards and windows, a little less on buttons and fields. No pill shapes.</li>
          <li>Flat surfaces: a thin border instead of shadows, no gradients, no decorative shapes.</li>
          <li>Spacing follows Tailwind's 4 px steps; sections are 48 px apart.</li>
        </ul>
      </section>

      <Separator class="mb-12" />

      <!-- Buttons -->
      <section id="buttons" class="mb-12 scroll-mt-16">
        <h2 class="mb-1 text-lg font-semibold">Buttons</h2>
        <p class="text-muted-foreground mb-4 text-sm">Six variants, three sizes. One primary button per screen.</p>
        <ul class="text-muted-foreground mb-4 list-disc space-y-1 pl-5 text-sm">
          <li><b class="text-foreground font-medium">Default</b>: the main action (Save changes, Log in, Next).</li>
          <li><b class="text-foreground font-medium">Outline</b>: the second action next to it (Cancel, Back).</li>
          <li><b class="text-foreground font-medium">Secondary</b>: a side action that should still be found (Use demo data).</li>
          <li><b class="text-foreground font-medium">Ghost</b>: quiet actions (Skip tour, icon buttons in rows).</li>
          <li><b class="text-foreground font-medium">Destructive</b>: deleting; always asks first.</li>
          <li><b class="text-foreground font-medium">Link</b>: text actions in menus or sentences (Take the tour again, Log out).</li>
          <li>An icon sits before the label. Icon-only buttons have a hidden label and a tooltip.</li>
        </ul>
        <div class="space-y-4">
          <div class="flex flex-wrap items-center gap-2">
            <Button>Save changes</Button>
            <Button variant="outline">Cancel</Button>
            <Button variant="secondary">Use demo data</Button>
            <Button variant="ghost">Skip tour</Button>
            <Button variant="destructive">Delete account</Button>
            <Button variant="link">Take the tour again</Button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Button size="sm">Small</Button>
            <Button>Default</Button>
            <Button size="lg">Large</Button>
            <Button disabled>Disabled</Button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Button><PlusIcon data-icon="inline-start" />Add expense</Button>
            <Button variant="outline"><DownloadIcon data-icon="inline-start" />Download backup</Button>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button variant="ghost" size="icon"><Trash2Icon /><span class="sr-only">Delete line</span></Button>
              </TooltipTrigger>
              <TooltipContent>Delete line</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </section>

      <Separator class="mb-12" />

      <!-- Form fields -->
      <section id="fields" class="mb-12 scroll-mt-16">
        <h2 class="mb-1 text-lg font-semibold">Form fields</h2>
        <p class="text-muted-foreground mb-4 text-sm">The label is always visible, also on phones. Every field is 36 px high; select arrows sit in the same place.</p>
        <ul class="text-muted-foreground mb-4 list-disc space-y-1 pl-5 text-sm">
          <li>Label above the field; never a placeholder instead of a label.</li>
          <li>A hint goes under the field; an error replaces it in red and says how to fix it.</li>
          <li>Select: styled list on computers; the phone-style select opens the phone's own picker.</li>
          <li>Switch for things that apply at once; checkbox inside forms saved with a button; radio for 2–4 visible choices.</li>
        </ul>
        <div class="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel for="name">Name</FieldLabel>
            <Input id="name" model-value="Ewa" />
          </Field>
          <Field>
            <FieldLabel for="amount">Amount</FieldLabel>
            <Input id="amount" inputmode="decimal" model-value="1 300" />
            <FieldDescription>Planned for December.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel for="currency">Currency (select)</FieldLabel>
            <Select v-model="currency">
              <SelectTrigger id="currency" class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="PLN">PLN</SelectItem>
                <SelectItem value="EUR">EUR</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel for="currency-native">Currency (phone-style select)</FieldLabel>
            <NativeSelect id="currency-native" v-model="nativeCurrency" class="w-full">
              <option value="PLN">PLN</option>
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
            </NativeSelect>
          </Field>
          <Field data-invalid="true">
            <FieldLabel for="password">Password</FieldLabel>
            <Input id="password" type="password" model-value="abc" aria-invalid="true" />
            <FieldError>At least 8 characters, 1 letter, 1 number and 1 special character.</FieldError>
          </Field>
          <Field>
            <FieldLabel for="note">Note</FieldLabel>
            <Textarea id="note" placeholder="Optional" />
          </Field>
        </div>

        <div class="mt-8 grid gap-6 sm:grid-cols-2">
          <div class="space-y-3">
            <div class="flex items-center gap-2">
              <Checkbox id="remember" :default-value="true" />
              <Label for="remember">Remember me</Label>
            </div>
            <div class="flex items-center gap-2">
              <Switch id="demo" v-model="demo" />
              <Label for="demo">Show demo data</Label>
            </div>
          </div>
          <div>
            <Label class="mb-3 block">Theme</Label>
            <RadioGroup v-model="theme" class="flex flex-wrap gap-4">
              <div class="flex items-center gap-2"><RadioGroupItem id="t-light" value="light" /><Label for="t-light">Light</Label></div>
              <div class="flex items-center gap-2"><RadioGroupItem id="t-dark" value="dark" /><Label for="t-dark">Dark</Label></div>
              <div class="flex items-center gap-2"><RadioGroupItem id="t-system" value="system" /><Label for="t-system">System</Label></div>
            </RadioGroup>
          </div>
        </div>
      </section>

      <Separator class="mb-12" />

      <!-- Cards, progress, tabs -->
      <section id="cards" class="mb-12 scroll-mt-16">
        <h2 class="mb-1 text-lg font-semibold">Cards, progress bars, tabs</h2>
        <p class="text-muted-foreground mb-4 text-sm">Progress bars stay flat for now.</p>
        <ul class="text-muted-foreground mb-4 list-disc space-y-1 pl-5 text-sm">
          <li>Progress bars use the series color; over plan, the bar and the amount turn red. The bar stops at full.</li>
          <li>Status is said in text next to the number, not in colored pills. Badges are for quiet labels only (Demo).</li>
          <li>Alerts: neutral for information, red only for errors.</li>
        </ul>
        <Tabs default-value="mine" class="mb-4">
          <TabsList>
            <TabsTrigger value="mine">My data</TabsTrigger>
            <TabsTrigger value="demo">Demo data</TabsTrigger>
          </TabsList>
          <TabsContent value="mine" />
          <TabsContent value="demo" />
        </Tabs>
        <div class="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>December 2026</CardTitle>
              <CardDescription>Income {{ zl(8450) }} · Spent {{ zl(4632) }}</CardDescription>
            </CardHeader>
            <CardContent>
              <p class="text-muted-foreground text-sm">Left this month</p>
              <p class="text-3xl font-semibold tracking-tight tabular-nums">{{ zl(3818) }}</p>
            </CardContent>
            <CardFooter class="gap-2">
              <Button size="sm">Add expense</Button>
              <Button size="sm" variant="outline">See plan</Button>
            </CardFooter>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Categories</CardTitle>
            </CardHeader>
            <CardContent class="space-y-4">
              <div v-for="c in categories" :key="c.name">
                <div class="mb-1.5 flex justify-between text-sm">
                  <span class="font-medium">{{ c.name }}</span>
                  <span class="text-muted-foreground tabular-nums">
                    <span :class="c.spent > c.plan ? 'text-destructive font-medium' : 'text-foreground'">{{ zl(c.spent) }}</span> / {{ zl(c.plan) }}
                  </span>
                </div>
                <Progress
                  :model-value="Math.min(100, (c.spent / c.plan) * 100)"
                  :aria-label="`${c.name}: ${zl(c.spent)} of ${zl(c.plan)}`"
                  :class="['h-2', c.spent > c.plan ? '[&>[data-slot=progress-indicator]]:bg-destructive' : '[&>[data-slot=progress-indicator]]:bg-expenses']"
                />
              </div>
            </CardContent>
          </Card>
        </div>
        <div class="mt-4 flex flex-wrap gap-2">
          <Badge>Default</Badge>
          <Badge variant="secondary">Demo</Badge>
          <Badge variant="outline">Planned</Badge>
          <Badge variant="destructive">Over plan</Badge>
        </div>
        <div class="mt-4 grid gap-4 md:grid-cols-2">
          <Alert>
            <InfoIcon />
            <AlertTitle>Example lines from 2025</AlertTitle>
            <AlertDescription>You can remove them from this budget.</AlertDescription>
          </Alert>
          <Alert variant="destructive">
            <TriangleAlertIcon />
            <AlertTitle>Backup could not be read</AlertTitle>
            <AlertDescription>Choose a .json file made by this app.</AlertDescription>
          </Alert>
        </div>
      </section>

      <Separator class="mb-12" />

      <!-- Overlays -->
      <section id="overlays" class="mb-12 scroll-mt-16">
        <h2 class="mb-1 text-lg font-semibold">Menus, windows, tour</h2>
        <p class="text-muted-foreground mb-4 text-sm">Click each one to open it.</p>
        <ul class="text-muted-foreground mb-4 list-disc space-y-1 pl-5 text-sm">
          <li>Dialog: a question with two answers (Stay / Leave). Esc and clicking outside mean "stay".</li>
          <li>Alert dialog: before something that can't be undone. It closes only with a button.</li>
          <li>Tour: a popover next to the element on computers, a bottom sheet on phones. "Skip tour" is quiet gray text.</li>
        </ul>
        <div class="flex flex-wrap gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button variant="outline"><UserIcon data-icon="inline-start" />Account</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" class="w-52">
              <DropdownMenuLabel>Ewa</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem><SettingsIcon />Settings</DropdownMenuItem>
              <DropdownMenuItem>Take the tour again</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem><LogOutIcon />Log out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Dialog>
            <DialogTrigger as-child><Button variant="outline">Unsaved changes</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Leave without saving?</DialogTitle>
                <DialogDescription>Your changes in Settings will be lost.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose as-child><Button variant="outline">Stay</Button></DialogClose>
                <DialogClose as-child><Button>Leave</Button></DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <AlertDialog>
            <AlertDialogTrigger as-child><Button variant="destructive">Delete account</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                <AlertDialogDescription>Your budget and settings will be deleted. This cannot be undone.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive">Delete account</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Popover>
            <PopoverTrigger as-child><Button variant="outline">Tour step (desktop)</Button></PopoverTrigger>
            <PopoverContent class="w-72">
              <p class="text-muted-foreground mb-1 text-xs">Step 3 of 14</p>
              <p class="mb-1 font-medium">Plan your month</p>
              <p class="text-muted-foreground mb-4 text-sm">Each line has a planned amount. Fill in what you really spent at the end of the month.</p>
              <div class="flex items-center justify-between">
                <Button variant="ghost" size="sm" class="text-muted-foreground">Skip tour</Button>
                <div class="flex gap-2">
                  <Button variant="outline" size="sm">Back</Button>
                  <Button size="sm">Next</Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <Sheet>
            <SheetTrigger as-child><Button variant="outline">Tour step (phone)</Button></SheetTrigger>
            <SheetContent side="bottom">
              <SheetHeader>
                <p class="text-muted-foreground text-xs">Step 3 of 14</p>
                <SheetTitle>Plan your month</SheetTitle>
                <SheetDescription>Each line has a planned amount. Fill in what you really spent at the end of the month.</SheetDescription>
              </SheetHeader>
              <SheetFooter class="flex-row items-center justify-between">
                <Button variant="ghost" size="sm" class="text-muted-foreground">Skip tour</Button>
                <div class="flex gap-2">
                  <Button variant="outline" size="sm">Back</Button>
                  <Button size="sm">Next</Button>
                </div>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>
      </section>

      <Separator class="mb-12" />

      <!-- Icons -->
      <section id="icons" class="mb-12 scroll-mt-16">
        <h2 class="mb-1 text-lg font-semibold">Icons</h2>
        <p class="text-muted-foreground mb-4 text-sm">
          Lucide, outline, line width 1.5, in the text color. Add new ones by their Lucide name in <code>src/components/icons.ts</code>; they appear here on their own.
        </p>
        <ul class="text-muted-foreground mb-4 list-disc space-y-1 pl-5 text-sm">
          <li>Icons sit next to a label; no icon in a filled circle and no decorative icons.</li>
          <li>Exception: the Google button keeps Google's colored logo.</li>
        </ul>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          <div v-for="i in iconList" :key="i.name" class="flex flex-col items-center gap-2 rounded-lg border p-3">
            <component :is="i.component" class="size-5" />
            <span class="text-muted-foreground text-xs">{{ i.name }}</span>
          </div>
        </div>
      </section>
    </div>
  </TooltipProvider>
</template>
