import { onlineManager, useIsMutating } from "@tanstack/react-query";
import {
  Link,
  Outlet,
  useBlocker,
  useNavigate,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";
import { ArrowLeft, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { createContext, useContext, useState, useSyncExternalStore } from "react";
import { Editor } from "../components/Editor";
import { type Expense, monthName, shift, today } from "../lib/expenses";
import { useExpenses } from "../lib/mutations";
import "../flux.css";

interface Context {
  data: Expense[];
  change: ReturnType<typeof useExpenses>["change"];
  month: string;
  edit: (item?: Expense, date?: string) => void;
  select: (month: string) => void;
}
const context = createContext<Context | null>(null);
export function useLedger() {
  const value = useContext(context);
  if (!value) throw Error("Missing FLUX layout");
  return value;
}
const subscribe = (fn: () => void) => onlineManager.subscribe(fn);
export function Layout() {
  const { month = today().slice(0, 7) } = useSearch({ from: "/flux" });
  const navigate = useNavigate();
  const select = (next: string) => void navigate({ to: ".", search: { month: next } });
  const [editing, set] = useState<{ item?: Expense; date: string } | null>(null);
  const { data, isError, refetch, change } = useExpenses();
  const queued = useIsMutating({ mutationKey: ["flux"] });
  const online = useSyncExternalStore(subscribe, () => onlineManager.isOnline());
  const path = useRouterState({ select: (s) => s.location.pathname });
  useBlocker({
    shouldBlockFn: ({ action }) => {
      if (editing && action === "BACK") {
        set(null);
        return true;
      }
      return false;
    },
    enableBeforeUnload: false,
  });
  function edit(item?: Expense, date = today().startsWith(month) ? today() : `${month}-01`) {
    set({ item, date });
  }
  return (
    <main className="flux ledger">
      <header className="line">
        <Link to="/" aria-label="Back to CORTEX">
          <ArrowLeft size={20} />
          FLUX
        </Link>
        <button type="button" aria-label="Add expense" className="add" onClick={() => edit()}>
          <Plus />
        </button>
      </header>
      <div className="line month">
        <button type="button" aria-label="Previous month" onClick={() => select(shift(month, -1))}>
          <ChevronLeft />
        </button>
        <button type="button" title="Current month" onClick={() => select(today().slice(0, 7))}>
          {monthName(month)}
        </button>
        <button type="button" aria-label="Next month" onClick={() => select(shift(month, 1))}>
          <ChevronRight />
        </button>
      </div>
      <nav>
        {(
          [
            ["/flux", "Payments"],
            ["/flux/insights", "Insights"],
            ["/flux/schedules", "Schedules"],
          ] as const
        ).map(([to, label]) => (
          <Link
            key={to}
            to={to}
            search={{ month }}
            aria-current={path === to ? "page" : undefined}
            activeOptions={{ exact: true }}
          >
            {label}
          </Link>
        ))}
      </nav>
      {(!online || queued > 0) && (
        <p role="status">
          {online ? "Syncing" : "Offline"}
          {queued > 0 ? ` · ${queued} pending` : ""}
        </p>
      )}
      {isError && (
        <button type="button" onClick={() => refetch()}>
          Couldn’t load expenses. Retry
        </button>
      )}
      {data ? (
        <context.Provider value={{ data, month, edit, select, change }}>
          <Outlet />
        </context.Provider>
      ) : (
        !isError && <p>{online ? "Loading…" : "No saved expenses on this device."}</p>
      )}
      {editing && <Editor {...editing} close={() => set(null)} />}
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
