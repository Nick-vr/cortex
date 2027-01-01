import { onlineManager, useIsMutating } from "@tanstack/react-query";
import { Link, Outlet, useNavigate, useRouterState, useSearch } from "@tanstack/react-router";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  PieChart,
  Plus,
  ReceiptEuro,
  Target,
} from "lucide-react";
import { createContext, useContext, useState, useSyncExternalStore } from "react";
import { Confirm, type ConfirmRequest } from "../components/Confirm";
import { type EditBill, Editor } from "../components/Editor";
import { Settlement } from "../components/Settlement";
import { euro, fullDate, monthName, shift, today } from "../lib/expenses";
import type { Bill } from "../lib/ledger";
import { clearDraft, useExpenses } from "../lib/mutations";
import { type Ledger, type Operation, type Payload, patch, token } from "../lib/records";
import "../flux.css";

interface Context {
  data: Ledger;
  month: string;
  date: string;
  queued: number;
  readOnly: boolean;
  edit: (request?: Omit<EditBill, "date"> & { date?: string }) => void;
  pay: (row: Bill) => void;
  submit: (operation: Operation) => void;
  select: (month: string) => void;
}
const context = createContext<Context | null>(null);
export function useLedger() {
  const value = useContext(context);
  if (!value) throw Error("Missing FLUX layout");
  return value;
}
const subscribe = (fn: () => void) => onlineManager.subscribe(fn);

function describePayload(body: Payload | null | undefined): string[] {
  if (!body) return ["No record"];
  if (body.kind === "schedule")
    return body.versions.map(
      (v) =>
        `${fullDate(v.effective)} · ${v.name} · ${euro(v.amount)} · ${v.recurrence}${v.archived ? " · archived" : v.paused ? " · paused" : ""}`,
    );
  if (body.kind === "adjustment")
    return [
      `${body.terms.name} · ${euro(body.terms.amount)} · ${fullDate(body.due)}${body.skipped ? " · skipped" : ""}`,
    ];
  if (body.kind === "settlement")
    return body.movements.map((p) => `${p.type} · ${fullDate(p.date)} · ${euro(p.amount)}`);
  return [JSON.stringify(body)];
}

const navItems = [
  { to: "/flux", label: "Overview", Icon: LayoutGrid },
  { to: "/flux/schedules", label: "Bills", Icon: ReceiptEuro },
  { to: "/flux/planning", label: "Planning", Icon: Target },
  { to: "/flux/insights", label: "Insights", Icon: PieChart },
] as const;

export function Layout() {
  const now = today();
  const { month = now.slice(0, 7) } = useSearch({ from: "/flux" });
  const date = now.startsWith(month) ? now : `${month}-01`;
  const navigate = useNavigate();
  const select = (next: string) => {
    if (/^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(next))
      void navigate({ to: ".", search: { month: next } });
  };
  const [editing, setEdit] = useState<EditBill | null>(null);
  const [paying, setPay] = useState<Bill | null>(null);
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const { data, isError, refetch, submit, drafts, pending } = useExpenses();
  const queued = useIsMutating({ mutationKey: ["flux"] });
  const online = useSyncExternalStore(subscribe, () => onlineManager.isOnline());
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, "") });
  const readOnly = import.meta.env.DEV;
  const edit: Context["edit"] = (request) => setEdit({ date, ...request });
  const shortMonth = `${monthName(month, true)} ${month.slice(0, 4)}`;
  const isPlanning = path === "/flux/planning";

  return (
    <main className="flux ledger">
      <header className="topbar">
        <Link to="/" className="brand-link" aria-label="Back to CORTEX">
          <span className="brand-chip" aria-hidden="true">
            <ArrowLeft size={17} />
          </span>
          <span className="brand-meta">
            <strong>FLUX</strong>
            <span>Personal cashflow</span>
          </span>
        </Link>
        {isPlanning ? (
          <span className="pill">Live from today</span>
        ) : (
          <div className="month">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => select(shift(month, -1))}
            >
              <ChevronLeft size={18} />
            </button>
            <div className="month-picker">
              <span className="month-label" aria-hidden="true">
                {shortMonth}
              </span>
              <input
                type="month"
                aria-label="Selected month"
                value={month}
                onChange={(e) => select(e.target.value)}
              />
            </div>
            <button type="button" aria-label="Next month" onClick={() => select(shift(month, 1))}>
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </header>

      <div className="flux-dock">
        <nav aria-label="FLUX">
          {navItems.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              search={{ month }}
              aria-current={path === to ? "page" : undefined}
              activeOptions={{ exact: true }}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <button
          type="button"
          aria-label="Add bill"
          className="add"
          onClick={() => edit()}
          disabled={!data || readOnly}
        >
          <Plus size={20} aria-hidden="true" />
          <span className="add-text">Add bill</span>
        </button>
      </div>

      {(!online || queued > 0) && (
        <div className="sync">
          <p role="status">
            {online ? "Syncing" : "Offline"}
            {queued > 0 ? ` · ${queued} pending` : ""}
          </p>
          {pending.length > 0 && (
            <details>
              <summary>Pending changes</summary>
              <ul>
                {pending.map((operation) => (
                  <li key={operation.id}>{operation.label}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {readOnly && (
        <p className="quiet" style={{ marginBottom: 10 }}>
          Connected development is read-only.
        </p>
      )}
      {isError && (
        <div className="notice danger-box" style={{ marginBottom: 12 }}>
          <button type="button" className="outline" onClick={() => refetch()}>
            Couldn’t load the ledger. Retry
          </button>
        </div>
      )}
      {data && drafts.length > 0 && (
        <section className="notice drafts" aria-label="Saved drafts" style={{ marginBottom: 14 }}>
          <h2 style={{ marginBottom: 6 }}>Changes to review</h2>
          {drafts.map(({ operation, legacy, reason, id }) => {
            const first = operation?.changes[0];
            const canEdit = first?.body?.kind === "schedule";
            return (
              <details key={id}>
                <summary>
                  {operation?.label ??
                    legacy?.value?.versions.at(-1)?.name ??
                    legacy?.id ??
                    "Legacy change"}
                </summary>
                <p>{reason}</p>
                {operation?.changes.map((change) => {
                  const currentBody =
                    data.entities.find((e) => e.key === change.key)?.body ??
                    (data.legacy.some((e) => e.id === change.key)
                      ? {
                          kind: "schedule" as const,
                          versions: data.legacy.find((e) => e.id === change.key)?.versions ?? [],
                        }
                      : undefined);
                  return (
                    <div key={change.key} className="draft-compare">
                      <div className="draft-card">
                        <h3>Current</h3>
                        <ul className="draft-lines">
                          {describePayload(currentBody).map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="draft-card">
                        <h3>Draft</h3>
                        <ul className="draft-lines">
                          {describePayload(change.body).map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  );
                })}
                {legacy && <pre>{JSON.stringify(legacy, null, 2)}</pre>}
                <div className="actions" style={{ marginTop: 8 }}>
                  {canEdit && (
                    <button
                      type="button"
                      className="outline accent"
                      onClick={() => edit({ id: first.key, draft: operation })}
                    >
                      Correct bill
                    </button>
                  )}
                  {operation && (
                    <button
                      type="button"
                      className="outline"
                      onClick={() => {
                        setConfirming({
                          title: "Apply saved draft?",
                          message: "Apply these reviewed values over the current server records?",
                          confirmLabel: "Apply draft",
                          onConfirm: () => {
                            submit({
                              id: operation.id,
                              label: operation.label,
                              changes: operation.changes.map((c) => patch(data, c.key, c.body)),
                            });
                          },
                        });
                      }}
                    >
                      Apply draft
                    </button>
                  )}
                  <button
                    type="button"
                    className="outline danger"
                    onClick={() => {
                      setConfirming({
                        title: "Discard saved draft?",
                        message: "Remove this unapplied draft from this device?",
                        confirmLabel: "Discard draft",
                        danger: true,
                        onConfirm: () => clearDraft(id),
                      });
                    }}
                  >
                    Discard draft
                  </button>
                </div>
              </details>
            );
          })}
        </section>
      )}
      {data ? (
        <context.Provider
          value={{ data, month, date, queued, readOnly, edit, pay: setPay, submit, select }}
        >
          <Outlet />
        </context.Provider>
      ) : (
        !isError && (
          <p className="quiet">{online ? "Loading…" : "No saved ledger on this device."}</p>
        )
      )}
      {data && editing && (
        <Editor
          key={`${editing.id ?? "new"}:${editing.copy?.name ?? ""}:${editing.draft?.id ?? ""}`}
          request={editing}
          ledger={data}
          close={() => setEdit(null)}
          duplicate={(copy) => setEdit({ date, copy })}
          submit={(op) => submit({ ...op, id: editing.draft?.id ?? token() })}
        />
      )}
      {data && paying && (
        <Settlement bill={paying} ledger={data} close={() => setPay(null)} submit={submit} />
      )}
      <Confirm request={confirming} close={() => setConfirming(null)} />
    </main>
  );
}

export function FluxError({ reset }: { reset: () => void }) {
  return (
    <main className="center">
      FLUX could not open.
      <button type="button" onClick={reset}>
        Retry
      </button>
      <Link to="/">Back to CORTEX</Link>
    </main>
  );
}
