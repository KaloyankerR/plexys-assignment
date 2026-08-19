import { createApp } from 'vue'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import Aura from '@primevue/themes/aura'
import 'primeicons/primeicons.css'
import App from './App.vue'

// PrimeVue 4 needs a theme "preset". We use the stock Aura preset and do NOT
// customize it — CLAUDE.md says default styling, don't theme.
// ConfirmationService powers the accessible confirm dialog used before delete.
// darkModeSelector is a class we never add to <html>, so Aura renders in its LIGHT mode
// consistently instead of following the OS (which caused dark table + white page mismatch).
// We're not customizing colors — still stock Aura, just pinned to one mode.
createApp(App)
  .use(PrimeVue, { theme: { preset: Aura, options: { darkModeSelector: '.app-dark' } } })
  .use(ConfirmationService)
  .mount('#app')
