import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { columns, csvPreview, type Mapping, parseCSV } from "../lib/csv";
import { euro, fullDate } from "../lib/expenses";
import { patch, token } from "../lib/records";
import { useLedger } from "../pages/Layout";
import { Confirm, type ConfirmRequest } from "./Confirm";
import { Sheet } from "./Sheet";

export function BillImport({ close }: { close: () => void }) {
  const { data, submit } = useLedger();
  const [table, setTable] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Mapping>({
    name: -1,
    amount: -1,
    category: -1,
    recurrence: -1,
    payment: -1,
    end: -1,
    interval: -1,
    notes: -1,
  });
  const [rows, setRows] = useState<ReturnType<typeof csvPreview>>([]);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const ready = rows.filter((row) => row.terms && !row.duplicate);

  async function open(file?: File) {
    setRows([]);
    setTable([]);
    if (!file) return;
    try {
      if (file.size > 200000) throw Error("Choose a CSV smaller than 200 KB.");
      const parsed = parseCSV(await file.text());
      setTable(parsed);
      setMapping(
        Object.fromEntries(
          columns.map((c) => [c, parsed[0].findIndex((h) => h.toLowerCase() === c)]),
        ) as Mapping,
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <Sheet title="Preview bills from CSV" close={close}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              setRows(csvPreview(data, table.slice(1), mapping));
              setError("");
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <p className="quiet">
            Use a header row and ISO dates (YYYY-MM-DD). Comma and semicolon separators are
            supported.
          </p>
          <label>
            CSV file
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void open(e.target.files?.[0])}
            />
          </label>
          {table.length > 0 && (
            <>
              <div className="pair">
                {columns.map((field) => (
                  <label key={field}>
                    {field === "payment" ? "first due date" : field}
                    <select
                      value={mapping[field]}
                      onChange={(e) => {
                        setMapping({ ...mapping, [field]: Number(e.target.value) });
                        setRows([]);
                      }}
                    >
                      <option value={-1}>Unmapped</option>
                      {table[0].map((name, i) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: The physical column position is the identifier, including identical headers.
                        <option key={`${i}:${name}`} value={i}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <Button type="submit">Preview rows</Button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {rows.length > 0 && (
            <div className="notice">
              <p>
                {ready.length} ready · {rows.filter((row) => row.duplicate).length} duplicates ·{" "}
                {rows.filter((row) => row.error).length} invalid
              </p>
              <ul className="preview-list">
                {rows.map((row) => (
                  <li key={row.line}>
                    {row.line}. {row.name}{" "}
                    {row.terms && `· ${euro(row.terms.amount)} · ${fullDate(row.terms.payment)}`}{" "}
                    {row.duplicate && "· Duplicate"} {row.error}
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                disabled={!ready.length}
                onClick={() => {
                  setConfirming({
                    title: `Import ${ready.length} ${ready.length === 1 ? "bill" : "bills"}?`,
                    message: "Only reviewed, non-duplicate rows will be added to your ledger.",
                    confirmLabel: "Import bills",
                    onConfirm: () => {
                      submit({
                        id: token(),
                        label: `CSV · ${ready.length} bills`,
                        changes: ready.flatMap((row) =>
                          row.terms
                            ? [patch(data, token(), { kind: "schedule", versions: [row.terms] })]
                            : [],
                        ),
                      });
                      close();
                    },
                  });
                }}
              >
                Confirm bills
              </Button>
            </div>
          )}
        </form>
      </Sheet>
      <Confirm request={confirming} close={() => setConfirming(null)} />
    </>
  );
}
