<script setup>
import { ref, onMounted, useTemplateRef } from 'vue'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Card from 'primevue/card'
import Tag from 'primevue/tag'
import ConfirmDialog from 'primevue/confirmdialog'
import { useConfirm } from 'primevue/useconfirm'
import { useTickets } from '../composables/useTickets.js'
import { useCustomers } from '../composables/useCustomers.js'
import { useAuth } from '../auth/useAuth.js'
import TicketDialog from './TicketDialog.vue'

// Map each Status/Priority to a PrimeVue Tag severity (built-in colors — no custom theme).
const statusSeverity = { New: 'info', 'In Progress': 'warn', Resolved: 'success', Closed: 'secondary' }
const prioritySeverity = { Low: 'secondary', Medium: 'info', High: 'warn', Urgent: 'danger' }

// tickets are already mapped (record -> ticket) by useTickets; the table binds plain fields.
const { tickets, loading, error, loadTickets, createTicket, updateTicket, deleteTicket } = useTickets()
const { customers, nameById, loadCustomers } = useCustomers()
const { user } = useAuth()
const confirm = useConfirm()

const dialogVisible = ref(false)
const editingTicket = ref(null) // null = create mode
const writeError = ref(null)

// A stable focus anchor. After a create/edit/delete the list RELOADS and replaces the row
// DOM, so the button that opened the dialog is detached and focus would fall to <body>.
// We return focus to this always-present "New ticket" button to keep a keyboard user anchored.
const newBtn = useTemplateRef('newBtn')
function refocusNewButton() {
  newBtn.value?.$el?.focus() // PrimeVue Button exposes its root element via $el
}

// Load tickets + customers together (customers resolve the Customer reference to a name).
onMounted(() => { loadTickets(); loadCustomers() })

// Resolve a Customer record id to its display name (from the small id->name map).
function customerName(id) {
  return id ? (nameById.value[id] ?? '—') : ''
}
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
  editingTicket.value = null
  dialogVisible.value = true
}
function openEdit(ticket) {
  editingTicket.value = ticket
  dialogVisible.value = true
}

// Save handler for BOTH create and edit: presence of an id decides which.
async function onSave(ticket) {
  writeError.value = null
  try {
    if (ticket.id) await updateTicket(ticket)
    else await createTicket(ticket)
  } catch (e) {
    writeError.value = e.message
  } finally {
    refocusNewButton() // list reloaded -> trigger row is gone; re-anchor focus
  }
}

// Accessible confirm before delete (PrimeVue ConfirmDialog: focus-trapped, Esc to cancel).
function confirmDelete(ticket) {
  confirm.require({
    header: 'Delete ticket',
    message: `Delete "${ticket.subject}"? This cannot be undone.`,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Delete',
    acceptProps: { severity: 'danger' },
    rejectLabel: 'Cancel',
    accept: async () => {
      writeError.value = null
      try {
        await deleteTicket(ticket.id)
      } catch (e) {
        writeError.value = e.message
      } finally {
        refocusNewButton()
      }
    },
  })
}

function formatDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString()
}
</script>

<template>
  <div>
  <Card>
    <template #title>
      <div class="list__head">
        <span>Tickets</span>
        <Button ref="newBtn" label="New ticket" icon="pi pi-plus" @click="openCreate" />
      </div>
    </template>
    <template #content>
      <p v-if="error" role="alert" class="list__error">Failed to load tickets: {{ error }}</p>
      <p v-if="writeError" role="alert" class="list__error">Action failed: {{ writeError }}</p>

      <div class="list__table">
      <!-- aria-label gives the table an accessible name for screen readers. -->
      <DataTable :value="tickets" :loading="loading" dataKey="id" stripedRows
                 :pt="{ table: { 'aria-label': 'Support tickets' } }">
        <!-- data-label (via the bodyCell passthrough) lands on each <td> so the mobile
             card-stack layout can show the column name next to the value (see App.vue CSS). -->
        <template #empty>No tickets yet.</template>
        <Column field="subject" header="Subject" :pt="{ bodyCell: { 'data-label': 'Subject' } }" />
        <Column header="Status" :pt="{ bodyCell: { 'data-label': 'Status' } }">
          <template #body="{ data }">
            <Tag :value="data.status" :severity="statusSeverity[data.status]" />
          </template>
        </Column>
        <Column header="Priority" :pt="{ bodyCell: { 'data-label': 'Priority' } }">
          <template #body="{ data }">
            <Tag :value="data.priority" :severity="prioritySeverity[data.priority]" />
          </template>
        </Column>
        <Column header="Due Date" :pt="{ bodyCell: { 'data-label': 'Due Date' } }">
          <template #body="{ data }">{{ formatDate(data.dueDate) }}</template>
        </Column>
        <Column header="Customer" :pt="{ bodyCell: { 'data-label': 'Customer' } }">
          <template #body="{ data }">{{ customerName(data.customerId) }}</template>
        </Column>
        <Column header="Owner" :pt="{ bodyCell: { 'data-label': 'Owner' } }">
          <template #body="{ data }">{{ ownerLabel(data.ownerId) }}</template>
        </Column>
        <Column header="Created" :pt="{ bodyCell: { 'data-label': 'Created' } }">
          <template #body="{ data }">{{ formatDateTime(data.createdAt) }}</template>
        </Column>
        <Column header="Actions" style="width: 8rem;" :pt="{ bodyCell: { 'data-label': 'Actions' } }">
          <template #body="{ data }">
            <!-- Per-row labels: without the subject, every row announces an identical
                 "Edit ticket" to a screen reader, so rows can't be told apart. -->
            <Button icon="pi pi-pencil" text rounded :aria-label="`Edit ticket: ${data.subject}`" @click="openEdit(data)" />
            <Button icon="pi pi-trash" text rounded severity="danger" :aria-label="`Delete ticket: ${data.subject}`" @click="confirmDelete(data)" />
          </template>
        </Column>
      </DataTable>
      </div>
    </template>
  </Card>

    <TicketDialog v-model:visible="dialogVisible" :ticket="editingTicket" :customers="customers" @save="onSave" />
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
