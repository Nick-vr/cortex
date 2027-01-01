import { useForm, useStore } from "@tanstack/react-form";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import {
  at,
  cycles,
  endOf,
  euro,
  formatCentsInput,
  fullDate,
  parseCents,
  shift,
  type Terms,
  terms,
  today,
} from "../lib/expenses";
import { type Bill, bills, earlier, fromBill, later, nextBill, schedules } from "../lib/ledger";
import { type Ledger, type Operation, overlay, patch, schedule, token } from "../lib/records";
import { CategoryPicker } from "./CategoryPicker";
import { Confirm, type ConfirmRequest } from "./Confirm";
import { Sheet } from "./Sheet";

export type EditBill = { id?: string; row?: Bill; copy?: Terms; draft?: Operation; date: string };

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
  };
  const initial = attempted ?? copy ?? original;
  const [id, setId] = useState(request.id ?? token());
  const [error, setError] = useState("");
  const [effective, setEffective] = useState<"one" | "series">("series");
  const [previewed, setPreviewed] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const defaults = {
    ...initial,
    payment: attempted?.payment ?? anchor,
    start: copy ? anchor : initial.start,
    amount: initial.amount ? formatCentsInput(initial.amount) : "",
    interval: initial.interval ?? 1,
    end: copy ? "" : initial.end,
  };
  const form = useForm({
    defaultValues: defaults,
    onSubmit: () => {
      if (!proposal) {
        setError("Enter a name, category, valid due date and an amount such as 79,99.");
        return;
      }
      // Require an explicit before/after preview when modifying an existing bill,
      // but save brand-new bills in 1 tap.
      if (item && !previewed) {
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
  const fresh = !item;
  const derivedStart = fresh ? value.payment : earlier(value.start || value.payment, value.payment);
  const validate = terms.safeParse({
    ...value,
    amount: parseCents(value.amount),
    start: derivedStart,
    end: effective === "one" || value.recurrence === "Once" ? "" : value.end,
    effective: item ? from : value.payment,
    archived: effective === "series" && !!asOf?.archived && !asOf.paused,
    paused: effective === "series" && !!asOf?.paused,
    essential: undefined,
  });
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
              start: value.payment,
              payment: value.payment,
              effective: value.payment,
              archived: false,
              paused: false,
            },
          ]
        : fromBill(item, from, proposed, value.payment, anchor);
      const body = schedule.safeParse({ kind: "schedule", versions });
      if (body.success)
        proposal = {
          id: token(),
          label: proposed.name,
          changes: [patch(ledger, id, body.data)],
        };
    }
  }
  const previewStart = earlier(anchor, value.payment || anchor);
  const previewEnd = endOf(shift(later(anchor, value.payment || anchor).slice(0, 7), 2));
  function previewRows(source: Ledger) {
    return bills(source, previewStart, previewEnd, today()).filter((bill) => bill.schedule === id);
  }
  const upcomingPreview =
    !item && proposal
      ? previewRows(overlay(ledger, proposal))
          .filter((bill) => bill.status !== "Skipped")
          .slice(0, 3)
      : [];

  function changeState(action: "Archive" | "Pause" | "Resume" | "Delete") {
    if (!item || !asOf) return;
    const message =
      action === "Resume"
        ? `Resume from ${fullDate(from)}? The original recurrence anchor will be used.`
        : `${action} from ${fullDate(from)}? Earlier bills, payment history and reserves will be retained. Later schedule revisions will be replaced.`;
    setConfirming({
      title: `${action} bill?`,
      message,
      confirmLabel: `${action} bill`,
      danger: action === "Delete" || action === "Archive",
      onConfirm: () => {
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
      },
    });
  }

  function field(
    name: "name" | "amount" | "payment" | "end",
    label: string,
    type = "text",
    placeholder?: string,
  ) {
    return (
      <form.Field name={name}>
        {(f) => (
          <label>
            {label}
            <input
              type={type}
              required={name !== "end"}
              placeholder={placeholder}
              value={f.state.value}
              inputMode={name === "amount" ? "decimal" : undefined}
              aria-invalid={name === "amount" && !!value.amount && !parseCents(value.amount)}
              onChange={(e) => f.handleChange(e.target.value)}
            />
            {name === "amount" && !!value.amount && !parseCents(value.amount) && (
              <small role="alert">Use a positive EUR amount, for example 79,99.</small>
            )}
          </label>
        )}
      </form.Field>
    );
  }

  const showApplyToggle = !!item && !!focused && focused.terms.recurrence !== "Once";

  return (
    <>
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
          {showApplyToggle && (
            <fieldset className="seg-control" aria-label="Apply change to">
              <button
                type="button"
                className={effective === "one" ? "active" : ""}
                aria-pressed={effective === "one"}
                onClick={() => {
                  setEffective("one");
                  setPreviewed(false);
                }}
              >
                Only this payment
              </button>
              <button
                type="button"
                className={effective === "series" ? "active" : ""}
                aria-pressed={effective === "series"}
                onClick={() => {
                  setEffective("series");
                  setPreviewed(false);
                }}
              >
                This & future
              </button>
            </fieldset>
          )}
          {item && (
            <p className="quiet">
              Next unpaid {next ? `${fullDate(next.due)} · ${euro(next.terms.amount)}` : "—"} ·
              Effective {fullDate(from)}
            </p>
          )}
          <div className="pair">
            {field("name", "Name", "text", "e.g. Internet")}
            {field("amount", "Amount (€)", "text", "0,00")}
          </div>
          <form.Field name="category">
            {(f) => (
              <CategoryPicker
                ledger={ledger}
                value={f.state.value}
                onChange={(nextCat) => {
                  f.handleChange(nextCat);
                  setError("");
                  setPreviewed(false);
                }}
              />
            )}
          </form.Field>
          <div className="pair">
            {field("payment", "Due date", "date")}
            {effective !== "one" && (
              <form.Field name="recurrence">
                {(f) => (
                  <label>
                    Recurrence
                    <select
                      value={f.state.value}
                      onChange={(e) => {
                        const nextCycle = e.target.value as Terms["recurrence"];
                        f.handleChange(nextCycle);
                        if (!item) {
                          form.setFieldValue("automatic", nextCycle !== "Once" && !value.estimated);
                        }
                      }}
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
          {!item && upcomingPreview.length > 0 && (
            <p className="quiet">
              {value.recurrence === "Once"
                ? `One-off payment on ${fullDate(upcomingPreview[0].due)}`
                : `${value.recurrence}${value.interval > 1 && ["Weekly", "Monthly"].includes(value.recurrence) ? ` (every ${value.interval})` : ""} · next: ${upcomingPreview.map((b) => fullDate(b.due)).join(", ")}`}
            </p>
          )}
          <form.Field name="automatic">
            {(f) => (
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!f.state.value}
                  onChange={(e) => f.handleChange(e.target.checked)}
                />
                Auto-pay / direct debit (marks paid on due date)
              </label>
            )}
          </form.Field>
          <details>
            <summary>End date, options & notes</summary>
            <div className="form-grid" style={{ marginTop: 8 }}>
              {effective !== "one" &&
                value.recurrence !== "Once" &&
                field("end", "End date (optional)", "date")}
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
              <form.Field name="estimated">
                {(f) => (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!f.state.value}
                      onChange={(e) => {
                        f.handleChange(e.target.checked);
                        if (e.target.checked) form.setFieldValue("automatic", false);
                      }}
                    />
                    Estimated amount (turns off auto-pay)
                  </label>
                )}
              </form.Field>
              <form.Field name="cardSettlement">
                {(f) => (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!f.state.value}
                      onChange={(e) => f.handleChange(e.target.checked)}
                    />
                    Credit card statement (exclude from spending totals)
                  </label>
                )}
              </form.Field>
              <form.Field name="notes">
                {(f) => (
                  <label>
                    Notes (optional)
                    <textarea
                      maxLength={1000}
                      placeholder="Contract number, reference, reminder…"
                      value={f.state.value}
                      onChange={(e) => f.handleChange(e.target.value)}
                    />
                  </label>
                )}
              </form.Field>
            </div>
          </details>
          {item && previewed && proposal && (
            <div className="notice" role="status">
              <h3>Payment preview through {fullDate(previewEnd)}</h3>
              {[
                { label: "Before", source: ledger },
                { label: "After", source: overlay(ledger, proposal) },
              ].map(({ label, source }) => {
                const rows = previewRows(source).filter((bill) => bill.status !== "Skipped");
                return (
                  <p key={label}>
                    {label} · {euro(rows.reduce((sum, bill) => sum + bill.terms.amount, 0))}
                    <small>
                      {rows.length
                        ? rows
                            .slice(0, 5)
                            .map((bill) => `${fullDate(bill.due)} ${euro(bill.terms.amount)}`)
                            .join(" · ")
                        : "No bills"}
                      {rows.length > 5 && ` · plus ${rows.length - 5} more`}
                    </small>
                  </p>
                );
              })}
              {item.versions.some((v) => v.effective > from) && effective === "series" && (
                <p>Later schedule revisions will be replaced.</p>
              )}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {!item && (
            <label className="check">
              <input
                type="checkbox"
                checked={repeat}
                onChange={(e) => setRepeat(e.target.checked)}
              />
              Add another after saving
            </label>
          )}
          <Button type="submit">
            {!item ? "Save bill" : previewed ? "Save bill" : "Preview changes"}
          </Button>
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
      <Confirm request={confirming} close={() => setConfirming(null)} />
    </>
  );
}
