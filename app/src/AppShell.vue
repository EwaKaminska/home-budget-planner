<script setup lang="ts">
// The app frame: header (home, Month · Year, light/dark, account menu), the demo bar, the page, and messages.
// Pages switch by the address (/, /year, /settings). Login: Supabase Auth (budget/account.ts).
import { computed, nextTick, onMounted, ref } from 'vue'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CloudOffIcon, CompassIcon, EyeIcon, HouseIcon, LogOutIcon, MoonIcon, SettingsIcon, SunIcon, UserIcon } from '@/components/icons'
import ToastHost from '@/components/ToastHost.vue'
import { t } from '@/i18n'
import { closeDemo, connection, demoMode, flushSaves, isDark, openDemo, toggleTheme, unsaved, waitingForData } from '@/budget/store'
import { thisMonth } from '@/budget/dates'
import { profile, shownPhoto } from '@/budget/profile'
import { clearTourPending, logOut, tourPending } from '@/budget/account'
import TourLayer from '@/tour/TourLayer.vue'
import StartWindow from '@/tour/StartWindow.vue'
import { setTourHost, startTour } from '@/tour/tour'
import { auth } from '@/auth/authState'
import MonthView from '@/month/MonthView.vue'
import SettingsView from '@/settings/SettingsView.vue'
import YearView from '@/year/YearView.vue'

type Page = 'month' | 'year' | 'settings'
const pageOf = (path: string): Page => (path.startsWith('/year') ? 'year' : path.startsWith('/settings') ? 'settings' : 'month')
const page = ref<Page>(pageOf(location.pathname))
window.addEventListener('popstate', () => (page.value = pageOf(location.pathname)))
function go(p: Page) {
  page.value = p
  history.pushState(null, '', p === 'month' ? '/' : `/${p}`)
  window.scrollTo(0, 0)
}
const month = ref(thisMonth())
function home() {
  month.value = thisMonth()
  go('month')
}
/** From the Year page: open one month. */
function openMonth(m: string) {
  month.value = m
  go('month')
}
function viewDemo() {
  openDemo()
  home()
}
// The tour runs on the Month page of the current month; it starts by itself once per account, in this tab only.
setTourHost(home)
onMounted(async () => {
  if (!tourPending()) return
  clearTourPending()
  await nextTick()
  startTour()
})
function leave() {
  auth.notice = t('auth.loggedOut')
  void logOut()
}
function leaveDemo() {
  closeDemo()
  home()
}
const nav = computed(() => [
  { id: 'month' as const, label: t('nav.month') },
  { id: 'year' as const, label: t('nav.year') },
])
</script>

<template>
  <TooltipProvider>
    <div class="min-h-dvh">
      <header class="bg-background/95 sticky top-0 z-30 border-b backdrop-blur" data-tour-sticky>
        <div class="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4">
          <a href="/" class="mr-2 flex items-center gap-2 font-semibold" :aria-label="t('app.home')" @click.prevent="home">
            <HouseIcon class="size-5" aria-hidden="true" />
            <span class="hidden sm:inline">{{ t('app.name') }}</span>
          </a>
          <nav :aria-label="t('nav.label')" class="flex gap-1">
            <a
              v-for="n in nav"
              :key="n.id"
              :href="n.id === 'month' ? '/' : `/${n.id}`"
              :aria-current="page === n.id ? 'page' : undefined"
              :data-tour="`nav-${n.id}`"
              class="text-muted-foreground hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground focus-visible:ring-ring/50 rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-3"
              @click.prevent="go(n.id)"
            >
              {{ n.label }}
            </a>
          </nav>
          <div class="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon" @click="toggleTheme">
              <SunIcon v-if="isDark" />
              <MoonIcon v-else />
              <span class="sr-only">{{ isDark ? t('header.themeToLight') : t('header.themeToDark') }}</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger as-child>
                <Button variant="outline" size="icon" class="overflow-hidden rounded-full" data-tour="avatar">
                  <img v-if="shownPhoto()" :src="shownPhoto()" alt="" referrerpolicy="no-referrer" class="size-full object-cover" />
                  <UserIcon v-else />
                  <span class="sr-only">{{ t('header.account') }}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" class="w-56">
                <DropdownMenuLabel class="grid font-normal">
                  <span class="truncate text-sm font-medium">{{ profile.name }}</span>
                  <span class="text-muted-foreground truncate text-xs">{{ profile.email }}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem @select="go('settings')"><SettingsIcon />{{ t('header.settings') }}</DropdownMenuItem>
                <DropdownMenuItem v-if="!demoMode" @select="viewDemo"><EyeIcon />{{ t('header.viewDemo') }}</DropdownMenuItem>
                <DropdownMenuItem v-else @select="leaveDemo"><EyeIcon />{{ t('header.backToMine') }}</DropdownMenuItem>
                <DropdownMenuItem @select="startTour()"><CompassIcon />{{ t('tour.again') }}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem @select="leave"><LogOutIcon />{{ t('header.logOut') }}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <!-- step 12 part 2: no internet (changes wait in this browser), or the server couldn't save -->
        <div v-if="waitingForData || connection === 'offline' || (connection === 'failed' && unsaved)" role="status" class="bg-secondary text-secondary-foreground border-t" data-sync-bar>
          <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 text-sm">
            <CloudOffIcon class="text-warning size-4 shrink-0" aria-hidden="true" />
            <span>{{ waitingForData ? t('sync.waiting') : connection === 'offline' ? t('sync.offline') : t('sync.failed') }}</span>
            <Button v-if="connection === 'failed'" size="sm" variant="outline" class="ml-auto" @click="flushSaves()">{{ t('sync.retry') }}</Button>
          </div>
        </div>
        <div v-if="demoMode" class="bg-secondary text-secondary-foreground border-t">
          <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 text-sm">
            <span>{{ t('demo.bar') }}</span>
            <Button size="sm" variant="outline" class="ml-auto" @click="leaveDemo">{{ t('demo.back') }}</Button>
          </div>
        </div>
      </header>

      <main>
        <MonthView v-if="page === 'month'" v-model:month="month" />
        <SettingsView v-else-if="page === 'settings'" />
        <YearView v-else v-model:month="month" @open-month="openMonth" />
      </main>
      <ToastHost />
      <TourLayer />
      <StartWindow :on-month="page === 'month'" />
    </div>
  </TooltipProvider>
</template>
