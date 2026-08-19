// useAuth — the PKCE flow from the manual spike, now in code.
// Three hops, each a function below:
//   1. login()          -> build authorize URL (with code_challenge) and redirect the browser
//   2. handleCallback() -> verify state, then exchange the code for a token (PKCE verified here)
//   3. logout()
//
// State lives at module scope so every `useAuth()` call shares ONE source of truth
// (a singleton composable): token + user are reactive refs the whole app reads.

import { ref, computed } from 'vue'
import { generateVerifier, challengeFromVerifier, generateState } from './pkce.js'

// Config from .env (see the known-limitation note there about the secret).
const CLIENT_ID = import.meta.env.VITE_OAUTH_CLIENT_ID
const CLIENT_SECRET = import.meta.env.VITE_OAUTH_CLIENT_SECRET
const SCOPE = 'profile api openid'

// redirect_uri is derived from the current origin so the SAME code works whether we're
// on the Vite dev server (:5173) or the shipped Nginx (:8080) — both are registered on the client.
const redirectUri = () => `${window.location.origin}/callback`

// sessionStorage keys. sessionStorage (not localStorage) = cleared when the tab closes,
// not shared across tabs. Tradeoff: it's still readable by JS, so XSS could read the token
// — same risk class as the embedded secret; noted as a known limitation, BFF is the fix.
const TOKEN_KEY = 'plexys.token'
const PROFILE_KEY = 'plexys.profile'
const VERIFIER_KEY = 'plexys.pkce_verifier'
const STATE_KEY = 'plexys.pkce_state'

// Decode a JWT payload (middle segment, base64url) — no verification, just to READ our own claims.
function decodeJwt(jwt) {
  const payload = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  return JSON.parse(atob(payload))
}
// The access-token JWT only carries `sub` (id) + roles. The human-friendly fields
// (name/email/handle) come from the token-exchange RESPONSE, which we persist as a profile.
function userFromToken(jwt) {
  if (!jwt) return null
  try {
    const p = decodeJwt(jwt)
    return { id: p.sub, roles: p.roles, exp: p.exp } // p.sub is the human user id — the audit identity
  } catch {
    return null
  }
}
function buildUser(jwt, profile) {
  const base = userFromToken(jwt)
  if (!base) return null
  return { ...base, ...(profile || {}) } // profile adds name/email/handle when available
}
function loadProfile() {
  const raw = sessionStorage.getItem(PROFILE_KEY)
  return raw ? JSON.parse(raw) : null
}

// Reactive singletons, seeded from any token + profile persisted in this tab.
const token = ref(sessionStorage.getItem(TOKEN_KEY) || null)
const user = ref(buildUser(token.value, loadProfile()))
const isAuthenticated = computed(() => !!token.value)

// Hop 1: send the browser to Corteza's authorize endpoint with our code_challenge.
async function login() {
  const verifier = generateVerifier()
  const state = generateState()
  // Stash the verifier + state so hop 2 (after the redirect) can use them.
  sessionStorage.setItem(VERIFIER_KEY, verifier)
  sessionStorage.setItem(STATE_KEY, state)

  const challenge = await challengeFromVerifier(verifier)
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    scope: SCOPE,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
  })
  // Relative '/auth' -> same-origin -> proxied to Corteza (dev via Vite, prod via Nginx).
  window.location.assign(`/auth/oauth2/authorize?${params}`)
}

// Hop 2: runs when Corteza redirects back to /callback?code=...&state=...
async function handleCallback() {
  const url = new URL(window.location.href)
  const code = url.searchParams.get('code')
  const returnedState = url.searchParams.get('state')
  if (!code) throw new Error('No authorization code in callback URL')

  // CSRF check: the state we get back must equal the one we sent on hop 1.
  const expectedState = sessionStorage.getItem(STATE_KEY)
  if (!returnedState || returnedState !== expectedState) {
    throw new Error('State mismatch — possible CSRF, aborting')
  }

  // Exchange the code for a token. This is where Corteza verifies PKCE: it re-hashes our
  // verifier and checks it equals the challenge from hop 1. We also send the client_secret
  // because Corteza has no public-client mode (known limitation).
  const verifier = sessionStorage.getItem(VERIFIER_KEY)
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(),
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    code_verifier: verifier,
  })
  const res = await fetch('/auth/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(`Token exchange failed (${res.status}): ${detail}`)
  }
  const data = await res.json()

  // Corteza returns the user's profile alongside the token — keep the friendly fields.
  const profile = { name: data.name, email: data.email, handle: data.handle }

  // Persist token + profile; drop the one-time PKCE material.
  token.value = data.access_token
  user.value = buildUser(data.access_token, profile)
  sessionStorage.setItem(TOKEN_KEY, data.access_token)
  sessionStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
  sessionStorage.removeItem(VERIFIER_KEY)
  sessionStorage.removeItem(STATE_KEY)
}

function logout() {
  token.value = null
  user.value = null
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(PROFILE_KEY)
}

export function useAuth() {
  return { token, user, isAuthenticated, login, handleCallback, logout }
}
