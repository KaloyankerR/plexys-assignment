// Unit tests for the record <-> customer mapping (the write side added for the CRUD bonus).
// The Customer mapping is a simpler sibling of the ticket mapping, so we cover only its
// distinct behaviours rather than re-proving what useTickets already tests:
//   - it round-trips (both directions are inverses),
//   - it OMITS an empty optional field (matches how Corteza omits empty fields), and
//   - it NEVER emits an owner (the identity/audit guarantee).
import { describe, it, expect } from 'vitest'
import { recordToCustomer, customerToValues } from '../useCustomers.js'

describe('customer mapping', () => {
  it('round-trips: customer -> values -> record -> customer preserves the fields', () => {
    const original = { name: 'Globex', email: 'hi@globex.test' }
    const record = { recordID: '1', ownedBy: 'u', values: customerToValues(original) }
    expect(recordToCustomer(record)).toMatchObject(original)
  })

  it('OMITS an empty Email instead of sending {value:""}', () => {
    const names = customerToValues({ name: 'No Email Co.', email: '' }).map((v) => v.name)
    expect(names).toEqual(['Name'])
  })

  it('NEVER emits an owner — Corteza stamps ownedBy from the token (the audit trail)', () => {
    const names = customerToValues({ name: 'Acme Inc.', ownerId: 'user-1' }).map((v) => v.name)
    expect(names).not.toContain('ownerId')
    expect(names).not.toContain('Owned By')
  })
})
