<script setup>
// ONE shared modal for both create and edit of a Customer — mirrors TicketDialog.
// - Create: parent passes customer = null -> empty form.
// - Edit:   parent passes an existing customer -> form seeded from it.
// The dialog owns a LOCAL copy so typing doesn't mutate the list row until save.
import { reactive, watch, computed } from 'vue'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'

const props = defineProps({
  visible: { type: Boolean, default: false },
  customer: { type: Object, default: null }, // null = create mode
})
const emit = defineEmits(['update:visible', 'save'])

const form = reactive({ id: null, revision: null, name: '', email: '' })
const isEdit = computed(() => props.customer != null)

// Re-seed the form whenever the dialog opens (or the target customer changes).
watch(
  () => [props.visible, props.customer],
  () => {
    if (!props.visible) return
    const c = props.customer
    form.id = c?.id ?? null
    form.revision = c?.revision ?? null
    form.name = c?.name ?? ''
    form.email = c?.email ?? ''
  },
  { immediate: true },
)

// Name is the module's only required field.
const canSave = computed(() => !!form.name.trim())

function close() {
  emit('update:visible', false)
}
function save() {
  if (!canSave.value) return
  // Emit a plain customer; the parent calls useCustomers.create/updateCustomer, which maps it.
  emit('save', { ...form })
  close()
}
</script>

<template>
  <Dialog
    :visible="visible"
    @update:visible="close"
    modal
    :header="isEdit ? 'Edit customer' : 'New customer'"
    :style="{ width: '28rem', maxWidth: '95vw' }"
  >
    <div style="display: flex; flex-direction: column; gap: 1rem;">
      <div style="display: flex; flex-direction: column; gap: .35rem;">
        <label for="c-name">Name *</label>
        <!-- aria-required makes the '*' programmatic, not just visual, for screen readers. -->
        <InputText id="c-name" v-model="form.name" autofocus aria-required="true" />
      </div>

      <div style="display: flex; flex-direction: column; gap: .35rem;">
        <label for="c-email">Email</label>
        <InputText id="c-email" v-model="form.email" type="email" />
      </div>
    </div>

    <template #footer>
      <Button label="Cancel" severity="secondary" @click="close" />
      <Button :label="isEdit ? 'Save' : 'Create'" :disabled="!canSave" @click="save" />
    </template>
  </Dialog>
</template>
