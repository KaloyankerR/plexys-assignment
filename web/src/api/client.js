// Hand-rolled Corteza Compose REST client. Deliberately tiny and typed-by-shape so we
// understand every line (chosen over @cortezaproject/corteza-js in the Step 3.5 spike).
//
// All calls are same-origin relative URLs (/api/...) -> proxied to Corteza (Vite in dev,
// Nginx in prod), so no CORS. The Bearer token is what actually authenticates each call,
// regardless of origin.

const NS = import.meta.env.VITE_NAMESPACE_ID

// createClient is bound to ONE module (Support Ticket or Customer) so the same tiny record
// API is reused for both. getToken() is a function (not a raw token) so it always reads the
// CURRENT token from reactive auth state — no stale token captured at construction time.
export function createClient(getToken, moduleID) {
  // Every record call is scoped to our namespace + the bound module.
  const BASE = `/api/compose/namespace/${NS}/module/${moduleID}`

  async function request(path, options = {}) {
    const res = await fetch(`${BASE}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${getToken()}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    })
    // Corteza returns 200 with an { error } body for some failures, but also uses HTTP codes.
    // Treat non-2xx as a hard error surfaced to the UI.
    if (!res.ok) {
      const body = await res.text()
      throw new Error(`${options.method || 'GET'} ${path} failed (${res.status}): ${body}`)
    }
    const json = await res.json()
    // Corteza wraps payloads in { response: ... }.
    return json.response
  }

  // READ: list records for the module. Response is { set: [...records], filter: {...} }.
  async function recordList() {
    const response = await request('/record/')
    return response.set || []
  }

  // CREATE: POST the values[]. We send NO owner — Corteza sets ownedBy from the Bearer token.
  async function recordCreate(values) {
    return request('/record/', { method: 'POST', body: JSON.stringify({ values }) })
  }

  // UPDATE: Corteza uses POST (not PUT) for record update — PUT returns 405. `revision` is
  // optimistic-concurrency: Corteza rejects the write if the record changed underneath us.
  async function recordUpdate(recordID, values, revision) {
    const payload = { recordID, values }
    if (revision != null) payload.revision = revision
    return request(`/record/${recordID}`, { method: 'POST', body: JSON.stringify(payload) })
  }

  // DELETE: soft-delete the record by id (Corteza sets deleted_at).
  async function recordDelete(recordID) {
    return request(`/record/${recordID}`, { method: 'DELETE' })
  }

  return { recordList, recordCreate, recordUpdate, recordDelete }
}
