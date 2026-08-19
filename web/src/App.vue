<script setup>
import { ref, computed, onMounted } from 'vue'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Tabs from 'primevue/tabs'
import TabList from 'primevue/tablist'
import Tab from 'primevue/tab'
import TabPanels from 'primevue/tabpanels'
import TabPanel from 'primevue/tabpanel'
import { useAuth } from './auth/useAuth.js'
import TicketList from './components/TicketList.vue'
import CustomerList from './components/CustomerList.vue'

const { user, isAuthenticated, login, handleCallback, logout } = useAuth()

// Prefer the friendly name; fall back to handle/email, and only to the id as a last resort.
const displayName = computed(() => {
  const u = user.value
  return u ? (u.name || u.handle || u.email || u.id) : ''
})

const authError = ref(null)
const busy = ref(false)

// No router: we only have two paths. If Corteza redirected us to /callback, finish the
// PKCE exchange, then clean the URL back to '/' so a refresh doesn't re-run a used code.
onMounted(async () => {
  if (window.location.pathname === '/callback') {
    busy.value = true
    try {
      await handleCallback()
      window.history.replaceState({}, '', '/')
    } catch (e) {
      authError.value = e.message
    } finally {
      busy.value = false
    }
  }
})
</script>

<template>
  <main class="page">
    <header class="page__header">
      <h1 class="page__title">Support Ticket Manager</h1>
      <div v-if="isAuthenticated" class="page__user">
        <!-- displayName is the friendly name; user.id (JWT sub) is still the audit identity behind it -->
        <span class="page__user-id">Signed in as <strong>{{ displayName }}</strong></span>
        <Button label="Log out" icon="pi pi-sign-out" severity="secondary" size="small" @click="logout" />
      </div>
    </header>

    <p v-if="busy">Completing sign-in…</p>
    <p v-if="authError" role="alert" style="color: #b00;">Sign-in failed: {{ authError }}</p>

    <section v-if="!isAuthenticated && !busy" class="login">
      <Card class="login__card">
        <template #content>
          <i class="pi pi-ticket login__icon" aria-hidden="true" />
          <h2 class="login__title">Welcome</h2>
          <p class="login__text">Sign in with your Corteza account to view and manage support tickets.</p>
          <Button label="Log in with Corteza" icon="pi pi-sign-in" @click="login" />
        </template>
      </Card>
    </section>

    <section v-else-if="isAuthenticated">
      <!-- PrimeVue Tabs gives a keyboard-accessible role="tablist" (arrow-key roving focus)
           for free — cleaner than hand-rolled buttons, and the two modules stay separate. -->
      <Tabs value="tickets">
        <TabList>
          <Tab value="tickets">Tickets</Tab>
          <Tab value="customers">Customers</Tab>
        </TabList>
        <TabPanels>
          <TabPanel value="tickets"><TicketList /></TabPanel>
          <TabPanel value="customers"><CustomerList /></TabPanel>
        </TabPanels>
      </Tabs>
    </section>
  </main>
</template>

<style>
/* Global, minimal layout polish — no framework, no Aura customization. */
body {
  margin: 0;
  background: #f4f5f7;               /* soft page surface instead of stark white */
  color: #1f2937;
  font-family: system-ui, -apple-system, sans-serif;
}
.page { max-width: 900px; margin: 0 auto; padding: 1.5rem 1rem 3rem; }
.page__header {
  display: flex; flex-wrap: wrap; gap: .5rem 1rem;
  justify-content: space-between; align-items: center; margin-bottom: 1.5rem;
}
.page__title { margin: 0; font-size: 1.5rem; }
.page__user { display: flex; gap: .75rem; align-items: center; }
.page__user-id { color: #6b7280; font-size: .875rem; }

/* Login view: a centered card instead of a bare button. */
.login { display: flex; justify-content: center; margin-top: 3rem; }
.login__card { width: 100%; max-width: 24rem; text-align: center; }
.login__icon { font-size: 2.5rem; color: var(--p-primary-color); display: block; margin-bottom: .5rem; }
.login__title { margin: 0 0 .25rem; }
.login__text { color: #6b7280; margin: 0 0 1.25rem; }

/* --- Narrow-width (<=700px) card layout for the ticket/customer tables --------------
   On phones a wide multi-column table forces horizontal scrolling and hides the
   Actions column off-screen. Below the breakpoint we restyle the SAME DataTable into
   stacked cards: the header row is dropped and each cell becomes a "Label: value" line,
   the label coming from the data-label attribute we put on every <td>. This keeps every
   field — including edit/delete — visible without any sideways scrolling.
   (Global, unscoped, so both TicketList and CustomerList get it via .list__table.) */
@media (max-width: 700px) {
  .list__table .p-datatable-thead { display: none; }

  .list__table .p-datatable-tbody > tr {
    display: block;
    margin-bottom: .75rem;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    overflow: hidden;
  }

  .list__table .p-datatable-tbody > tr > td {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    width: auto !important;          /* override the Actions column's fixed 8rem */
    text-align: right;
    border: none;
    border-bottom: 1px solid #f1f2f4;
    padding: .55rem .75rem;
  }
  .list__table .p-datatable-tbody > tr > td:last-child { border-bottom: none; }

  /* The column name, taken from data-label, sits on the left of each line. */
  .list__table .p-datatable-tbody > tr > td::before {
    content: attr(data-label);
    font-weight: 600;
    color: #6b7280;
    text-align: left;
    margin-right: auto;
  }
  /* Actions needs no label; let the buttons occupy the row. */
  .list__table .p-datatable-tbody > tr > td[data-label="Actions"]::before { content: ""; }
}
</style>
