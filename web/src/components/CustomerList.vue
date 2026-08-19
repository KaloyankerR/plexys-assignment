<script setup>
// Customer management view (the CRUD bonus) — mirrors TicketList.
import { ref, onMounted, useTemplateRef } from 'vue'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Card from 'primevue/card'
import ConfirmDialog from 'primevue/confirmdialog'
import { useConfirm } from 'primevue/useconfirm'
import { useCustomers } from '../composables/useCustomers.js'
import { useAuth } from '../auth/useAuth.js'
import CustomerDialog from './CustomerDialog.vue'

// customers are already mapped (record -> customer) by useCustomers; the table binds plain fields.
const { customers, loading, error, loadCustomers, createCustomer, updateCustomer, deleteCustomer } = useCustomers()
const { user } = useAuth()
const confirm = useConfirm()

const dialogVisible = ref(false)
const editingCustomer = ref(null) // null = create mode
const writeError = ref(null)

// A stable focus anchor. After a create/edit/delete the list RELOADS and replaces the row
// DOM, so the button that opened the dialog is detached and focus would fall to <body>.
// We return focus to this always-present "New customer" button to keep a keyboard user anchored.
const newBtn = useTemplateRef('newBtn')
function refocusNewButton() {
  // PrimeVue Button exposes its root element via $el.
  newBtn.value?.$el?.focus()
}

onMounted(() => { loadCustomers() })

// Owner is a user id. We can name the current user from the token; other users would need a
// system-user lookup (listed under "what's next"). Falls back to the id.
function ownerLabel(ownerId) {
  const u = user.value
  if (u && ownerId === u.id) return u.name || u.handle || u.id
  return ownerId
}
function formatDateTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString()
}

function openCreate() {
  editingCustomer.value = null
  dialogVisible.value = true
}
function openEdit(customer) {
  editingCustomer.value = customer
  dialogVisible.value = true
}

// Save handler for BOTH create and edit: presence of an id decides which.
async function onSave(customer) {
  writeError.value = null
  try {
    if (customer.id) await updateCustomer(customer)
    else await createCustomer(customer)
  } catch (e) {
    writeError.value = e.message
  } finally {
    refocusNewButton() // list reloaded -> trigger row is gone; re-anchor focus
  }
}

// Accessible confirm before delete (PrimeVue ConfirmDialog: focus-trapped, Esc to cancel).
function confirmDelete(customer) {
  confirm.require({
    header: 'Delete customer',
    message: `Delete "${customer.name}"? This cannot be undone.`,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Delete',
    acceptProps: { severity: 'danger' },
    rejectLabel: 'Cancel',
    accept: async () => {
      writeError.value = null
      try {
        await deleteCustomer(customer.id)
      } catch (e) {
        writeError.value = e.message
      } finally {
        refocusNewButton()
      }
    },
  })
}
</script>

<template>
  <div>
  <Card>
    <template #title>
      <div class="list__head">
        <span>Customers</span>
        <Button ref="newBtn" label="New customer" icon="pi pi-plus" @click="openCreate" />
      </div>
    </template>
    <template #content>
      <p v-if="error" role="alert" class="list__error">Failed to load customers: {{ error }}</p>
      <p v-if="writeError" role="alert" class="list__error">Action failed: {{ writeError }}</p>

      <div class="list__table">
      <!-- aria-label gives the table an accessible name for screen readers. -->
      <DataTable :value="customers" :loading="loading" dataKey="id" stripedRows
                 :pt="{ table: { 'aria-label': 'Customers' } }">
        <!-- data-label drives the mobile card-stack layout (see App.vue CSS). -->
        <template #empty>No customers yet.</template>
        <Column field="name" header="Name" :pt="{ bodyCell: { 'data-label': 'Name' } }" />
        <Column field="email" header="Email" :pt="{ bodyCell: { 'data-label': 'Email' } }" />
        <Column header="Owner" :pt="{ bodyCell: { 'data-label': 'Owner' } }">
          <template #body="{ data }">{{ ownerLabel(data.ownerId) }}</template>
        </Column>
        <Column header="Created" :pt="{ bodyCell: { 'data-label': 'Created' } }">
          <template #body="{ data }">{{ formatDateTime(data.createdAt) }}</template>
        </Column>
        <Column header="Actions" style="width: 8rem;" :pt="{ bodyCell: { 'data-label': 'Actions' } }">
          <template #body="{ data }">
            <!-- Per-row labels include the name so rows aren't announced identically. -->
            <Button icon="pi pi-pencil" text rounded :aria-label="`Edit customer: ${data.name}`" @click="openEdit(data)" />
            <Button icon="pi pi-trash" text rounded severity="danger" :aria-label="`Delete customer: ${data.name}`" @click="confirmDelete(data)" />
          </template>
        </Column>
      </DataTable>
      </div>
    </template>
  </Card>

    <CustomerDialog v-model:visible="dialogVisible" :customer="editingCustomer" @save="onSave" />
    <ConfirmDialog />
  </div>
</template>

<style scoped>
.list__head {
  display: flex; flex-wrap: wrap; gap: .5rem;
  justify-content: space-between; align-items: center;
}
.list__error { color: #b00020; margin: 0 0 .75rem; }
/* Let the table scroll horizontally at narrow widths instead of overflowing the page. */
.list__table { overflow-x: auto; }
</style>
