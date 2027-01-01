# FLUX — master implementation prompt

You are responsible for designing, implementing and verifying the next version of FLUX, my personal finance module inside the existing CORTEX PWA. Work directly in the repository. Deliver functioning code, automated tests, migration sources and documentation. A proposal, design exercise or standalone calculator alone is insufficient.

I am the sole user, based in Belgium. I want to enter all my recurring costs once, see exactly what is due each month, know what I can still spend, understand how much I can save versus how much I need to save to reach my goals, and explore whether I can invest part of the remainder. I want to understand the calculation behind each headline figure.

Start by inspecting the current implementation. Work through all three phases below in order. At each milestone, summarize what changed, what passed and what remains uncertain, then continue automatically. Make routine implementation decisions yourself. Ask only when a consequential choice cannot be resolved from the repository or my instructions. Stop before any operation requiring production approval and continue all independent local work.

## Read first

Read AGENTS.md, PROJECT_BRIEF.md, README.md, docs/ARCHITECTURE.md, docs/DESIGN_SYSTEM.md, docs/BACKUP_RESTORE.md and docs/DEPLOYMENT.md. Inspect git status and preserve other work. The original audit covered commit 3a4a75f. Use the current branch as your baseline and confirm which findings still apply. Do not reset the project.

If present, inspect .local/flux-review/AUDIT.md, month.html, audit.spec.ts, dates.mjs and the screenshots in that directory. These optional local files may be absent from a fresh checkout. The calculator illustrates a concept. Its sample amounts are fictional. The diagnostic probes capture behaviour, including bugs. Turn the relevant cases into assertions of correct behaviour in the normal test suite.

## Architecture and production safety

- Keep the existing single React, strict TypeScript, Vite, pnpm and TanStack SPA. Use the installed Query, Router, Form, Zod, Tailwind v4, customized accessible primitives, Lucide and IndexedDB infrastructure. Reuse shared account, passkey, offline and PWA machinery. Verify version-sensitive behaviour against official documentation. Keep new dependencies minimal.
- Keep domain code, UI, services, schemas and tests under src/modules/flux. Use thin routes under src/routes/flux and module public exports. Maintain lazy loading and CI architecture checks. Never import FRAME internals. Preserve FRAME, the illustrated CORTEX launcher, account routes, Android back behaviour and existing deep links, including /flux, /flux/insights and /flux/schedules with month selection. Change shared infrastructure only where necessary and test both modules.
- There is exactly one production PocketBase on the Raspberry Pi. Never download, install, initialize or run PocketBase on the laptop, in containers or in CI. No development, staging or test backend. Keep pnpm dev frontend-only, disconnected when unconfigured, and read-only when connected. Never run automated tests against production. Use pure tests, synthetic fixtures, mocked HTTP, isolated browser storage and blocked external traffic. No fake production data.
- This task authorizes local implementation and verification only. Do not push, publish, deploy, SSH into the Pi, change services, run production migrations, write production records or import data. Leave WatchDeck and NickOS untouched. Never expose secrets, financial data, exports, backups or private endpoints in Git, logs, screenshots or the frontend bundle.
- Use the existing owner account and server-side authorization on every private collection, endpoint and export. Keep necessary hooks and additive migrations version-controlled under pocketbase/. Prefix new FLUX collections with flux_. No automatic upgrades or destructive migrations. Document a later authorized rollout with pending-migration inspection, verified restorable off-device backup, counts, relationship checks and rollback. Never discard pending writes.

## Implementation sequence

### Phase 1 — Repair the ledger and protect existing records

Reproduce the following findings using fixtures. Implement the recommended changes and cover each defect with regression tests. Do this before basing financial decisions on the ledger.

### Confirmed problems, in priority order

| Priority | Observed behaviour | Recommended change and acceptance test |
| --- | --- | --- |
| 1 | Paid rent of €950 changed to €1,000 when the plan was edited. Archiving from that payment removed it from the month's paid total. Moving a paid due date from 3 to 7 March left the original date in storage but showed €950 outstanding. | Keep an independent settlement with stable occurrence ID, actual amount and paid date. A schedule change must preserve paid history. Explicit corrections show the old and new values. Archive should default to the next unpaid occurrence. |
| 1 | Moving a monthly €79.99 bill from 15 to 12 March kept the effective date at 15 March and removed the March bill. Moving it to 19 March with the revision effective 16 March produced two bills totaling €159.98. Changing the recurrence to Once reused the January anchor and left no March charge. | Offer “This payment”, “This and future payments” and a distinct action to add an extra bill. Preview affected dates and totals before saving. Moving a bill replaces its original occurrence even across a month boundary. |
| 1 | Marking March paid offline sent a stale full record on reconnect. In the simulated second-device case it erased February’s paid flag and an April price change. | Store payments separately and replay operations with stable IDs. Use a server-side revision check for schedule edits. A conflict should preserve both versions for review. Test two offline clients reconnecting in both orders. |
| 1 | A rejected edit to €109 closed the editor, reverted to €79.99 and gave only a generic warning. The attempted value was unavailable after reload. | Retain rejected drafts separately from pending operations. Show the expense, reason and a retry or correct action. Roll back just the affected operation. Keep other queued changes visible. |
| 2 | For the same monthly charge, editing from Schedules defaulted to 31 March, while Payments defaulted to 15 March. Schedules showed €120 and Payments still showed €79.99. Both can be legitimate at different dates, but there is no explanation. | Show the next bill date and amount, effective date, and any future revision in both views. Default to the next unpaid charge. |
| 2 | On 16 March an unpaid 15 March charge still said Scheduled. It was absent from Upcoming. Previous months' unpaid items are not carried into the next month’s list. | Separate overdue, due today, upcoming, paid and skipped. Carry unresolved debts into the action list without counting them again as new monthly expenses. |
| 2 | With Transport filtered, the list showed €729.99 of charges below a €2,278.73 monthly total. Closing Filters hid the active filter. Deleting the only item in a filtered category showed All categories and No matches while Rent still existed. | Keep the full total explicitly labelled. Add a filtered subtotal and active filter chips, clear invalid filters, and put Reset directly in the empty state. |
| 2 | The UI displays Belgian currency formatting, but entering 1.234,56 yielded “Too small: expected number to be >0”. Food and food became separate chart entries. | Accept unambiguous Belgian formatted amounts, validate inline with an example, use category IDs and allow rename or merge. |
| 2 | Closing the editor erased a partially completed form. New expenses default to Monthly even for small one-time purchases. | Separate quick spending from recurring bills. Preserve unsaved input or confirm discard. Keep a recurrence summary and only show advanced dates when needed. |
| 3 | At 360 × 800 only three complete payments fit before scrolling. The 1440 × 900 layout displayed four full rows. Schedule rows show no dates even when sorted by date. The category list and chart push recurring estimates and upcoming payments well below the fold. | Put the next action near the top. Condense totals, put search and filters together, show next due dates and monthly equivalents, and allow a month picker. Use a summary column on larger screens. |

Source locations are relative to the project root. See src/modules/flux/lib/expenses.ts lines 58–140, lib/mutations.ts lines 9–52, components/Editor.tsx lines 24–57 and 142–190, pages/List.tsx lines 29–81 and 147–186, pages/Insights.tsx lines 18–30 and 61–110, plus src/core/offline/restore.ts and src/core/query/client.ts.


### Data compatibility requirements

- Separate recurring terms, individual expected occurrences and actual settlements. Preserve stable identities when the due date moves, and support legitimate multiple weekly payments. Keep future generation efficient and bounded. Support partial payments, early and late payments, estimated versus final amounts, refunds, reimbursements, skipped payments and explicit corrections. Distinguish paying part of a bill from settling it for less.
- Keep existing flux_expenses records and paidDates readable. An old paid marker confirms a status only. Do not invent a bank settlement date or amount. Label inferred values, flag unmatched dates for reconciliation and keep the original information. Test a dry run on synthetic legacy records including queued operations. Document any information that cannot be reconstructed.
- Use stable operation IDs, idempotent retries and server-enforced conflict detection or atomic operations. Resolve independent edits safely. If changes genuinely conflict, retain both for review. Test stale clients reconnecting in either order. Roll back only the failed action.
- Restore mutations after app restart before replay, even from the launcher. Preserve previous queue formats, account and backend isolation, safe PWA updates and reachability checks. Handle lost responses after accepted writes, sign-out, expired auth, server errors and storage failures. Prevent duplicates and avoid silent loss.

### Phase 2 — Build the monthly budget and cash-flow forecast

Implement workflow items 1–5 below, including multi-bill setup and the Overview and Expenses views. Use manual entry first. Do not require bank credentials, third-party accounts or live market feeds. Include optional CSV import of recurring expenses with column mapping, preview, duplicate detection and confirmation.

Allow entry of every N weeks or months alongside standard frequencies. Show next payment, automatic debit, renewals, effective dates and reserve status. Support pause, resume, archive and deletion with clear confirmation of what will be retained. Derive daily and weekly discretionary allowances from the remaining budget. Show negative balances and upcoming cash shortages prominently.

### Phase 3 — Build savings, investment scenarios and insights

Implement items 6–8, including Planning, Insights, reconciliation and private exports. Include progress, required and affordable monthly contributions, actual savings transfers, clearly defined savings rate, revised end dates and shortfalls. A generic percentage must never be treated as a personal requirement.

Include reversible scenarios for a €200 monthly raise, buying a car with running costs, cancelling three subscriptions, a €2,000 purchase in September, investing €150 monthly and losing income. Show cash runway, lowest projected balance, goal dates and monthly impact. Isolate scenarios from real records. Include a reset action. Compare keeping cash, paying down debt and investing a chosen amount or share. Default to zero investment allocation.

For long-term simulations separate contributions from hypothetical gains or losses. Include editable horizon, returns, fees, inflation, downside assumptions and an explanation of omitted costs or taxes. Verify current financial guidance against authoritative Belgian sources. Do not recommend specific securities, promise returns or infer personal finances from examples.

## The monthly workflow to build

1. **Set up once.** Enter net salary, payday, other reliable income, current available account balance and the minimum cash to keep. Track irregular income such as holiday pay separately. Avoid relying on unconfirmed income for regular commitments. Offer repeated quick entry, duplication and an optional CSV preview with duplicate detection for existing bills.
2. **List commitments.** Include rent or mortgage, utilities, insurance, subscriptions, transport, loan repayments, tax bills, memberships and other costs. Record frequency, due day, next payment, automatic debit, optional end date, essential or optional, and category. Support estimated variable bills and actual settlement differences. Show monthly cost, next debit and next 12 months side by side. Keep weekly, monthly, quarterly and annual schedules, and add every N weeks or months where needed.
3. **Fund irregular bills.** Give each large bill a dedicated reserve. For €720 annual insurance, the usual allocation is €60/month. If €120 is saved and only three paydays remain before it is due, reserve €200 per payday. With no paydays left, show €600 due now. Reduce the reserve when paying. Report the full debit in cash flow and only the unfunded gap against new income. Never subtract both the full bill and its funded contributions as costs of the same period.
4. **Budget flexible spending.** Set monthly allowances for food, transport, leisure and other categories. Actual purchases consume those allowances. Spending €95 of a €300 grocery plan leaves €205, not an additional €300 expense. Track overruns, refunds and reimbursements separately. Avoid counting a card purchase and the subsequent card repayment twice.
5. **See the month and next payday.** Show expected and received income separately, outstanding bills, flexible budget left, paid amounts, overdue items, and the lowest projected available balance before the next confirmed payday. A positive month-end estimate can coexist with a mid-month cash shortfall. Provide a rolling 12-month forecast with the tightest dates and a way to test an extra purchase, a pay delay or a cancelled subscription.
6. **Save toward goals.** Separate scheduled bill reserves, available emergency cash, short-term goals and long-term contributions. Each goal has a target, amount already allocated, priority and deadline. Show required monthly amount, affordable amount, shortfall and revised finish date. Never silently allocate the same cash to two goals. Record actual transfers separately from spending.
7. **Explore investing.** Only show a scenario after accounting for ongoing costs, minimum debt payments, outstanding obligations and near-term cash needs. Ask about expensive debt, reserve adequacy, time horizon and risk tolerance. A slider can compare extra cash savings, debt repayment and long-term investment contributions. No automatic transfers, guaranteed returns or prescribed investment rate. A missing input should lead to “incomplete plan”, not assumed zero costs. Keep a negative budget visible and floor new allocations at zero.
8. **Review and export.** Reconcile each month with actual income, spending, savings transfers and closing balance. Explain any discrepancies. Track planned versus actual by category and changes over time. Offer private CSV and versioned JSON exports including payment history, schedules and goals. Check a restore offline before a live import.

## Required navigation

| View | First question | Main interactions |
| --- | --- | --- |
| Overview | What can I still spend or set aside? | View free cash, next payday, overdue bills, remaining flexible budget and savings gap. Record spending or confirm payment. |
| Expenses | What am I committed to? | Add several costs, adjust one payment, preview future changes, skip, stop or resume, see next renewal and reserves. |
| Planning | Can I meet my goals? | Manage income, allowances and goals. Test lower income or higher costs and compare optional contributions. |
| Insights | Where did the money go? | Separate scheduled, settled and transfer amounts. Explain month changes, annual bills and category outliers. Select a chart category to see its contributing payments. |

## Calculation rules

- **Monthly capacity** is reliable net income less ordinary commitments, flexible spending, planned one-offs and required bill funding. Count any unfunded portion once. Show a shortfall when negative. Annualized commitments are for comparison only.
- **Goal requirement** is the remaining target divided by the remaining contribution dates, rounded up to cents with the final transfer capped. Handle already-funded and overdue goals explicitly. “Can save” is capacity. “Need to save” depends on goals, deadlines and priorities.
- **Available today** starts with a reconciled spendable balance that excludes protected funds. Project remaining transactions in date order. Exclude payments already settled in the starting balance. Preserve a user-set cash floor at every point. If the balance or dates are unknown, do not report an amount as available to transfer today.
- **Long-term scenario** uses only positive residual capacity after priorities. Limit a proposed immediate transfer by available cash today. Check projected cash lows over the next 12 months before treating a contribution as sustainable. A budget estimate alone cannot establish investment suitability.
- Keep Belgian dates, EUR cents and Brussels timezone. Track booked payments separately from due dates and show which month each measure belongs to. Use actual scheduled counts for a dated forecast, including a possible 53rd weekly charge.

See [Wikifin on budgeting](https://www.wikifin.be/nl/budget-betalen-lenen-en-verzekeren/budget-en-budgetbeheer/hoe-maak-je-een-budget), [cash reserves](https://www.wikifin.be/nl/budget-betalen-lenen-en-verzekeren/budget-en-budgetbeheer/wat-een-spaarbuffer) and [investment capacity](https://www.wikifin.be/nl/sparen-en-beleggen/hoe-beleggen-en-risicospreiding/hoeveel-beleggen). These inform the planning safeguards. There is no personal allocation recommendation here.


## Design requirements throughout all phases

Make FLUX a polished mobile-first app for daily Android use. Use dark surfaces, restrained amber and cream, readable tabular amounts, the illustrated CORTEX visual language in moderation and clear touch feedback. Avoid decorative dashboard clutter. Keep charts proportional, interactive and accessible with exact amounts and a non-WebGL alternative. Preserve category drill-downs. Distinguish scheduled, paid, overdue, reserved and projected amounts visually.

Condense the existing tall summary without shrinking touch targets. Show the next action near the top. Preserve current month selection across views. Use wider screens for context alongside the list. Retain accessible labels, keyboard navigation, visible focus, reduced motion, safe areas, clear empty states and back navigation. Handle dirty forms safely. Keep charts and expensive features lazy.

## Acceptance tests and delivery

- Add automated regression tests for the reproduced failures and calculation rules. Test month and year boundaries, short months, leap days, original date anchors after clamping, inclusive end dates, split payments, late settlement, reserve releases, category changes, missing input, overlapping goals, zero income, negative cash flow, time zones, CSV duplicates and forecast consistency. Verify scenario edits cannot mutate real records.
- Include a deterministic fixture with €2,750 net monthly income, €950 housing, €165 utilities, €720 annual insurance, €105 quarterly water, €570 flexible spending and €100 one-offs. Assuming reserves are on track, normalized recurring costs equal €1,210, overall planned costs equal €1,880 and monthly capacity equals €870. A €6,000 goal with €4,200 already saved and six contribution dates left requires €300 per month, leaving €570 before further safeguards. Verify a 50% scenario splits that remainder into €285 and €285 when all other checks permit. Use this example only in tests.
- Use Playwright to test long populated ledgers, a fresh user, settings and sign-in, offline reload, queued actions after a restart from the launcher, conflict handling and rejected saves using isolated browser contexts. Include FRAME and launcher regression coverage.
- Run pnpm architecture, pnpm lint, pnpm typecheck, pnpm test, pnpm build and pnpm e2e. Inspect screenshots at 360 × 800, 390 × 844, 412 × 915, tablet and desktop. Check clipping, touch targets, visual hierarchy, performance, layout shifts, console errors and Android-style back navigation. State what was actually tested on hardware.
- Update the relevant project documentation. Keep a concise explanation of formulas, data compatibility, migration risks and recovery steps. Keep the solution maintainable and avoid unrelated refactors.
- Finish with a clear summary of completed features, outstanding issues, screenshots, test results, assumptions and any separate approval needed for a future rollout. Do not claim live verification. Leave the local changes reviewable and production untouched.

Begin now with the audit and regression tests, then implement the full workflow.
