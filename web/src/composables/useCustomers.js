// useCustomers — owns the Customer module's records so the app can:
//   - offer them in the ticket modal's "Customer" dropdown, and
//   - resolve a ticket's Customer id back to a display name in the list, and
//   - manage Customer records directly (the CRUD bonus) from the Customers tab.
// The Support Ticket <-> Customer link is Corteza's native Record field; the reference
// value is just the customer's record id, so we keep a small id->name map to display it.
//
// This is a module-scope SINGLETON (refs declared below the imports, like useAuth): the
// Customers tab and the ticket dialog's dropdown then share ONE list, so a customer created
// on the Customers tab shows up in the dropdown without remounting the ticket view.

import { ref } from 'vue'
import { useAuth } from '../auth/useAuth.js'
import { createClient } from '../api/client.js'

// The two mapping functions are pure (no reactive state, no token) and live at module scope
// so they can be unit-tested directly (see __tests__/useCustomers.test.js) — mirrors useTickets.

// READ mapping: one Corteza record -> one flat customer object the UI binds to.
export function recordToCustomer(record) {
  // (record.values || []): Corteza omits empty FIELDS from the array, so a sparse record may
  // lack `values` entirely — default it rather than assume it's present. Fields are single-value,
  // so collapsing to a { name: value } map is safe (last-wins, but names never repeat here).
  const v = Object.fromEntries((record.values || []).map((f) => [f.name, f.value]))
  return {
    id: record.recordID,        // Corteza's record id — needed for update/delete
    revision: record.revision,  // optimistic-concurrency token; sent back on update
    ownerId: record.ownedBy,    // audit identity, maintained by Corteza (we only read it)
    createdAt: record.createdAt,
    name: v.Name ?? '',         // exact machine Names from the Customer module
    email: v.Email ?? '',
  }
}

// WRITE mapping: a flat customer -> Corteza's values[] array. Mirror of recordToCustomer.
// Same two guarantees as ticketToValues:
//   - only push fields that have a value (empty Email is OMITTED, not sent as ""), and
//   - NEVER set an owner — Corteza stamps ownedBy from the Bearer token on create; that
//     automatic stamping IS the audit trail.
export function customerToValues(customer) {
  const values = []
  const push = (name, value) => {
    if (value !== '' && value != null) values.push({ name, value })
  }
  push('Name', customer.name)
  push('Email', customer.email)
  return values
}

// Singleton reactive state — shared across every useCustomers() call in the app.
const customers = ref([])       // [{ id, revision, ownerId, createdAt, name, email }]
const nameById = ref({})        // { [recordId]: name } for list rendering / reference resolution
const loading = ref(false)
const error = ref(null)

export function useCustomers() {
  const { token } = useAuth()
  // Pass a getter so the client always reads the current token, not a snapshot.
  const client = createClient(() => token.value, import.meta.env.VITE_CUSTOMER_MODULE_ID)

  async function loadCustomers() {
    loading.value = true
    error.value = null
    try {
      const records = await client.recordList()
      customers.value = records.map(recordToCustomer)
      nameById.value = Object.fromEntries(customers.value.map((c) => [c.id, c.name]))
    } catch (e) {
      error.value = e.message
    } finally {
      loading.value = false
    }
  }

  // Create/update/delete all reload the list so the UI (and the shared dropdown) reflect the round-trip.
  async function createCustomer(customer) {
    await client.recordCreate(customerToValues(customer)) // no owner sent -> Corteza uses the token's user
    await loadCustomers()
  }
  async function updateCustomer(customer) {
    await client.recordUpdate(customer.id, customerToValues(customer), customer.revision)
    await loadCustomers()
  }
  async function deleteCustomer(id) {
    await client.recordDelete(id)
    await loadCustomers()
  }

  return {
    customers, nameById, loading, error,
    loadCustomers, createCustomer, updateCustomer, deleteCustomer,
  }
}
