import { useForm, useStore } from "@tanstack/react-form";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import {
  at,
  cycles,
  endOf,
  euro,
  parseCents,
  shift,
  type Terms,
  terms,
  today,
} from "../lib/expenses";
import { type Bill, bills, earlier, fromBill, later, nextBill, schedules } from "../lib/ledger";
import { type Ledger, type Operation, overlay, patch, schedule, token } from "../lib/records";
import { Sheet } from "./Sheet";

export type EditBill = { id?: string; row?: Bill; copy?: Terms; draft?: Operation; date: string };
const amountText = (n: number) => (n ? (n / 100).toFixed(2).replace(".", ",") : "");
export function Editor({
  request,
  ledger: currentLedger,
  close,
  duplicate,
  submit,
}: {
  request: EditBill;
  ledger: Ledger;
  close: () => void;
  duplicate?: (copy: Terms) => void;
  submit: (operation: Operation) => void;
}) {
  const [ledger] = useState(currentLedger);
  const { row, date, copy, draft } = request;
  const item = schedules(ledger).find((s) => s.id === request.id);
  const next = item && nextBill(ledger, item, date);
  const asOf = item && (at(item, date) ?? item.versions[0]);
  const locked = row && (row.legacy || row.settlement);
  const focused = locked ? next : (row ?? next);
  const anchor = focused?.due ?? date;
  const from = focused?.cut ?? anchor;
  const previous = focused?.terms ?? asOf;
  const change = draft?.changes[0];
  const attempted =
    change?.body?.kind === "schedule"
      ? change.body.versions.at(-1)
      : change?.body?.kind === "adjustment"
        ? { ...change.body.terms, payment: change.body.due }
        : undefined;
  const original: Terms = previous ?? {
    name: "",
    category: "",
    amount: 0,
    recurrence: "Monthly",
    start: date,
    payment: date,
    effective: date,
    end: "",
    notes: "",
    archived: false,
    automatic: true,
    essential: true,
  };
  const initial = attempted ?? copy ?? original;
  const [id, setId] = useState(request.id ?? token());
  const [error, setError] = useState("");
  const [effective, setEffective] = useState("series");
  const [previewed, setPreviewed] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const defaults = {
    ...initial,
    payment: attempted?.payment ?? anchor,
    start: copy ? anchor : initial.start,
    amount: amountText(initial.amount),
    interval: initial.interval ?? 1,
    end: copy ? "" : initial.end,
  };
  const form = useForm({
    defaultValues: defaults,
    onSubmit: () => {
      if (!proposal)
        return setError("Enter a name, category, valid dates and an amount such as 1.234,56.");
      if (!previewed) {
        setPreviewed(true);
        return;
      }
      submit(proposal);
      if (repeat && !item) {
        form.reset({ ...defaults, name: "", amount: "", notes: "" });
        setId(token());
        setPreviewed(false);
      } else close();
    },
  });
  const value = useStore(form.store, (state) => state.values);
  const fresh = !item || effective === "extra";
  const validate = terms.safeParse({
    ...value,
    amount: parseCents(value.amount),
    start:
      effective === "extra"
        ? value.payment
        : fresh
          ? value.start
          : earlier(value.start, value.payment),
    end: effective === "one" || effective === "extra" ? "" : value.end,
    effective: item ? from : value.start,
    archived: effective === "series" && !!asOf?.archived && !asOf.paused,
    paused: effective === "series" && !!asOf?.paused,
  });
  const [extraId] = useState(token);
  const proposed = validate.success ? validate.data : undefined;
  let proposal: Operation | undefined;
  if (proposed) {
    if (item && focused && effective === "one") {
      const expected = { ...proposed, recurrence: focused.terms.recurrence };
      proposal = {
        id: token(),
        label: proposed.name,
        changes: [
          patch(ledger, `a:${focused.id}`, {
            kind: "adjustment",
            original: focused,
            due: value.payment,
            terms: expected,
            skipped: false,
          }),
        ],
      };
    } else {
      const versions = fresh
        ? [
            {
              ...proposed,
              payment: value.payment,
              effective: effective === "extra" ? value.payment : value.start,
              archived: false,
              paused: false,
              recurrence: effective === "extra" ? ("Once" as const) : proposed.recurrence,
            },
          ]
        : fromBill(item, from, proposed, value.payment, anchor);
      const body = schedule.safeParse({ kind: "schedule", versions });
      if (body.success)
        proposal = {
          id: token(),
          label: proposed.name,
          changes: [patch(ledger, effective === "extra" ? extraId : id, body.data)],
        };
    }
  }
  const previewStart = earlier(anchor, value.payment || anchor);
  const previewEnd = endOf(shift(later(anchor, value.payment || anchor).slice(0, 7), 2));
  function previewRows(source: Ledger) {
    return bills(source, previewStart, previewEnd, today()).filter(
      (bill) => bill.schedule === id || (effective === "extra" && bill.schedule === extraId),
    );
  }
  function changeState(action: "Archive" | "Pause" | "Resume" | "Delete") {
    if (!item || !asOf) return;
    const message =
      action === "Resume"
        ? `Resume from ${from}? The original recurrence anchor will be used.`
        : `${action} from ${from}? Earlier bills, payment history and reserves will be retained. Later schedule revisions will be replaced.`;
    if (!confirm(message)) return;
    const versions = [
      ...item.versions.filter((v) => v.effective < from),
      {
        ...asOf,
        moved: false,
        effective: from,
        paused: action === "Pause",
        archived: action === "Archive" || action === "Delete",
      },
    ];
    submit({
      id: token(),
      label: asOf.name,
      changes: [
        patch(ledger, item.id, {
          kind: "schedule",
          versions,
          hidden: action === "Delete" ? true : undefined,
        }),
      ],
    });
    close();
  }
  function field(
    name: "name" | "amount" | "category" | "start" | "payment" | "end" | "notes",
    label: string,
    type = "text",
  ) {
    return (
      <form.Field name={name}>
        {(f) => (
          <label>
            {label}
            <input
              type={type}
              required={name !== "end" && name !== "notes"}
              value={f.state.value}
              inputMode={name === "amount" ? "decimal" : undefined}
              aria-invalid={name === "amount" && !!value.amount && !parseCents(value.amount)}
              list={name === "category" ? "bill-categories" : undefined}
              onChange={(e) => f.handleChange(e.target.value)}
            />
            {name === "amount" && !!value.amount && !parseCents(value.amount) && (
              <small role="alert">Use a positive EUR amount, for example 1.234,56.</small>
            )}
          </label>
        )}
      </form.Field>
    );
  }
  return (
    <Sheet title={item ? "Edit bill" : "New bill"} close={close}>
      <form
        onChange={() => {
          setError("");
          setPreviewed(false);
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        {locked && (
          <p className="quiet">
            Payment history is retained. Changes start with the next unpaid bill.
          </p>
        )}
        {item && focused && (
          <label>
            Apply to
            <select value={effective} onChange={(e) => setEffective(e.target.value)}>
              <option value="one">This payment</option>
              <option value="series">This and future payments</option>
              <option value="extra">Add an extra bill</option>
            </select>
          </label>
        )}
        {item && (
          <p className="quiet">
            Next unpaid {next ? `${next.due} · ${euro(next.terms.amount)}` : "—"} · Effective {from}
          </p>
        )}
        {field("name", "Name")}
        <div className="pair">
          {field("amount", "Amount (€)")}
          {field("category", "Category")}
        </div>
        <datalist id="bill-categories">
          {[
            ...new Set([
              "Housing",
              "Food",
              "Transport",
              "Health",
              "Leisure",
              "Subscriptions",
              "Other",
              ...schedules(ledger).flatMap((s) => s.versions.map((v) => v.category)),
            ]),
          ].map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <div className="pair">
          {field("payment", "Due date", "date")}
          {effective !== "one" && effective !== "extra" && (
            <form.Field name="recurrence">
              {(f) => (
                <label>
                  Recurrence
                  <select
                    value={f.state.value}
                    onChange={(e) => f.handleChange(e.target.value as Terms["recurrence"])}
                  >
                    {cycles.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              )}
            </form.Field>
          )}
        </div>
        <p className="quiet">
          {effective === "one" || effective === "extra" || value.recurrence === "Once"
            ? "One payment"
            : `${value.recurrence}${value.interval > 1 && ["Weekly", "Monthly"].includes(value.recurrence) ? ` · every ${value.interval} ${value.recurrence === "Weekly" ? "weeks" : "months"}` : ""}`}
        </p>
        <form.Field name="automatic">
          {(f) => (
            <label className="check">
              <input
                type="checkbox"
                checked={!!f.state.value}
                onChange={(e) => f.handleChange(e.target.checked)}
              />
              Automatic payment (marks paid on due date)
            </label>
          )}
        </form.Field>
        <details>
          <summary>Dates, options and notes</summary>
          <div className="form-grid">
            {fresh && field("start", "Start date", "date")}
            {effective !== "one" && field("end", "End date (optional)", "date")}
            {["Weekly", "Monthly"].includes(value.recurrence) && effective === "series" && (
              <form.Field name="interval">
                {(f) => (
                  <label>
                    Repeat every {value.recurrence === "Weekly" ? "N weeks" : "N months"}
                    <input
                      type="number"
                      min={1}
                      max={120}
                      required
                      value={f.state.value}
                      onChange={(e) => f.handleChange(e.target.valueAsNumber)}
                    />
                  </label>
                )}
              </form.Field>
            )}
            {(["essential", "estimated", "cardSettlement"] as const).map((key, index) => (
              <form.Field key={key} name={key}>
                {(f) => (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!f.state.value}
                      onChange={(e) => f.handleChange(e.target.checked)}
                    />
                    {
                      [
                        "Essential",
                        "Estimated amount",
                        "Card repayment for purchases already entered",
                      ][index]
                    }
                  </label>
                )}
              </form.Field>
            ))}
            {field("notes", "Notes (optional)")}
          </div>
        </details>
        {previewed && proposal && (
          <div className="notice" role="status">
            <h3>Payment preview through {previewEnd}</h3>
            {[
              { label: "Before", source: ledger },
              { label: "After", source: overlay(ledger, proposal) },
            ].map(({ label, source }) => {
              const rows = previewRows(source).filter((bill) => bill.status !== "Skipped");
              return (
                <p key={label}>
                  {label} · {euro(rows.reduce((total, bill) => total + bill.terms.amount, 0))}
                  <small>
                    {rows.length
                      ? rows
                          .slice(0, 5)
                          .map((bill) => `${bill.due} ${euro(bill.terms.amount)}`)
                          .join(" · ")
                      : "No bills"}
                    {rows.length > 5 && ` · plus ${rows.length - 5} more`}
                  </small>
                </p>
              );
            })}
            {item?.versions.some((v) => v.effective > from) && effective === "series" && (
              <p>Later schedule revisions will be replaced.</p>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {!item && (
          <label className="check">
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
            Add another after saving
          </label>
        )}
        <Button type="submit">{previewed ? "Save bill" : "Preview changes"}</Button>
        {item && (
          <div className="actions">
            {duplicate && asOf && (
              <button type="button" className="outline" onClick={() => duplicate(asOf)}>
                Duplicate
              </button>
            )}
            {asOf?.archived || asOf?.paused ? (
              <button type="button" className="outline" onClick={() => changeState("Resume")}>
                Resume
              </button>
            ) : (
              <>
                <button type="button" className="outline" onClick={() => changeState("Pause")}>
                  Pause
                </button>
                <button type="button" className="outline" onClick={() => changeState("Archive")}>
                  Archive
                </button>
              </>
            )}
            {!item.hidden && (
              <button
                className="outline danger"
                type="button"
                onClick={() => changeState("Delete")}
              >
                Delete
              </button>
            )}
          </div>
        )}
      </form>
    </Sheet>
  );
}
