import type { Expense } from "./expenses";
import { schedules, slots } from "./ledger";
import { type Ledger, type Patch, patch } from "./records";

export type LegacyChange = { id: string; value: Expense | null; create?: boolean };

export function legacyPatches(
  ledger: Ledger,
  change: LegacyChange,
  previous: Expense[] | undefined,
  now: string,
): Patch[] {
  const { id, value, create } = change;
  const before = previous?.find((row) => row.id === id);
  const remote = schedules(ledger).find((row) => row.id === id);
  if (!previous && !create)
    throw Error("The old queue has no edit baseline. Review this draft before applying it.");
  const result: Patch[] = [];
  if (JSON.stringify(value?.versions) !== JSON.stringify(before?.versions)) {
    if (JSON.stringify(value?.versions) !== JSON.stringify(remote?.versions)) {
      if (JSON.stringify(before?.versions) !== JSON.stringify(remote?.versions))
        throw Error(
          "Another device changed the legacy schedule. The older draft is preserved for review.",
        );
      if (value) result.push(patch(ledger, id, { kind: "schedule", versions: value.versions }));
      else if (remote) {
        const last = remote.versions.at(-1);
        if (last) {
          const cut = now > remote.versions[0].effective ? now : remote.versions[0].effective;
          result.push(
            patch(ledger, id, {
              kind: "schedule",
              hidden: true,
              versions: [
                ...remote.versions.filter((v) => v.effective < cut),
                { ...last, effective: cut, archived: true },
              ],
            }),
          );
        }
      }
    }
  }
  if (value) {
    const prior = new Set(before?.paidDates ?? []);
    const after = new Set(value.paidDates ?? []);
    for (const due of new Set([...prior, ...after])) {
      if (prior.has(due) === after.has(due)) continue;
      const key = `l:${id}:${due}`;
      const current = ledger.entities.find((e) => e.key === key)?.body;
      if (current?.kind === "legacyMarker" && current.paid === after.has(due)) continue;
      const original = slots(before ?? value, due, due)[0];
      result.push(
        patch(ledger, key, {
          kind: "legacyMarker",
          schedule: id,
          due,
          paid: after.has(due),
          original,
          occurrence: original?.id,
        }),
      );
    }
  }
  return result;
}
