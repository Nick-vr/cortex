import { useMutation, useMutationState, useQuery } from "@tanstack/react-query";
import { reportNetworkFailure } from "@/core/offline/reachability";
import { flush } from "@/core/offline/restore";
import { apiFetch, pb } from "@/core/pocketbase/client";
import { queryClient } from "@/core/query/client";
import { type Expense, expense, today } from "./expenses";
import { type LegacyChange, legacyPatches } from "./legacy";
import {
  type Entity,
  emptyLedger,
  entity,
  type Ledger,
  mergeEntities,
  type Operation,
  overlay,
  type Patch,
  token,
} from "./records";

const ledgerKey = ["flux", "ledger"] as const;
const legacyKey = ["flux", "expenses"] as const;
const operationsKey = ["flux", "operation"] as const;
const rejectedKey = ["flux", "drafts"] as const;
type Rejected = { operation?: Operation; legacy?: LegacyChange; reason: string; id: string };
const legacyRecords = pb.collection("flux_expenses");
const entries = pb.collection("flux_entries");

function dataHere() {
  return (
    queryClient.getQueryData<Ledger>(ledgerKey) ?? {
      ...emptyLedger,
      legacy: queryClient.getQueryData<Expense[]>(legacyKey) ?? [],
    }
  );
}
async function load(): Promise<Ledger> {
  const [legacy, entities] = await Promise.all([
    legacyRecords.getFullList(),
    entries.getFullList(),
  ]);
  return { legacy: expense.array().parse(legacy), entities: entity.array().parse(entities) };
}
function accept(received: Entity[], source = dataHere()) {
  queryClient.setQueryData(ledgerKey, mergeEntities(source, received));
}
function retain(draft: Rejected) {
  queryClient.setQueryData<Rejected[]>(rejectedKey, (old = []) => [
    ...old.filter(({ id }) => id !== draft.id),
    draft,
  ]);
}
export function clearDraft(id: string) {
  queryClient.setQueryData<Rejected[]>(rejectedKey, (old = []) => old.filter((d) => d.id !== id));
}
function reason(error: Error) {
  return (
    (error as Error & { response?: { message?: string } }).response?.message ||
    error.message ||
    "The server rejected this change."
  );
}
async function send(operation: Operation) {
  const { entries } = await apiFetch<{ entries: Entity[] }>("/api/flux/operations", {
    method: "POST",
    body: { id: operation.id, changes: operation.changes },
  });
  return entity.array().parse(entries);
}
async function durable() {
  try {
    await flush();
  } catch {
    // The operation stays in memory. A successful response or a later save can still protect it.
    reportNetworkFailure();
    throw Object.assign(Error("Could not save this operation on the device."), { status: 0 });
  }
}
async function commit(operation: Operation) {
  await durable();
  return send(operation);
}

async function commitLegacy(change: LegacyChange) {
  const mutation = queryClient
    .getMutationCache()
    .findAll({ mutationKey: legacyKey, exact: true })
    .find((row) => row.state.variables === change);
  const before = (mutation?.state.context as { previous?: Expense[] } | undefined)?.previous;
  const seed = JSON.stringify([mutation?.state.submittedAt, change, before]);
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed)),
  );
  const id = `legacy-${Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  const receipt = await apiFetch<{ entries: Entity[] | null }>(`/api/flux/operations/${id}`);
  const ledger = await load();
  if (receipt.entries) return accept(entity.array().parse(receipt.entries), ledger);
  let changes: Patch[];
  try {
    changes = legacyPatches(ledger, change, before, today());
  } catch (error) {
    throw Object.assign(error as Error, { status: 409 });
  }
  const received = changes.length ? await send({ id, label: "Legacy expense", changes }) : [];
  accept(received, ledger);
}
export function registerMutationDefaults() {
  queryClient.setQueryDefaults(rejectedKey, {
    gcTime: Number.POSITIVE_INFINITY,
    staleTime: Number.POSITIVE_INFINITY,
    meta: { retainLocally: true },
  });
  queryClient.setMutationDefaults(operationsKey, {
    mutationFn: commit,
    onSuccess: (received, operation) => {
      accept(received);
      clearDraft(operation.id);
    },
    onError: (error, operation) => {
      retain({ operation, reason: reason(error), id: operation.id });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ledgerKey });
    },
  });
  queryClient.setMutationDefaults(legacyKey, {
    mutationFn: commitLegacy,
    onError: (error, legacy) => {
      retain({ legacy, reason: reason(error), id: token() });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ledgerKey });
    },
  });
}
registerMutationDefaults();

export function useExpenses() {
  const result = useQuery({ queryKey: ledgerKey, queryFn: load, staleTime: 30000 });
  const drafts = useQuery({
    queryKey: rejectedKey,
    queryFn: () => [],
    enabled: false,
    initialData: [] as Rejected[],
  });
  const pending = useMutationState<Operation>({
    filters: { mutationKey: operationsKey, status: "pending" },
    select: (mutation) => mutation.state.variables as Operation,
  });
  const mutation = useMutation<Entity[], Error, Operation>({ mutationKey: operationsKey });
  const fallback = queryClient.getQueryData<Expense[]>(legacyKey);
  const data =
    result.data || fallback
      ? pending.reduce(overlay, result.data ?? { ...emptyLedger, legacy: fallback ?? [] })
      : undefined;
  return { ...result, data, drafts: drafts.data, pending, submit: mutation.mutate };
}
