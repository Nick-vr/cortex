routerAdd("POST", "/api/flux/operations", (e) => {
  const flux = require(`${__hooks}/lib/flux.js`)
  const result = flux.apply(e.app, flux.owner(e), e.requestInfo().body)
  return e.json(result.status, result)
})
routerAdd("GET", "/api/flux/operations/{id}", (e) => {
  const flux = require(`${__hooks}/lib/flux.js`)
  const row = flux.lookup(e.app, "flux_operations", flux.owner(e), e.request.pathValue("id"))
  return e.json(200, { entries: row ? flux.json(row, "result") : null })
})
// Old clients park their writes until they reload the new app. No full-record
// request can overwrite the frozen source rows after the ledger rollout.
onRecordCreateRequest((e) => e.json(503, { message: "Update CORTEX to sync FLUX." }), "flux_expenses")
onRecordUpdateRequest((e) => e.json(503, { message: "Update CORTEX to sync FLUX." }), "flux_expenses")
onRecordDeleteRequest((e) => e.json(503, { message: "Update CORTEX to sync FLUX." }), "flux_expenses")
