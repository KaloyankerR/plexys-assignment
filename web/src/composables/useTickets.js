// useTickets — the single place that owns the record <-> ticket mapping, both directions.
// This step builds the READ direction (record -> ticket). The WRITE direction
// (ticket -> values[] for create/update) is added in Step 5.
//
// Corteza record shape (CONFIRMED with a real token in the auth spike):
//   { recordID, ownedBy, values: [ {name:"Subject", value:"..."}, {name:"Status", value:"New"}, ... ] }
// A flat array of {name, value}. Note two things we OBSERVED, not assumed:
//   1. Corteza OMITS empty/unset fields from `values[]`. So optional fields (Description,
//      DueDate) may simply be absent -> we default them, never assume they're present.
//   2. Our module fields are all SINGLE-value, so each name appears at most once. Building a
//      name->value map is therefore safe. (A multi-value field would repeat the name; we have none.)

import { ref } from 'vue'
import { useAuth } from '../auth/useAuth.js'
import { createClient } from '../api/client.js'

// The two mapping functions are pure (no reactive state, no token) and live at module scope
// so they can be unit-tested directly — this is the code the review probes, so it's the code
// we cover with tests (see __tests__/useTickets.test.js). The composable below just wires
// them to the API client and reactive state.

// READ mapping: one Corteza record -> one flat ticket object the UI can bind to.
export function recordToTicket(record) {
  // Collapse the values[] array into a { fieldName: value } lookup.
  // Object.fromEntries keeps the last entry per key — fine because fields are single-value.
  // `values` is defensively defaulted: Corteza omits empty FIELDS from the array, so an
  // all-empty record could plausibly arrive with no `values` at all — don't assume it's there.
  const v = Object.fromEntries((record.values || []).map((f) => [f.name, f.value]))
  return {
    id: record.recordID,        // Corteza's record id — needed for update/delete later
    revision: record.revision,  // optimistic-concurrency token; sent back on update
    // System/audit fields — maintained by Corteza, we only read them (brief: "use them").
    ownerId: record.ownedBy,    // the audit identity: who owns this ticket
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    // Field names below are the exact machine Names from the module (Subject, Status, ...).
    // ?? defaults cover fields Corteza omitted because they were empty.
    subject: v.Subject ?? '',
    description: v.Description ?? '',
    status: v.Status ?? '',
    priority: v.Priority ?? '',
    dueDate: v.DueDate ?? null,
    // Record-reference field: value is the linked Customer record's id (or absent).
    customerId: v.Customer ?? null,
  }
}

// WRITE mapping: a flat ticket -> Corteza's values[] array. Mirror of recordToTicket.
// Two deliberate choices, both traceable:
//   - We only push fields that actually have a value. Empty optional fields (Description,
//     DueDate) are OMITTED — the same way Corteza omits them on read. Sending "" could
//     create a stored empty value instead of a truly-absent field.
//   - We NEVER set an owner. On create, Corteza stamps ownedBy from the Bearer token
//     (the logged-in user). That automatic stamping IS the audit trail; setting it by
//     hand would be the client_credentials-style mistake we're avoiding.
export function ticketToValues(ticket) {
  const values = []
  const push = (name, value) => {
    if (value !== '' && value != null) values.push({ name, value })
  }
  push('Subject', ticket.subject)
  push('Description', ticket.description)
  push('Status', ticket.status)
  push('Priority', ticket.priority)
  // dueDate may be a Date (from the picker) or an ISO string; Corteza wants ISO-8601.
  push('DueDate', ticket.dueDate instanceof Date ? ticket.dueDate.toISOString() : ticket.dueDate)
  // Record-reference: send the selected Customer record's id (omitted when none chosen).
  push('Customer', ticket.customerId)
  return values
}

export function useTickets() {
  const { token } = useAuth()
  // Pass a getter so the client always reads the current token, not a snapshot.
  const client = createClient(() => token.value, import.meta.env.VITE_MODULE_ID)

  const tickets = ref([])
  const loading = ref(false)
  const error = ref(null)

  async function loadTickets() {
    loading.value = true
    error.value = null
    try {
      const records = await client.recordList()
      tickets.value = records.map(recordToTicket)
    } catch (e) {
      error.value = e.message
    } finally {
      loading.value = false
    }
  }

  // Create/update/delete all reload the list so the UI reflects the round-trip.
  async function createTicket(ticket) {
    await client.recordCreate(ticketToValues(ticket)) // no owner sent -> Corteza uses the token's user
    await loadTickets()
  }
  async function updateTicket(ticket) {
    await client.recordUpdate(ticket.id, ticketToValues(ticket), ticket.revision)
    await loadTickets()
  }
  async function deleteTicket(id) {
    await client.recordDelete(id)
    await loadTickets()
  }

  return {
    tickets, loading, error,
    loadTickets, recordToTicket, ticketToValues,
    createTicket, updateTicket, deleteTicket,
  }
}
