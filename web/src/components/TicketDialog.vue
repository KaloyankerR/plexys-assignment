<script setup>
// ONE shared modal for both create and edit (CLAUDE.md: one shared modal).
// - Create: parent passes ticket = null -> empty form.
// - Edit:   parent passes an existing ticket -> form seeded from it.
// The dialog owns a LOCAL copy of the form so typing doesn't mutate the list row until save.
import { reactive, watch, computed } from 'vue'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import Select from 'primevue/select'
import DatePicker from 'primevue/datepicker'
import Button from 'primevue/button'

const props = defineProps({
  visible: { type: Boolean, default: false },
  ticket: { type: Object, default: null }, // null = create mode
  customers: { type: Array, default: () => [] }, // options for the Customer reference field
})
const emit = defineEmits(['update:visible', 'save'])

// Option lists mirror the module's Select fields exactly (value == label).
const statusOptions = ['New', 'In Progress', 'Resolved', 'Closed']
const priorityOptions = ['Low', 'Medium', 'High', 'Urgent']

const form = reactive({
  id: null, revision: null,
  subject: '', description: '', status: '', priority: '', dueDate: null, customerId: null,
})
const isEdit = computed(() => props.ticket != null)

// Re-seed the form whenever the dialog opens (or the target ticket changes).
watch(
  () => [props.visible, props.ticket],
  () => {
    if (!props.visible) return
    const t = props.ticket
    form.id = t?.id ?? null
    form.revision = t?.revision ?? null
    form.subject = t?.subject ?? ''
    form.description = t?.description ?? ''
    form.status = t?.status ?? ''
    form.priority = t?.priority ?? ''
    // stored dueDate is an ISO string; DatePicker needs a Date object.
    form.dueDate = t?.dueDate ? new Date(t.dueDate) : null
    form.customerId = t?.customerId ?? null
  },
  { immediate: true },
)

// Required fields match the module (Subject/Status/Priority required).
const canSave = computed(() => form.subject.trim() && form.status && form.priority)

function close() {
  emit('update:visible', false)
}
function save() {
  if (!canSave.value) return
  // Emit a plain ticket; the parent calls useTickets.create/updateTicket, which maps it.
  emit('save', { ...form })
  close()
}
</script>

<template>
  <Dialog
    :visible="visible"
    @update:visible="close"
    modal
    :header="isEdit ? 'Edit ticket' : 'New ticket'"
    :style="{ width: '32rem', maxWidth: '95vw' }"
  >
    <div style="display: flex; flex-direction: column; gap: 1rem;">
      <div style="display: flex; flex-direction: column; gap: .35rem;">
        <label for="t-subject">Subject *</label>
        <!-- aria-required makes the '*' programmatic, not just visual, for screen readers. -->
        <InputText id="t-subject" v-model="form.subject" autofocus aria-required="true" />
      </div>

      <div style="display: flex; flex-direction: column; gap: .35rem;">
        <label for="t-desc">Description</label>
        <Textarea id="t-desc" v-model="form.description" rows="3" autoResize />
      </div>

      <div style="display: flex; gap: 1rem;">
        <div style="flex: 1; display: flex; flex-direction: column; gap: .35rem;">
          <label for="t-status">Status *</label>
          <Select id="t-status" v-model="form.status" :options="statusOptions" placeholder="Select" aria-required="true" />
        </div>
        <div style="flex: 1; display: flex; flex-direction: column; gap: .35rem;">
          <label for="t-priority">Priority *</label>
          <Select id="t-priority" v-model="form.priority" :options="priorityOptions" placeholder="Select" aria-required="true" />
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: .35rem;">
        <label for="t-due">Due Date</label>
        <DatePicker id="t-due" v-model="form.dueDate" showIcon dateFormat="yy-mm-dd" />
      </div>

      <div style="display: flex; flex-direction: column; gap: .35rem;">
        <label for="t-customer">Customer</label>
        <!-- Record reference: options are Customer records, value stored is the record id -->
        <Select id="t-customer" v-model="form.customerId" :options="customers"
                optionLabel="name" optionValue="id" placeholder="Select a customer" showClear />
      </div>
    </div>

    <template #footer>
      <Button label="Cancel" severity="secondary" @click="close" />
      <Button :label="isEdit ? 'Save' : 'Create'" :disabled="!canSave" @click="save" />
    </template>
  </Dialog>
</template>
