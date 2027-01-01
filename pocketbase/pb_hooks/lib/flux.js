const key = (v) => typeof v === "string" && /^[a-zA-Z0-9:_-]{1,400}$/.test(v)
const date = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  v >= "1900-01-01" && !isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
const text = (v, max) => typeof v === "string" && v.length <= max
const name = (v, max = 100) => text(v, max) && v.trim().length > 0
const int = (v, min = 0, max = 99999999999) => Number.isInteger(v) && v >= min && v <= max
const bool = (v) => typeof v === "boolean"
const optional = (v, check) => v === undefined || check(v)
const list = (v, max, check) => Array.isArray(v) && v.length <= max && v.every(check)
const oneOf = (v, ...items) => items.includes(v)
const signed = (v) => int(v, -99999999999)
const nullable = (v, check) => v === null || check(v)

function terms(v) {
  return v && name(v.name) && name(v.category, 60) && int(v.amount, 1) &&
    oneOf(v.recurrence, "Once", "Weekly", "Monthly", "Quarterly", "Yearly") &&
    date(v.start) && date(v.payment) && date(v.effective) && v.start <= v.payment &&
    (v.end === "" || (date(v.end) && v.end >= v.payment)) &&
    text(v.notes, 1000) && bool(v.archived) && optional(v.interval, (n) => int(n, 1, 120)) &&
    ["paused", "automatic", "essential", "estimated", "cardSettlement", "moved"].every((field) => optional(v[field], bool))
}
const snapshot = (v) => v && key(v.schedule) && date(v.due) && optional(v.cut, date) && terms(v.terms)
const movement = (v) => v && key(v.id) && date(v.date) && int(v.amount) && int(v.reserve, 0, v.amount) &&
  oneOf(v.type, "payment", "refund", "reimbursement") && (v.type === "payment" || v.reserve === 0) &&
  optional(v.correctedFrom, (rows) => list(rows, 250, (old) => old && date(old.date) &&
    int(old.amount) && int(old.reserve, 0, old.amount)))
const datedAmount = (v) => name(v.label) && int(v.amount) && date(v.date)
function body(v, id) {
  if (v === null) return true
  if (!v || typeof v !== "object") return false
  switch (v.kind) {
    case "schedule":
      return list(v.versions, 1000, terms) && v.versions.length > 0 &&
        v.versions.every((row, i) => !i || row.effective > v.versions[i - 1].effective) &&
        optional(v.hidden, (hidden) => hidden === true)
    case "settlement":
      return id.startsWith("p:") && snapshot(v.original) && id.startsWith("p:" + v.original.schedule + ":") &&
        bool(v.closed) && list(v.movements, 250, movement) &&
        new Set(v.movements.map((row) => row.id)).size === v.movements.length
    case "adjustment":
      return id.startsWith("a:") && snapshot(v.original) && id.startsWith("a:" + v.original.schedule + ":") &&
        date(v.due) && terms(v.terms) && bool(v.skipped)
    case "legacyMarker":
      return key(v.schedule) && date(v.due) && id === "l:" + v.schedule + ":" + v.due &&
        bool(v.paid) && optional(v.original, snapshot) && optional(v.occurrence, (occurrence) => key(occurrence) && occurrence.startsWith(v.schedule + ":"))
    case "profile":
      return id === "profile" && nullable(v.balance, signed) && nullable(v.asOf, date) &&
        nullable(v.floor, int) && int(v.emergency) && bool(v.complete)
    case "income":
      return datedAmount(v) && oneOf(v.cadence, "Monthly", "Once") && optional(v.anchor, date) && bool(v.confirmed) &&
        optional(v.end, (d) => date(d) && d >= v.date)
    case "receipt":
      return datedAmount(v) && optional(v.expected, key) && optional(v.expectedDate, date) &&
        Boolean(v.expected) === Boolean(v.expectedDate)
    case "allowance":
      return name(v.category, 60) && int(v.amount) && date(v.from)
    case "spending":
      return datedAmount(v) && name(v.category, 60) &&
        oneOf(v.type, "purchase", "refund", "reimbursement", "cardPurchase", "cardRepayment")
    case "reserve":
      return key(v.schedule) && id === "reserve:" + v.schedule && int(v.amount) && date(v.asOf)
    case "goal":
      return name(v.label) && int(v.target) && int(v.allocated) && date(v.asOf) &&
        int(v.priority, 1, 1000) && date(v.deadline) && oneOf(v.type, "Emergency", "Short term", "Long term")
    case "transfer":
      return datedAmount(v) && key(v.target) && oneOf(v.direction, "deposit", "withdrawal")
    case "category":
      return id.startsWith("c:") && name(v.label, 60) && optional(v.merge, (other) => key(other) && other !== id)
    case "reconciliation":
      return id.startsWith("reconcile:") && signed(v.opening) && signed(v.closing) && text(v.note, 1000)
    default: return false
  }
}

function lookup(app, collection, owner, id) {
  return app.findRecordsByFilter(collection, "owner = {:owner} && key = {:key}", "", 1, 0, {owner, key: id})[0]
}
const json = (record, field) => JSON.parse(record.getString(field) || "null")
function comparable(value) {
  if (Array.isArray(value)) return value.map(comparable)
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, comparable(value[k])]))
  }
  return value
}
function apply(app, owner, request) {
  if (!request || !key(request.id) || !Array.isArray(request.changes) || request.changes.length < 1 ||
      request.changes.length > 150 || JSON.stringify(request).length > 700000 ||
      !request.changes.every((c) => c && key(c.key) && int(c.revision) && body(c.body, c.key)) ||
      new Set(request.changes.map((c) => c.key)).size !== request.changes.length) {
    return { status: 400, message: "Invalid FLUX operation or record." }
  }
  let outcome
  app.runInTransaction((tx) => {
    const receipt = lookup(tx, "flux_operations", owner, request.id)
    if (receipt) {
      outcome = JSON.stringify(comparable(json(receipt, "request"))) === JSON.stringify(comparable(request))
        ? { status: 200, entries: json(receipt, "result") }
        : { status: 409, message: "This operation ID already has a different result." }
      return
    }
    const current = request.changes.map((change) => lookup(tx, "flux_entries", owner, change.key))
    const conflict = request.changes.findIndex((change, i) => (current[i]?.getInt("revision") ?? 0) !== change.revision)
    if (conflict >= 0) {
      outcome = { status: 409, message: "Another device changed this record. Review both values before applying your version." }
      return
    }
    const incompatible = request.changes.some((change, i) => {
      const previous = current[i] && json(current[i], "body")
      if (!previous) return false
      // Financial history can be corrected explicitly. A tombstone cannot erase it.
      if (!change.body) return ["settlement", "schedule", "legacyMarker"].includes(previous.kind)
      return previous.kind !== change.body.kind
    })
    if (incompatible) {
      outcome = { status: 400, message: "This operation would replace a record with an incompatible type." }
      return
    }
    const incoming = new Map(request.changes.map((change) => [change.key, change.body]))
    function entry(id) {
      if (incoming.has(id)) return incoming.get(id)
      const row = lookup(tx, "flux_entries", owner, id)
      return row && json(row, "body")
    }
    function hasSchedule(id) {
      return entry(id)?.kind === "schedule" ||
        tx.findRecordsByFilter("flux_expenses", "id = {:key}", "", 1, 0, {key:id}).length > 0
    }
    const invalidReference = request.changes.some((change) => {
      const current = change.body
      if (!current) return false
      if (["settlement", "adjustment"].includes(current.kind)) return !hasSchedule(current.original.schedule)
      if (["reserve", "legacyMarker"].includes(current.kind)) return !hasSchedule(current.schedule)
      if (current.kind === "category" && current.merge) {
        const visited = new Set([change.key])
        let target = current.merge
        while (target) {
          if (visited.has(target)) return true
          visited.add(target)
          target = entry(target)?.merge
        }
      }
      return false
    })
    if (invalidReference) {
      outcome = { status: 400, message: "A bill reference is missing or the category merge would create a cycle." }
      return
    }
    const collection = tx.findCollectionByNameOrId("flux_entries")
    const entries = request.changes.map((change, i) => {
      const record = current[i] || new Record(collection)
      const revision = change.revision + 1
      record.set("owner", owner)
      record.set("key", change.key)
      record.set("revision", revision)
      record.set("body", change.body)
      tx.save(record)
      return { key: change.key, revision, body: change.body }
    })
    const log = new Record(tx.findCollectionByNameOrId("flux_operations"))
    log.set("owner", owner)
    log.set("key", request.id)
    log.set("request", request)
    log.set("result", entries)
    tx.save(log)
    outcome = { status: 200, entries }
  })
  return outcome
}
function owner(e) {
  if (!e.auth || e.auth.collection().name !== "cortex_accounts" || !e.auth.getBool("owner"))
    throw new UnauthorizedError("Sign in to CORTEX")
  return e.auth.id
}
module.exports = { apply, json, lookup, owner }
