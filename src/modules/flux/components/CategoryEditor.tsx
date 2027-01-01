import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { categoryId, categoryOf } from "../lib/ledger";
import { patch, token } from "../lib/records";
import { useLedger } from "../pages/Layout";
import { Sheet } from "./Sheet";

export function CategoryEditor({
  catalog,
  close,
}: {
  catalog: Map<string, string>;
  close: () => void;
}) {
  const { data, submit } = useLedger();
  const [id, setId] = useState([...catalog.keys()][0] ?? "");
  const [label, setLabel] = useState(catalog.get(id) ?? "");
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  return (
    <Sheet title="Rename or merge categories" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!id || !label.trim()) return;
          if (
            target &&
            !confirm(
              `Merge ${catalog.get(id)} into ${catalog.get(target)} across bills, allowances and spending?`,
            )
          )
            return;
          const newLabel = label.trim();
          const alias = categoryId(newLabel);
          const resolved = categoryOf(data, newLabel).id;
          if (!target && resolved !== id && catalog.has(resolved)) {
            setError("That name already belongs to a category. Choose it under Merge into.");
            return;
          }
          const changes = [
            patch(data, id, { kind: "category", label: newLabel, merge: target || undefined }),
          ];
          if (!target && alias !== id && resolved !== id)
            changes.push(patch(data, alias, { kind: "category", label: newLabel, merge: id }));
          submit({ id: token(), label: `Category · ${newLabel}`, changes });
          close();
        }}
      >
        <label>
          Category
          <select
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setLabel(catalog.get(e.target.value) ?? "");
              setTarget("");
            }}
          >
            {[...catalog].map(([key, text]) => (
              <option value={key} key={key}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label>
          Merge into
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Keep this category</option>
            {[...catalog]
              .filter(([key]) => key !== id)
              .map(([key, text]) => (
                <option value={key} key={key}>
                  {text}
                </option>
              ))}
          </select>
        </label>
        {!target && (
          <label>
            Display name
            <input
              value={label}
              required
              maxLength={60}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <Button type="submit">{target ? "Merge categories" : "Save category name"}</Button>
      </form>
    </Sheet>
  );
}
