// Reject invalid or unordered revisions before a malformed row can break the ledger.
onRecordValidate((e) => {
  const versions = JSON.parse(e.record.getString("versions") || "null")
  const validDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    s >= "1900-01-01" && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s
  const text = (s,n) => typeof s === "string" && s.trim().length > 0 && s.length <= n
  const paid = JSON.parse(e.record.getString("paidDates") || "null") || []
  if (!Array.isArray(paid) || !paid.every(validDate) || new Set(paid).size !== paid.length)
    throw new BadRequestError("Invalid paid dates")
  let previous = ""
  if (!Array.isArray(versions) || !versions.length) throw new BadRequestError("Missing expense terms")
  for (const v of versions) {
    if (!v || !text(v.name,100) || !text(v.category,60) ||
        typeof v.notes !== "string" || v.notes.length > 1000 ||
        typeof v.archived !== "boolean" ||
        !Number.isInteger(v.amount) || v.amount < 1 || v.amount > 99999999999 ||
        !["Once","Weekly","Monthly","Quarterly","Yearly"].includes(v.recurrence) ||
        !validDate(v.start) || !validDate(v.payment) || v.payment < v.start ||
        (v.end !== "" && (!validDate(v.end) || v.end < v.payment)) ||
        !validDate(v.effective) || v.effective <= previous) {
      throw new BadRequestError("Invalid expense revision")
    }
    previous = v.effective
  }
  return e.next()
}, "flux_expenses")
