// The existing table remains intact. Legacy markers are interpreted by the client.
migrate((app) => {
  const account = app.findCollectionByNameOrId("cortex_accounts")
  const ownerRead = '@request.auth.collectionName = "cortex_accounts" && @request.auth.owner = true && owner = @request.auth.id'
  for (const [name, columns, read] of [
    ["flux_entries", [
      { name: "revision", type: "number", required: true, min: 1, onlyInt: true },
      { name: "body", type: "json", maxSize: 600000 },
    ], ownerRead],
    ["flux_operations", [
      { name: "request", type: "json", required: true, maxSize: 800000 },
      { name: "result", type: "json", required: true, maxSize: 800000 },
    ], null],
  ]) {
    app.save(new Collection({
      name, type: "base", listRule: read, viewRule: read,
      createRule: null, updateRule: null, deleteRule: null,
      fields: [
        { name: "owner", type: "relation", collectionId: account.id, required: true, maxSelect: 1 },
        { name: "key", type: "text", required: true, max: 400 },
        ...columns,
      ],
      indexes: [`CREATE UNIQUE INDEX idx_${name}_owner_key ON ${name} (owner, key)`],
    }))
  }
}, () => {
  throw new Error("Restore the pre-migration snapshot with the matching CORTEX release.")
})
