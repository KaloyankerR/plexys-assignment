// Unit tests for the record <-> ticket mapping — the code the review explicitly probes.
// These target the two PURE functions (no token, no network), so they run without a live
// Corteza. Every case below encodes a behaviour we OBSERVED against the real instance
// (see the data-contract notes), not one we assumed.
import { describe, it, expect } from 'vitest'
import { recordToTicket, ticketToValues } from '../useTickets.js'

// A representative API-shape record (flat values[] array, exactly what the REST API returns).
function sampleRecord(overrides = {}) {
  return {
    recordID: '123',
    revision: 2,
    ownedBy: 'user-1',
    createdAt: '2026-08-01T10:00:00Z',
    updatedAt: '2026-08-02T10:00:00Z',
    values: [
      { name: 'Subject', value: 'Setup Laptop' },
      { name: 'Description', value: 'New hire kit' },
      { name: 'Status', value: 'New' },
      { name: 'Priority', value: 'High' },
      { name: 'DueDate', value: '2026-08-31T21:00:00Z' },
      { name: 'Customer', value: 'cust-9' },
    ],
    ...overrides,
  }
}

describe('recordToTicket (READ mapping)', () => {
  it('maps a full record into a flat ticket, carrying id/revision/owner/timestamps', () => {
    const t = recordToTicket(sampleRecord())
    expect(t).toMatchObject({
      id: '123',
      revision: 2,
      ownerId: 'user-1',          // the audit identity
      createdAt: '2026-08-01T10:00:00Z',
      subject: 'Setup Laptop',
      description: 'New hire kit',
      status: 'New',
      priority: 'High',
      dueDate: '2026-08-31T21:00:00Z',
      customerId: 'cust-9',
    })
  })

  it('defaults optional fields Corteza omits when empty (Description/DueDate/Customer)', () => {
    const record = sampleRecord({
      values: [
        { name: 'Subject', value: 'Only required' },
        { name: 'Status', value: 'New' },
        { name: 'Priority', value: 'Low' },
      ],
    })
    const t = recordToTicket(record)
    expect(t.description).toBe('')
    expect(t.dueDate).toBeNull()
    expect(t.customerId).toBeNull()
  })
})

describe('ticketToValues (WRITE mapping)', () => {
  it('emits a values[] entry only for fields that have a value', () => {
    const values = ticketToValues({
      subject: 'Setup Laptop',
      description: 'New hire kit',
      status: 'New',
      priority: 'High',
      dueDate: '2026-08-31T21:00:00Z',
      customerId: 'cust-9',
    })
    expect(values).toEqual([
      { name: 'Subject', value: 'Setup Laptop' },
      { name: 'Description', value: 'New hire kit' },
      { name: 'Status', value: 'New' },
      { name: 'Priority', value: 'High' },
      { name: 'DueDate', value: '2026-08-31T21:00:00Z' },
      { name: 'Customer', value: 'cust-9' },
    ])
  })

  it('OMITS empty/null optional fields instead of sending {value:""}', () => {
    const values = ticketToValues({
      subject: 'Only required',
      description: '',
      status: 'New',
      priority: 'Low',
      dueDate: null,
      customerId: null,
    })
    const names = values.map((v) => v.name)
    expect(names).toEqual(['Subject', 'Status', 'Priority'])
    expect(names).not.toContain('Description')
    expect(names).not.toContain('DueDate')
    expect(names).not.toContain('Customer')
  })

  it('NEVER emits an owner — Corteza stamps ownedBy from the token (the audit trail)', () => {
    const values = ticketToValues({
      subject: 'x', status: 'New', priority: 'Low',
      ownerId: 'user-1', // even if a stray owner rides along on the ticket object
    })
    const names = values.map((v) => v.name)
    expect(names).not.toContain('Owned By')
    expect(names).not.toContain('ownedBy')
    expect(names).not.toContain('ownerId')
  })

  it('serializes a Date dueDate to ISO-8601, and passes an ISO string through unchanged', () => {
    const fromDate = ticketToValues({
      subject: 'x', status: 'New', priority: 'Low',
      dueDate: new Date('2026-08-31T21:00:00Z'),
    }).find((v) => v.name === 'DueDate')
    expect(fromDate.value).toBe('2026-08-31T21:00:00.000Z')

    const fromString = ticketToValues({
      subject: 'x', status: 'New', priority: 'Low',
      dueDate: '2026-08-31T21:00:00Z',
    }).find((v) => v.name === 'DueDate')
    expect(fromString.value).toBe('2026-08-31T21:00:00Z')
  })
})
