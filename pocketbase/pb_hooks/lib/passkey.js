// PocketBase runtime helpers for WebAuthn passkeys (required per-handler for Goja pool safety).
const webauthn = require(`${__hooks}/lib/webauthn.js`)

function passkeyConfig() {
  const host = String($os.getenv("CORTEX_HOST") || "").trim()
  if (!host) throw new BadRequestError("CORTEX_HOST is not configured")
  return { rpId: host, origin: `https://${host}:8093` }
}

function findOwner(app) {
  const owners = app.findRecordsByFilter("cortex_accounts", "owner = true", "", 2, 0)
  if (owners.length !== 1) throw new UnauthorizedError("Owner account not configured")
  return owners[0]
}

function createChallenge(app, kind, accountId) {
  const challenge = webauthn.bytesToB64url(webauthn.utf8ToBytes($security.randomString(32)))
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()
  const col = app.findCollectionByNameOrId("cortex_passkey_challenges")
  const rec = new Record(col)
  rec.set("challenge", challenge)
  rec.set("kind", kind)
  rec.set("accountId", accountId)
  rec.set("expiresAt", expiresAt)
  app.save(rec)
  return challenge
}

function consumeChallenge(app, challenge, kind) {
  if (typeof challenge !== "string" || challenge.length < 16) {
    throw new BadRequestError("Invalid challenge")
  }
  let rec
  try {
    rec = app.findFirstRecordByFilter(
      "cortex_passkey_challenges",
      "challenge = {:c} && kind = {:k}",
      { c: challenge, k: kind },
    )
  } catch {
    throw new UnauthorizedError("Challenge expired or invalid")
  }
  const expiresAt = rec.getString("expiresAt")
  app.delete(rec)
  if (!expiresAt || expiresAt < new Date().toISOString()) {
    throw new UnauthorizedError("Challenge expired")
  }
  return rec.getString("accountId")
}

function verifyOpensslSignature(publicKeyPem, signedData, signatureBytes) {
  const dir = `${$os.tempDir()}/cortex-pk-${$security.randomString(16)}`
  $os.mkdirAll(dir, 0o700)
  try {
    const pubPath = `${dir}/pub.pem`
    const sigPath = `${dir}/sig.der`
    const msgPath = `${dir}/msg.bin`
    $os.writeFile(pubPath, publicKeyPem, 0o600)
    $os.writeFile(sigPath, signatureBytes, 0o600)
    $os.writeFile(msgPath, signedData, 0o600)
    $os.cmd("openssl", "dgst", "-sha256", "-verify", pubPath, "-signature", sigPath, msgPath).run()
    return true
  } catch {
    return false
  } finally {
    try {
      $os.removeAll(dir)
    } catch {
      /* ignore cleanup error */
    }
  }
}

function validateOpensslPubkey(publicKeyPem) {
  const dir = `${$os.tempDir()}/cortex-pk-${$security.randomString(16)}`
  $os.mkdirAll(dir, 0o700)
  try {
    const pubPath = `${dir}/pub.pem`
    $os.writeFile(pubPath, publicKeyPem, 0o600)
    $os.cmd("openssl", "pkey", "-pubin", "-in", pubPath, "-noout").run()
  } catch {
    throw new BadRequestError("Invalid public key")
  } finally {
    try {
      $os.removeAll(dir)
    } catch {
      /* ignore cleanup error */
    }
  }
}

module.exports = {
  passkeyConfig,
  findOwner,
  createChallenge,
  consumeChallenge,
  verifyOpensslSignature,
  validateOpensslPubkey,
  webauthn,
}
