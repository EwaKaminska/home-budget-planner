<script setup lang="ts">
// The tour on screen: a modal layer that dims the page with a hole (spotlight) around the part a card talks about.
// Computers: a card next to that part, always inside the window (16 px from every edge; when nothing fits around the
// part it goes to the side or to the bottom of the window; long text scrolls inside the card).
// Phones (< 640 px): a bottom sheet; the page scrolls so the part sits above it. When the part can't be above it
// (the add button fixed at the bottom, the chart at the end of the page) the sheet moves to the top of the screen.
// Gestures on the sheet (step 4 decision): swipe left = next, right = back, down = close (up for a sheet at the top),
// the last only after a long swipe (≥ 180 px and 60 % of the sheet), so a scroll that goes too far doesn't end the
// tour. A thumb on the sheet never scrolls the page.
// Keyboard: ← → move, Esc = Skip tour.
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { t } from '@/i18n'
import { STEPS, endTour, setExpensesView, tourOpen, visible, type TourEnd } from './tour'

const PHONE = 640
const EDGE = 16 // the card never comes closer to the window's edge
const GAP = 12 // between the part and the card
const PAD = 6 // the spotlight around the part

const dialog = ref<HTMLDialogElement>()
const card = ref<HTMLElement>()
const title = ref<HTMLElement>()
const index = ref(0)
const phone = ref(innerWidth < PHONE)
const step = computed(() => STEPS[index.value]!)
const last = computed(() => index.value === STEPS.length - 1)
const spot = ref<{ left: number; top: number; width: number; height: number } | null>(null)
const pos = reactive({ left: 0, top: 0, arrow: null as null | { x: number; up: boolean }, ready: false })
const drag = ref(0) // the sheet follows the finger towards the edge it closes to
const sheetTop = ref(false) // phones: the sheet at the top of the screen

function findTarget(): Element | null {
  const tg = step.value.target
  return !tg ? null : typeof tg === 'string' ? visible(tg) : tg()
}
/** Bottom of the bars that stay on top of the page (header, the month row on computers). */
function topSafe() {
  let bottom = 0
  for (const el of document.querySelectorAll('[data-tour-sticky]')) {
    const r = el.getBoundingClientRect()
    if (r.height && r.top <= 1 && getComputedStyle(el).position === 'sticky') bottom = Math.max(bottom, r.bottom)
  }
  return bottom
}
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

/** Scrolls the page so the part (and on computers its card) fits in the window. */
async function bringIntoView(el: Element) {
  const area = () => {
    const top = topSafe() + EDGE
    const bottom = innerHeight - (phone.value ? (card.value?.offsetHeight ?? 0) + EDGE : EDGE)
    return { top, bottom, cardH: phone.value ? 0 : (card.value?.offsetHeight ?? 0) + GAP }
  }
  // the top of the page first: parts near it (and in the sticky right column) are best seen there
  window.scrollTo(0, 0)
  await frame()
  if (el.closest('[data-tour-sticky]')) return
  let r = el.getBoundingClientRect()
  let a = area()
  if (r.top >= a.top && r.bottom + a.cardH <= a.bottom) return
  for (let pass = 0; pass < 2; pass++) {
    r = el.getBoundingClientRect()
    a = area()
    const room = a.bottom - a.top
    const want = r.height + a.cardH <= room ? a.top + (room - r.height - a.cardH) / 2 : a.top
    window.scrollTo(0, Math.max(0, scrollY + r.top - want))
    await frame()
  }
}

function place() {
  phone.value = innerWidth < PHONE
  const el = findTarget()
  const c = card.value
  if (!c) return
  const vw = innerWidth
  const vh = innerHeight
  const w = c.offsetWidth
  const h = c.offsetHeight
  pos.arrow = null
  sheetTop.value = false
  if (!el) {
    spot.value = null
    pos.left = (vw - w) / 2
    pos.top = phone.value ? 0 : Math.max(EDGE, (vh - h) / 2)
    pos.ready = true
    return
  }
  const r = el.getBoundingClientRect()
  // phones: the sheet goes to the top when the part can't sit above it but fits under a sheet at the top
  if (phone.value) sheetTop.value = r.bottom + PAD > vh - h && r.top - PAD >= h
  // the hole, cut to the window (and to the room the sheet leaves on phones)
  const floor = phone.value && !sheetTop.value ? vh - h : vh
  // never over the bars that stay on top (unless the part is in them)
  const ceiling = phone.value && sheetTop.value ? h : el.closest('[data-tour-sticky]') ? 0 : topSafe()
  const sTop = Math.max(ceiling, r.top - PAD)
  const sBottom = Math.min(floor, r.bottom + PAD)
  spot.value = { left: r.left - PAD, top: sTop, width: r.width + PAD * 2, height: Math.max(0, sBottom - sTop) }
  if (phone.value) {
    pos.ready = true
    return
  }
  const clampX = (x: number) => Math.min(Math.max(EDGE, x), vw - w - EDGE)
  const clampY = (y: number) => Math.min(Math.max(EDGE, y), vh - h - EDGE)
  const below = sBottom + GAP
  const above = sTop - GAP - h
  if (below + h <= vh - EDGE) {
    pos.top = below
    pos.left = clampX(r.left)
    pos.arrow = { x: arrowX(r), up: true }
  } else if (above >= EDGE) {
    pos.top = above
    pos.left = clampX(r.left)
    pos.arrow = { x: arrowX(r), up: false }
  } else if (r.right + PAD + GAP + w <= vw - EDGE) {
    pos.left = r.right + PAD + GAP
    pos.top = clampY(sTop)
  } else if (r.left - PAD - GAP - w >= EDGE) {
    pos.left = r.left - PAD - GAP - w
    pos.top = clampY(sTop)
  } else {
    // a part as big as the window: the card sits at its bottom, still inside the window
    pos.left = clampX(r.left)
    pos.top = vh - h - EDGE
  }
  pos.ready = true
}
/** The arrow points at the part's start (or its middle when it's small), and stays on the card. */
function arrowX(r: DOMRect) {
  const x = r.left + Math.min(r.width / 2, 32)
  return Math.min(Math.max(x - pos.left, 16), (card.value?.offsetWidth ?? 0) - 24)
}

async function show(i: number) {
  if (i < 0 || i >= STEPS.length) return
  index.value = i
  drag.value = 0
  pos.ready = false
  setExpensesView(step.value.expensesView)
  await nextTick()
  await frame()
  const el = findTarget()
  if (el) await bringIntoView(el)
  else window.scrollTo(0, 0)
  place()
  title.value?.focus({ preventScroll: true })
}
const next = () => show(index.value + 1)
const back = () => show(index.value - 1)
function finish(end: TourEnd) {
  endTour(end)
}

// ---------- open / close ----------
watch(tourOpen, async (open) => {
  if (open) {
    await nextTick()
    dialog.value?.showModal()
    // wait for the Month page with the demo data to be drawn
    await frame()
    await frame()
    show(0)
  } else {
    dialog.value?.close()
    window.scrollTo(0, 0)
  }
})
function onCancel(e: Event) {
  e.preventDefault() // Esc: the tour ends as with Skip tour
  finish('skip')
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowRight' && !last.value) next()
  else if (e.key === 'ArrowLeft' && index.value > 0) back()
}
const onResize = () => tourOpen.value && place()
addEventListener('resize', onResize)
onBeforeUnmount(() => removeEventListener('resize', onResize))

// The page under the tour never scrolls by wheel or finger; only a card whose own text is longer than it scrolls.
function blockScroll(e: Event) {
  const c = card.value
  if (c && c.contains(e.target as Node) && c.scrollHeight > c.clientHeight) return
  e.preventDefault()
}
watch(dialog, (d) => {
  d?.addEventListener('wheel', blockScroll, { passive: false })
  d?.addEventListener('touchmove', blockScroll, { passive: false })
})

// ---------- phone gestures on the sheet ----------
let touch: { x: number; y: number; scroll: number } | null = null
function touchStart(e: TouchEvent) {
  if (!phone.value || e.touches.length > 1) return
  touch = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY, scroll: card.value?.scrollTop ?? 0 }
}
function touchMove(e: TouchEvent) {
  if (!touch) return
  const dx = e.touches[0]!.clientX - touch.x
  const dy = e.touches[0]!.clientY - touch.y
  const toEdge = sheetTop.value ? -dy : dy
  if (toEdge > 0 && toEdge > Math.abs(dx) && touch.scroll === 0) drag.value = dy
}
function touchEnd(e: TouchEvent) {
  if (!touch) return
  const dx = e.changedTouches[0]!.clientX - touch.x
  const dy = e.changedTouches[0]!.clientY - touch.y
  const scrolled = touch.scroll
  touch = null
  drag.value = 0
  const closeAt = Math.max(180, (card.value?.offsetHeight ?? 0) * 0.6)
  const toEdge = sheetTop.value ? -dy : dy
  if (toEdge > closeAt && toEdge > Math.abs(dx) * 2 && scrolled === 0) return finish('skip')
  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    if (dx < 0 && !last.value) next()
    else if (dx > 0 && index.value > 0) back()
  }
}
function touchCancel() {
  touch = null
  drag.value = 0
}

/** Skip tour and Back on the last card: quiet gray text buttons (decision of step 4). */
const quiet = 'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm px-1 py-1 text-sm outline-none focus-visible:ring-3'
const cardStyle = computed(() =>
  phone.value
    ? { transform: drag.value ? `translateY(${drag.value}px)` : '', transition: drag.value ? 'none' : 'transform .2s ease-out' }
    : { left: `${pos.left}px`, top: `${pos.top}px`, maxHeight: `calc(100dvh - ${EDGE * 2}px)` },
)
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-transparent"
      :aria-labelledby="'tour-title'"
      aria-describedby="tour-text"
      @cancel="onCancel"
      @keydown="onKey"
    >
      <!-- dim with a hole; without a part the whole page is dimmed -->
      <div
        class="tour-spot pointer-events-none fixed rounded-lg transition-all duration-200"
        :class="spot ? 'outline-ring outline-2 outline-offset-0' : ''"
        :style="spot ? { left: `${spot.left}px`, top: `${spot.top}px`, width: `${spot.width}px`, height: `${spot.height}px` } : { left: '50%', top: '50%', width: '0', height: '0' }"
      />

      <section
        ref="card"
        class="bg-popover text-popover-foreground fixed overflow-y-auto border shadow-xl"
        :class="[
          phone
            ? sheetTop ? 'inset-x-0 top-0 max-h-[60dvh] touch-none rounded-b-xl px-5 pt-4 pb-2' : 'inset-x-0 bottom-0 max-h-[60dvh] touch-none rounded-t-xl px-5 pt-2 pb-5'
            : 'w-[min(360px,calc(100vw-32px))] rounded-lg p-4',
          pos.ready ? 'opacity-100' : 'opacity-0',
        ]"
        :style="cardStyle"
        @touchstart.passive="touchStart"
        @touchmove.passive="touchMove"
        @touchend="touchEnd"
        @touchcancel="touchCancel"
      >
        <div v-if="phone && !sheetTop" class="bg-muted-foreground/40 mx-auto mb-3 h-1 w-10 rounded-full" aria-hidden="true" />
        <span
          v-if="pos.arrow && !phone"
          class="bg-popover absolute size-3 rotate-45 border"
          :class="pos.arrow.up ? '-top-1.5 border-r-0 border-b-0' : '-bottom-1.5 border-t-0 border-l-0'"
          :style="{ left: `${pos.arrow.x}px` }"
          aria-hidden="true"
        />
        <p v-if="index > 0" class="text-muted-foreground mb-1 text-xs tabular-nums">{{ t('tour.count', { n: index + 1, total: STEPS.length }) }}</p>
        <h2 id="tour-title" ref="title" tabindex="-1" class="text-base font-semibold outline-none">{{ t(`tour.steps.${step.key}.title`) }}</h2>
        <p id="tour-text" class="text-muted-foreground mt-1 text-sm">{{ t(`tour.steps.${step.key}.text`) }}</p>
        <p v-if="phone && index === 0" class="text-muted-foreground mt-2 text-xs">{{ t('tour.swipeHint') }}</p>

        <!-- last card: the same footer as the others (owner, 7 Dec 2026): quiet Back where Skip tour was, the main
             choice where Next was; phones: the two choices one under the other, full width, Back under them -->
        <div v-if="last && phone" class="mt-4 grid gap-2">
          <Button size="lg" @click="finish('own')">{{ t('tour.startOwn') }}</Button>
          <Button size="lg" variant="outline" @click="finish('demo')">{{ t('tour.exploreDemo') }}</Button>
          <button type="button" :class="quiet" class="justify-self-center" @click="back">{{ t('tour.back') }}</button>
        </div>
        <div v-else-if="last" class="mt-4 flex items-center gap-2">
          <button type="button" :class="quiet" class="-ml-1" @click="back">{{ t('tour.back') }}</button>
          <span class="ml-auto" />
          <Button variant="outline" @click="finish('demo')">{{ t('tour.exploreDemo') }}</Button>
          <Button @click="finish('own')">{{ t('tour.startOwn') }}</Button>
        </div>
        <div v-else class="mt-4 flex items-center gap-2">
          <button type="button" :class="quiet" class="-ml-1" @click="finish('skip')">
            {{ t('tour.skip') }}
          </button>
          <span class="ml-auto" />
          <Button v-if="index > 0" variant="outline" @click="back">{{ t('tour.back') }}</Button>
          <Button @click="next">{{ index === 0 ? t('tour.start') : t('tour.next') }}</Button>
        </div>
        <div v-if="phone && sheetTop" class="bg-muted-foreground/40 mx-auto mt-3 h-1 w-10 rounded-full" aria-hidden="true" />
      </section>
    </dialog>
  </Teleport>
</template>

<style scoped>
/* the dim around the hole: one huge shadow in the overlay color (role "overlay", as behind windows) */
.tour-spot {
  box-shadow: 0 0 0 200vmax color-mix(in oklab, var(--overlay) 55%, transparent);
}
</style>
