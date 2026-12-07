<script setup lang="ts">
// Settings (under the avatar): tabs Profile, Preferences, Categories, Places, Goals, Data.
// The open tab is in the address (/settings/categories), so reload and Back keep it.
// Phones: the tab row wraps to two lines, names never cut.
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { t } from '@/i18n'
import { demoMode } from '@/budget/store'
import ProfileTab from './ProfileTab.vue'
import PreferencesTab from './PreferencesTab.vue'
import CategoriesTab from './CategoriesTab.vue'
import PlacesTab from './PlacesTab.vue'
import GoalsTab from './GoalsTab.vue'
import DataTab from './DataTab.vue'

const TABS = ['profile', 'preferences', 'categories', 'places', 'goals', 'data'] as const
type Tab = (typeof TABS)[number]
const fromPath = (): Tab => {
  const part = location.pathname.split('/')[2] as Tab
  return TABS.includes(part) ? part : 'profile'
}
const tab = ref<Tab>(fromPath())
window.addEventListener('popstate', () => location.pathname.startsWith('/settings') && (tab.value = fromPath()))
watch(tab, (v) => {
  const path = `/settings/${v}`
  if (location.pathname !== path) history.pushState(null, '', path)
})
// Phones: the tabs scroll sideways in one row (owner, 6 Dec 2026). A soft fade shows on the side with more tabs;
// the open tab is scrolled into view.
const strip = ref<HTMLElement | null>(null)
const more = ref({ left: false, right: false })
function edges() {
  const el = strip.value
  if (el) more.value = { left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }
}
function showOpen() {
  const el = strip.value
  const open = el?.querySelector<HTMLElement>('[data-state=active]')
  if (el && open) {
    const a = open.offsetLeft - el.offsetLeft, b = a + open.offsetWidth
    const max = el.scrollWidth - el.clientWidth
    const to = a < el.scrollLeft + 16 ? a - 16 : b > el.scrollLeft + el.clientWidth - 16 ? b - el.clientWidth + 16 : el.scrollLeft
    el.scrollLeft = to < 8 ? 0 : to > max - 8 ? max : to // near an end: go all the way
  }
  edges()
}
watch(tab, () => nextTick(showOpen))
onMounted(() => { showOpen(); addEventListener('resize', edges) })
onBeforeUnmount(() => removeEventListener('resize', edges))
const fade = () => {
  const l = more.value.left ? 'transparent, black 2rem' : 'black'
  const r = more.value.right ? 'black calc(100% - 2rem), transparent' : 'black'
  return { maskImage: `linear-gradient(to right, ${l}, ${r})` }
}
const panels = { profile: ProfileTab, preferences: PreferencesTab, categories: CategoriesTab, places: PlacesTab, goals: GoalsTab, data: DataTab }
</script>

<template>
  <div class="mx-auto max-w-7xl px-4 py-4 sm:py-6">
    <h1 class="text-2xl font-semibold tracking-tight">{{ t('settings.title') }}</h1>
    <p v-if="demoMode" class="text-muted-foreground mt-1 text-sm">{{ t('settings.demoNote') }}</p>
    <Tabs v-model="tab" class="mt-4">
      <div ref="strip" class="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden" :style="fade()" @scroll.passive="edges">
        <TabsList :aria-label="t('settings.tabsLabel')" class="w-max">
          <TabsTrigger v-for="k in TABS" :key="k" :value="k" class="flex-none">{{ t(`settings.tabs.${k}`) }}</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent v-for="k in TABS" :key="k" :value="k" class="mt-3">
        <component :is="panels[k]" />
      </TabsContent>
    </Tabs>
  </div>
</template>
