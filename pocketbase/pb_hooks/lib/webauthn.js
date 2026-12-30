// Pure-JS WebAuthn (ES256 / P-256) helpers compatible with both PocketBase Goja and Node.
// Performs full CBOR attestation/COSE decoding, SHA-256, rpIdHash/flag checks, and
// builds standard SPKI PEM keys for OpenSSL ECDSA signature verification.

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

function b64urlToBytes(input) {
  if (typeof input !== "string" || !/^[A-Za-z0-9_-]+$/.test(input)) {
    throw new Error("Invalid base64url")
  }
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4)
  const out = []
  for (let i = 0; i < padded.length; i += 4) {
    const c1 = B64_CHARS.indexOf(padded[i])
    const c2 = B64_CHARS.indexOf(padded[i + 1])
    const c3 = padded[i + 2] === "=" ? 0 : B64_CHARS.indexOf(padded[i + 2])
    const c4 = padded[i + 3] === "=" ? 0 : B64_CHARS.indexOf(padded[i + 3])
    if (c1 < 0 || c2 < 0 || c3 < 0 || c4 < 0) throw new Error("Invalid base64url")
    out.push((c1 << 2) | (c2 >> 4))
    if (padded[i + 2] !== "=") out.push(((c2 & 15) << 4) | (c3 >> 2))
    if (padded[i + 3] !== "=") out.push(((c3 & 3) << 6) | c4)
  }
  return out
}

function bytesToB64(bytes) {
  let out = ""
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0
    out += B64_CHARS[a >> 2]
    out += B64_CHARS[((a & 3) << 4) | (b >> 4)]
    out += i + 1 < bytes.length ? B64_CHARS[((b & 15) << 2) | (c >> 6)] : "="
    out += i + 2 < bytes.length ? B64_CHARS[c & 63] : "="
  }
  return out
}

function bytesToB64url(bytes) {
  return bytesToB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function bytesToHex(bytes) {
  let hex = ""
  for (let i = 0; i < bytes.length; i++) {
    hex += (bytes[i] & 0xff).toString(16).padStart(2, "0")
  }
  return hex
}

function utf8ToBytes(str) {
  const out = []
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i)
    if (code < 0x80) {
      out.push(code)
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i)
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff))
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      )
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    }
  }
  return out
}

function bytesToUtf8(bytes) {
  let out = ""
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i++]
    if (b0 < 0x80) {
      out += String.fromCharCode(b0)
    } else if ((b0 & 0xe0) === 0xc0) {
      const b1 = bytes[i++]
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f))
    } else if ((b0 & 0xf0) === 0xe0) {
      const b1 = bytes[i++]
      const b2 = bytes[i++]
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f))
    } else {
      const b1 = bytes[i++]
      const b2 = bytes[i++]
      const b3 = bytes[i++]
      let cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)
      cp -= 0x10000
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff))
    }
  }
  return out
}

// FIPS 180-4 SHA-256 over arbitrary byte array -> 32-byte array.
const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n))
}

function sha256Bytes(input) {
  const msg = input.slice()
  const bitLen = msg.length * 8
  msg.push(0x80)
  while (msg.length % 64 !== 56) msg.push(0)
  const hi = Math.floor(bitLen / 0x100000000)
  const lo = bitLen >>> 0
  msg.push(
    (hi >>> 24) & 0xff,
    (hi >>> 16) & 0xff,
    (hi >>> 8) & 0xff,
    hi & 0xff,
    (lo >>> 24) & 0xff,
    (lo >>> 16) & 0xff,
    (lo >>> 8) & 0xff,
    lo & 0xff,
  )
  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19
  const w = new Array(64)
  for (let offset = 0; offset < msg.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4
      w[i] = ((msg[j] << 24) | (msg[j + 1] << 16) | (msg[j + 2] << 8) | msg[j + 3]) >>> 0
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }
    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    let f = h5
    let g = h6
    let h = h7
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + maj) >>> 0
      h = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }
  const digest = []
  for (const v of [h0, h1, h2, h3, h4, h5, h6, h7]) {
    digest.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff)
  }
  return digest
}

// Minimal strict CBOR decoder for WebAuthn attestationObject & COSE P-256 keys.
function decodeCbor(bytes, start) {
  let pos = start || 0
  function readUint(ai) {
    if (ai < 24) return ai
    if (ai === 24) return bytes[pos++]
    if (ai === 25) {
      const v = (bytes[pos] << 8) | bytes[pos + 1]
      pos += 2
      return v
    }
    if (ai === 26) {
      const v =
        ((bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]) >>>
        0
      pos += 4
      return v
    }
    throw new Error("Unsupported CBOR integer width")
  }
  function next() {
    if (pos >= bytes.length) throw new Error("Unexpected end of CBOR")
    const head = bytes[pos++]
    const major = head >> 5
    const ai = head & 0x1f
    if (major === 0) return readUint(ai)
    if (major === 1) return -1 - readUint(ai)
    if (major === 2) {
      const len = readUint(ai)
      if (pos + len > bytes.length) throw new Error("Truncated CBOR byte string")
      const slice = bytes.slice(pos, pos + len)
      pos += len
      return slice
    }
    if (major === 3) {
      const len = readUint(ai)
      if (pos + len > bytes.length) throw new Error("Truncated CBOR text string")
      const slice = bytes.slice(pos, pos + len)
      pos += len
      return bytesToUtf8(slice)
    }
    if (major === 4) {
      const len = readUint(ai)
      const arr = []
      for (let i = 0; i < len; i++) arr.push(next())
      return arr
    }
    if (major === 5) {
      const len = readUint(ai)
      const map = {}
      for (let i = 0; i < len; i++) {
        const k = next()
        map[String(k)] = next()
      }
      return map
    }
    if (major === 7) {
      if (ai === 20) return false
      if (ai === 21) return true
      if (ai === 22) return null
    }
    throw new Error(`Unsupported CBOR major type ${major}`)
  }
  const value = next()
  return { value, end: pos }
}

// ASN.1 DER SubjectPublicKeyInfo header for uncompressed EC P-256 point (0x04 || x || y).
const P256_SPKI_PREFIX = [
  0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a,
  0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00, 0x04,
]

function coseP256ToPem(cose) {
  if (!cose || cose["1"] !== 2 || cose["3"] !== -7 || cose["-1"] !== 1) {
    throw new Error("Only ES256 (P-256) passkeys are supported")
  }
  const x = cose["-2"]
  const y = cose["-3"]
  if (!Array.isArray(x) || x.length !== 32 || !Array.isArray(y) || y.length !== 32) {
    throw new Error("Invalid P-256 public key coordinates")
  }
  const b64 = bytesToB64(P256_SPKI_PREFIX.concat(x, y))
  const lines = b64.match(/.{1,64}/g) || [b64]
  return `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----\n`
}

function verifyClientData(clientDataB64u, expectedType, expectedChallenge, expectedOrigin) {
  const raw = b64urlToBytes(clientDataB64u)
  let parsed
  try {
    parsed = JSON.parse(bytesToUtf8(raw))
  } catch {
    throw new Error("Invalid clientDataJSON")
  }
  if (!parsed || parsed.type !== expectedType) throw new Error("Unexpected WebAuthn ceremony type")
  if (parsed.challenge !== expectedChallenge) throw new Error("Challenge mismatch")
  if (parsed.origin !== expectedOrigin) throw new Error("Origin mismatch")
  if (parsed.crossOrigin === true) throw new Error("Cross-origin WebAuthn rejected")
  return { raw, parsed, hash: sha256Bytes(raw) }
}

function parseAuthData(authDataBytes, rpId, requireAttested) {
  if (!Array.isArray(authDataBytes) || authDataBytes.length < 37) {
    throw new Error("Authenticator data too short")
  }
  const expectedRpHash = bytesToHex(sha256Bytes(utf8ToBytes(rpId)))
  const actualRpHash = bytesToHex(authDataBytes.slice(0, 32))
  if (actualRpHash !== expectedRpHash) throw new Error("RP ID hash mismatch")

  const flags = authDataBytes[32]
  if ((flags & 0x01) === 0) throw new Error("User presence required")
  if ((flags & 0x04) === 0) throw new Error("User verification (biometric/PIN) required")

  const signCount =
    ((authDataBytes[33] << 24) |
      (authDataBytes[34] << 16) |
      (authDataBytes[35] << 8) |
      authDataBytes[36]) >>>
    0

  const result = { flags, signCount, credentialId: null, publicKeyPem: null }
  if (requireAttested) {
    if ((flags & 0x40) === 0) throw new Error("Missing attested credential data")
    if (authDataBytes.length < 55) throw new Error("Truncated attested credential data")
    const credIdLen = (authDataBytes[53] << 8) | authDataBytes[54]
    if (credIdLen === 0 || 55 + credIdLen >= authDataBytes.length) {
      throw new Error("Invalid credential ID length")
    }
    const credIdBytes = authDataBytes.slice(55, 55 + credIdLen)
    const { value: coseKey } = decodeCbor(authDataBytes, 55 + credIdLen)
    result.credentialId = bytesToB64url(credIdBytes)
    result.publicKeyPem = coseP256ToPem(coseKey)
  }
  return result
}

function verifyRegistration(body, expectedChallenge, rpId, expectedOrigin) {
  if (!body || typeof body !== "object") throw new Error("Missing registration payload")
  verifyClientData(body.clientDataJSON, "webauthn.create", expectedChallenge, expectedOrigin)
  const attBytes = b64urlToBytes(body.attestationObject)
  const { value: attObj } = decodeCbor(attBytes, 0)
  if (!attObj || !Array.isArray(attObj.authData)) throw new Error("Missing authData in attestation")
  const auth = parseAuthData(attObj.authData, rpId, true)
  if (typeof body.rawId === "string" && body.rawId !== auth.credentialId) {
    throw new Error("Credential ID mismatch")
  }
  return {
    credentialId: auth.credentialId,
    publicKeyPem: auth.publicKeyPem,
    signCount: auth.signCount,
  }
}

function prepareAssertion(body, expectedChallenge, rpId, expectedOrigin) {
  if (!body || typeof body !== "object") throw new Error("Missing assertion payload")
  const client = verifyClientData(body.clientDataJSON, "webauthn.get", expectedChallenge, expectedOrigin)
  const authDataBytes = b64urlToBytes(body.authenticatorData)
  const signatureBytes = b64urlToBytes(body.signature)
  const auth = parseAuthData(authDataBytes, rpId, false)
  return {
    credentialId: String(body.rawId || body.id || ""),
    signCount: auth.signCount,
    signedData: authDataBytes.concat(client.hash),
    signatureBytes,
  }
}

module.exports = {
  b64urlToBytes,
  bytesToB64,
  bytesToB64url,
  bytesToHex,
  utf8ToBytes,
  sha256Bytes,
  decodeCbor,
  coseP256ToPem,
  verifyClientData,
  parseAuthData,
  verifyRegistration,
  prepareAssertion,
}
