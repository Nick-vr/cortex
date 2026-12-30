// Add server-only tables for WebAuthn passkey credentials and single-use challenges.
// Access is exclusively mediated by pocketbase/pb_hooks/40_passkey.pb.js.
migrate(
  (app) => {
    app.save(
      new Collection({
        name: "cortex_passkeys",
        type: "base",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        indexes: ["CREATE UNIQUE INDEX cortex_passkeys_cred_id ON cortex_passkeys (credentialId)"],
        fields: [
          { name: "accountId", type: "text", required: true },
          { name: "credentialId", type: "text", required: true },
          { name: "publicKeyPem", type: "text", required: true },
          { name: "signCount", type: "number", onlyInt: true, min: 0 },
          { name: "label", type: "text", max: 80 },
          { name: "lastUsedAt", type: "text" },
          { name: "created", type: "autodate", onCreate: true },
          { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
        ],
      }),
    )

    app.save(
      new Collection({
        name: "cortex_passkey_challenges",
        type: "base",
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        indexes: [
          "CREATE UNIQUE INDEX cortex_passkey_challenges_val ON cortex_passkey_challenges (challenge)",
        ],
        fields: [
          { name: "challenge", type: "text", required: true },
          { name: "kind", type: "text", required: true },
          { name: "accountId", type: "text" },
          { name: "expiresAt", type: "text", required: true },
          { name: "created", type: "autodate", onCreate: true },
        ],
      }),
    )
  },
  () => {
    throw new Error(
      "Restore the pre-migration snapshot with the matching CORTEX release. Never drop user data.",
    )
  },
)
