// PKCE helpers — the browser equivalent of the openssl commands from the manual spike.
// Everything uses the Web Crypto API (crypto.*), which is built into the browser; no deps.

// Base64URL-encode raw bytes: standard base64, then make it URL-safe.
// This is the JS version of `... | openssl base64 | tr '+/' '-_' | tr -d '='`.
function base64url(bytes) {
  // btoa needs a binary string, so turn the byte array into one char per byte.
  const bin = String.fromCharCode(...new Uint8Array(bytes))
  return btoa(bin)
    .replace(/\+/g, '-')   // + -> -
    .replace(/\//g, '_')   // / -> _
    .replace(/=+$/, '')    // strip trailing = padding
}

// code_verifier: 32 random bytes, base64url-encoded -> 43 chars of the allowed
// unreserved alphabet. Same as `openssl rand -base64 32 | tr ... | tr -d '='`.
// The app keeps this secret and only reveals it at the token exchange.
export function generateVerifier() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return base64url(bytes)
}

// code_challenge = BASE64URL( SHA256( verifier ) ), the "S256" method.
// Same as `printf '%s' "$verifier" | openssl dgst -sha256 -binary | openssl base64 | tr ...`.
// This hash is public — it travels on the authorize redirect. It can't be reversed
// to the verifier, which is what makes an intercepted `code` useless to an attacker.
export async function challengeFromVerifier(verifier) {
  const data = new TextEncoder().encode(verifier)          // verifier -> bytes
  const digest = await crypto.subtle.digest('SHA-256', data) // SHA-256 -> ArrayBuffer
  return base64url(digest)
}

// state: a random anti-CSRF value we send on authorize and check on the way back.
// Same role as the `openssl rand -hex 12` value we round-tripped in the spike.
export function generateState() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}
