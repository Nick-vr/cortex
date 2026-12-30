import * as Dialog from "@radix-ui/react-dialog";
import { useForm } from "@tanstack/react-form";
import { X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { at, cents, cycles, type Expense, revise, type Terms, terms } from "../lib/expenses";
import { useExpenses } from "../lib/mutations";
export function Editor({ item, date, close }: { item?: Expense; date: string; close: () => void }) {
  const { data = [], change } = useExpenses();
  const previous = item && (at(item, date) ?? item.versions[0]);
  const [error, setError] = useState("");
  const initial: Terms = previous ?? {
    name: "",
    category: "",
    recurrence: "Monthly",
    amount: 0,
    start: date,
    payment: date,
    end: "",
    effective: date,
    notes: "",
    archived: false,
  };
  const multi = !!item && (initial.recurrence !== "Once" || item.versions.length > 1);
  const effective = multi && date > initial.effective ? date : initial.effective;
  const form = useForm({
    defaultValues: {
      ...initial,
      effective,
      amount: initial.amount ? (initial.amount / 100).toFixed(2).replace(".", ",") : "",
    },
    onSubmit: ({ value }) => {
      const result = terms.safeParse({
        ...value,
        effective: multi ? value.effective : value.start,
        amount: cents(value.amount),
      });
      if (!result.success) {
        setError(result.error.issues[0]?.message ?? "Check your entries.");
        return;
      }
      if (multi && result.data.end && result.data.end < value.effective) {
        setError(
          "End date precedes the change. Choose an earlier effective date or archive instead.",
        );
        return;
      }
      const id = item?.id ?? crypto.randomUUID().replaceAll("-", "").slice(0, 15);
      const next = revise(item ?? { id, versions: [], paidDates: [] }, result.data);
      if (
        item?.versions.some((v) => v.effective > result.data.effective) &&
        !confirm("Replace scheduled changes from this date onward?")
      )
        return;
      change({ id, value: next, create: !item });
      close();
    },
  });
  function field(
    name: "name" | "amount" | "start" | "payment" | "effective" | "end" | "category" | "notes",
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
              list={name === "category" ? "categories" : undefined}
              inputMode={name === "amount" ? "decimal" : undefined}
              onChange={(e) => f.handleChange(e.target.value)}
            />
          </label>
        )}
      </form.Field>
    );
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="flux-shade" />
        <Dialog.Content className="flux editor" aria-describedby={undefined}>
          <div className="line">
            <Dialog.Title>{item ? "Edit expense" : "New expense"}</Dialog.Title>
            <Dialog.Close aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void form.handleSubmit();
            }}
          >
            {field("name", "Name")}
            <div className="pair">
              {field("amount", "Amount (€)")}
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
            </div>
            {field("category", "Category")}
            <datalist id="categories">
              {[
                ...new Set([
                  "Housing",
                  "Food",
                  "Transport",
                  "Health",
                  "Leisure",
                  "Subscriptions",
                  "Other",
                  ...data.flatMap((e) => e.versions.map((v) => v.category)),
                ]),
              ].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </datalist>
            <div className="pair">
              {field("start", "Start date", "date")}
              {field("payment", "First payment", "date")}
            </div>
            {field("end", "End date (optional)", "date")}
            {field("notes", "Notes (optional)")}
            {multi && field("effective", "Apply changes from", "date")}
            {error && <p role="alert">{error}</p>}
            <Button type="submit">Save expense</Button>
            {item && (
              <div className="line">
                {multi && (
                  <button
                    type="button"
                    onClick={() => {
                      const from = form.getFieldValue("effective");
                      if (!from || from < item.versions[0].effective) {
                        setError("Choose a valid effective date.");
                        return;
                      }
                      if (
                        !confirm(
                          `${initial.archived ? "Resume" : "Archive"} from ${from} and replace later changes?`,
                        )
                      )
                        return;
                      change({
                        id: item.id,
                        value: revise(item, {
                          ...initial,
                          archived: !initial.archived,
                          effective: from,
                        }),
                      });
                      close();
                    }}
                  >
                    {initial.archived ? "Resume" : "Archive"}
                  </button>
                )}
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    if (confirm("Delete this expense and its entire history?")) {
                      change({ id: item.id, value: null });
                      close();
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
