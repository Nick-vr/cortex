import { useMutation, useQuery } from "@tanstack/react-query";
import { pb } from "@/core/pocketbase/client";
import { queryClient } from "@/core/query/client";
import { type Expense, expense } from "./expenses";

const key = ["flux", "expenses"] as const;
type Change = { id: string; value: Expense | null; create?: boolean };
const records = pb.collection("flux_expenses");
async function commit({ id, value, create }: Change) {
  if (!value) {
    try {
      await records.delete(id);
    } catch (error) {
      if ((error as { status: number }).status !== 404) throw error;
    }
  } else if (create) {
    try {
      await records.create(value);
    } catch (error) {
      if ((error as { status: number }).status !== 400) throw error;
      const found = expense.parse(await records.getOne(id));
      if (JSON.stringify(found) !== JSON.stringify(expense.parse(value))) throw error;
    }
  } else await records.update(id, { versions: value.versions, paidDates: value.paidDates ?? [] });
}
export function registerMutationDefaults() {
  queryClient.setMutationDefaults(key, {
    mutationFn: commit,
    onMutate: async ({ id, value }: Change) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Expense[]>(key) ?? [];
      const rest = previous.filter((e) => e.id !== id);
      queryClient.setQueryData(key, value ? [value, ...rest] : rest);
      return { previous };
    },
    onError: (_err, _change, context) => {
      if (context) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: key }) === 1)
        void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}
registerMutationDefaults();
export function useExpenses() {
  const result = useQuery({
    queryKey: key,
    queryFn: async () => expense.array().parse(await records.getFullList()),
    staleTime: 30000,
  });
  const mutation = useMutation<void, Error, Change>({ mutationKey: key });
  return { ...result, change: mutation.mutate };
}
