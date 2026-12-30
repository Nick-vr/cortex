// WebAuthn passkey (fingerprint / biometric) enrollment and authentication.
// NB: handlers run in a pooled goja runtime, so every handler require()s its helpers.

routerAdd("GET", "/api/cortex/passkey/status", (e) => {
  const { findOwner } = require(`${__hooks}/lib/passkey.js`)
  const owner = findOwner(e.app)
  const keys = e.app.findRecordsByFilter(
    "cortex_passkeys",
    "accountId = {:id}",
    "",
    1,
    0,
    { id: owner.id },
  )
  e.json(200, { available: keys.length > 0 })
})

routerAdd("POST", "/api/cortex/passkey/login/options", (e) => {
  const { passkeyConfig, findOwner, createChallenge } = require(`${__hooks}/lib/passkey.js`)
  const { rpId } = passkeyConfig()
  const owner = findOwner(e.app)
  const keys = e.app.findRecordsByFilter(
    "cortex_passkeys",
    "accountId = {:id}",
    "-created",
    20,
    0,
    { id: owner.id },
  )
  if (!keys.length) throw new BadRequestError("No passkeys registered")
  const challenge = createChallenge(e.app, "login", owner.id)
  e.json(200, {
    challenge,
    rpId,
    timeout: 60000,
    userVerification: "required",
    allowCredentials: keys.map((k) => ({
      type: "public-key",
      id: k.getString("credentialId"),
    })),
  })
})

routerAdd("POST", "/api/cortex/passkey/login/verify", (e) => {
  const { passkeyConfig, consumeChallenge, verifyOpensslSignature, webauthn } = require(
    `${__hooks}/lib/passkey.js`,
  )
  const { rpId, origin } = passkeyConfig()
  const body = e.requestInfo().body
  const accountId = consumeChallenge(e.app, body?.challenge, "login")

  let assertion
  try {
    assertion = webauthn.prepareAssertion(body, body.challenge, rpId, origin)
  } catch (err) {
    throw new UnauthorizedError(String(err.message || "Invalid passkey assertion"))
  }

  let passkey
  try {
    passkey = e.app.findFirstRecordByFilter(
      "cortex_passkeys",
      "credentialId = {:cid} && accountId = {:aid}",
      { cid: assertion.credentialId, aid: accountId },
    )
  } catch {
    throw new UnauthorizedError("Unknown passkey")
  }

  const storedCount = passkey.getInt("signCount")
  if ((storedCount > 0 || assertion.signCount > 0) && assertion.signCount <= storedCount) {
    throw new UnauthorizedError("Passkey counter check failed")
  }

  if (
    !verifyOpensslSignature(
      passkey.getString("publicKeyPem"),
      assertion.signedData,
      assertion.signatureBytes,
    )
  ) {
    throw new UnauthorizedError("Invalid passkey signature")
  }

  passkey.set("signCount", assertion.signCount)
  passkey.set("lastUsedAt", new Date().toISOString())
  e.app.save(passkey)

  const owner = e.app.findRecordById("cortex_accounts", accountId)
  if (!owner.getBool("owner")) throw new UnauthorizedError("Not authorized")
  return $apis.recordAuthResponse(e, owner, "passkey")
})

routerAdd("GET", "/api/cortex/passkey/list", (e) => {
  const keys = e.app.findRecordsByFilter(
    "cortex_passkeys",
    "accountId = {:id}",
    "-created",
    50,
    0,
    { id: e.auth.id },
  )
  e.json(200, {
    items: keys.map((k) => ({
      id: k.id,
      label: k.getString("label") || "Passkey",
      created: k.getString("created"),
      lastUsedAt: k.getString("lastUsedAt") || null,
    })),
  })
})

routerAdd("POST", "/api/cortex/passkey/register/options", (e) => {
  const { passkeyConfig, createChallenge, webauthn } = require(`${__hooks}/lib/passkey.js`)
  const { rpId } = passkeyConfig()
  const existing = e.app.findRecordsByFilter(
    "cortex_passkeys",
    "accountId = {:id}",
    "",
    50,
    0,
    { id: e.auth.id },
  )
  const challenge = createChallenge(e.app, "register", e.auth.id)
  const email = e.auth.getString("email")
  e.json(200, {
    challenge,
    rp: { name: "CORTEX", id: rpId },
    user: {
      id: webauthn.bytesToB64url(webauthn.utf8ToBytes(e.auth.id)),
      name: email,
      displayName: email,
    },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }],
    timeout: 60000,
    attestation: "none",
    authenticatorSelection: {
      authenticatorAttachment: "platform",
      userVerification: "required",
      residentKey: "preferred",
    },
    excludeCredentials: existing.map((k) => ({
      type: "public-key",
      id: k.getString("credentialId"),
    })),
  })
})

routerAdd("POST", "/api/cortex/passkey/register/verify", (e) => {
  const { passkeyConfig, consumeChallenge, validateOpensslPubkey, webauthn } = require(
    `${__hooks}/lib/passkey.js`,
  )
  const { rpId, origin } = passkeyConfig()
  const body = e.requestInfo().body
  const accountId = consumeChallenge(e.app, body?.challenge, "register")
  if (accountId !== e.auth.id) throw new UnauthorizedError("Account mismatch")

  let reg
  try {
    reg = webauthn.verifyRegistration(body, body.challenge, rpId, origin)
  } catch (err) {
    throw new BadRequestError(String(err.message || "Invalid passkey registration"))
  }

  validateOpensslPubkey(reg.publicKeyPem)

  const label = String(body?.label || "This device").trim().slice(0, 80) || "This device"
  const col = e.app.findCollectionByNameOrId("cortex_passkeys")
  const rec = new Record(col)
  rec.set("accountId", e.auth.id)
  rec.set("credentialId", reg.credentialId)
  rec.set("publicKeyPem", reg.publicKeyPem)
  rec.set("signCount", reg.signCount)
  rec.set("label", label)
  e.app.save(rec)

  e.json(200, {
    id: rec.id,
    label: rec.getString("label"),
    created: rec.getString("created"),
    lastUsedAt: null,
  })
})

routerAdd("DELETE", "/api/cortex/passkey/{id}", (e) => {
  const id = e.request.pathValue("id")
  let rec
  try {
    rec = e.app.findFirstRecordByFilter("cortex_passkeys", "id = {:id} && accountId = {:aid}", {
      id,
      aid: e.auth.id,
    })
  } catch {
    throw new NotFoundError("Passkey not found")
  }
  e.app.delete(rec)
  e.json(200, { ok: true })
})

cronAdd("cortex_passkey_challenge_gc", "17 * * * *", () => {
  const now = new Date().toISOString()
  const expired = $app.findRecordsByFilter(
    "cortex_passkey_challenges",
    "expiresAt < {:now}",
    "",
    0,
    0,
    { now },
  )
  for (const rec of expired) $app.delete(rec)
})
