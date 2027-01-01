import { categoryCatalog, schedules } from "../lib/ledger";
import { entries, type Ledger } from "../lib/records";

const defaults = ["Housing", "Food", "Transport", "Health", "Leisure", "Subscriptions", "Other"];

export function ledgerCategories(ledger: Ledger) {
  const labels = [
    ...defaults,
    ...schedules(ledger).flatMap((s) => s.versions.map((v) => v.category)),
    ...entries(ledger, "spending").map(({ body }) => body.category),
    ...entries(ledger, "allowance").map(({ body }) => body.category),
  ];
  return [...categoryCatalog(ledger, labels).values()];
}

export function CategoryPicker({
  ledger,
  value,
  onChange,
  name,
  label = "Category",
  required = true,
}: {
  ledger: Ledger;
  value: string;
  onChange: (next: string) => void;
  name?: string;
  label?: string;
  required?: boolean;
}) {
  const options = ledgerCategories(ledger);
  const normalized = value.trim().toLowerCase();
  return (
    <div className="cat-picker">
      <label>
        {label}
        <input
          name={name}
          required={required}
          maxLength={60}
          placeholder="Choose or type a category"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      <fieldset className="cat-chips" aria-label="Suggested categories">
        {options.map((cat) => {
          const active = cat.trim().toLowerCase() === normalized;
          return (
            <button
              key={cat}
              type="button"
              className={active ? "cat-chip active" : "cat-chip"}
              aria-pressed={active}
              onClick={() => onChange(cat)}
            >
              {cat}
            </button>
          );
        })}
      </fieldset>
    </div>
  );
}
