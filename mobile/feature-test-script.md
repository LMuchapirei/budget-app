# Feature Test Script

This document is the living test script for feature work in the mobile budget app. Add each feature as it lands, record how to test it, and keep notes about how the behavior evolves after real trial use.

## How To Use This File

1. Before testing, note the feature version or branch in the trial log.
2. Follow the setup and test cases for the feature.
3. Record what worked, what felt confusing, and what should change next.
4. When a feature changes, append a new trial entry instead of overwriting the old one.

## Feature Status

| Feature | Status | First Test Scope | Notes |
| --- | --- | --- | --- |
| Account transfers | In progress | Add menu, transfer form, recent entries, account balances | Wave 1 #2 |
| Monthly category budgets | In progress | Dashboard, Reports, reporting currency | Wave 2 #1 |
| Savings goals | In progress | Dashboard, linked account balance, goal status | Wave 2 #2 |
| Date picker UX | In progress | Transaction form, recurring schedules, goal deadlines | Shared calendar picker |
| Bills & subscriptions tracker | In progress | Bills tab, confirmations, skips, local reminders | Wave 2 #3 |
| Recurring engine controls | In progress | Confirm inbox, skip, postpone, pause/resume, auto-post | Wave 2 #4 |
| Bill payment evidence | In progress | Receipt photo, pasted alert, reference proof | Bills proof layer |
| Shared budgets | In progress | WhatsApp, QR, two-way sync, remove, leave | No server, needs two phones |
| Graphs | In progress | Spending pace, earned and spent, 12-month projection | Tap a graph to read values |
| Backup and restore | In progress | Export, restore, undo, new phone | Needs two phones for the full check |
| Email sharing | In progress | Android share and text selection menus | iPhone uses paste |
| Payment import | In progress | Android SMS, pasted SMS or email | Needs a real SMS inbox |

## Account Transfers

### What This Feature Does

Users can move money between two accounts without treating the movement as income or spending. A transfer is stored as two linked entries: an expense from the source account and income into the destination account. Reports, budgets, and headline income/expense stats exclude these linked entries, while account balances still move correctly.

### Setup

1. Open the app.
2. Go to `Home`.
3. Create at least two active accounts.
4. Optional multi-currency setup: make the accounts use different currencies, for example `USD` and `ZAR`.

### Test Case 1: Create A Same-Currency Transfer

1. Tap the floating `+` button.
2. Choose `Move between accounts`.
3. Pick a `From` account and a different `To` account.
4. Enter an amount.
5. Pick a date.
6. Save the transfer.

Expected result:

- The source account balance decreases by the sent amount.
- The destination account balance increases by the received amount.
- `Income`, `Expenses`, budgets, and reports do not count the transfer as real income/spending.
- `Latest` on `Home` shows the transfer, also under `See all`, then `Transfers`.

### Test Case 2: Multi-Currency Transfer

1. Create two accounts with different currencies.
2. Start a transfer between them.
3. Enter the sent amount.
4. If FX rates are available, review the automatic received amount hint.
5. If FX rates are unavailable, enter the received amount manually.
6. Save the transfer.

Expected result:

- The source side uses the source account currency.
- The destination side uses the destination account currency.
- The form requires a manual received amount when no exchange rate is available.
- All Accounts still displays converted estimates in the reporting currency.

### Test Case 3: Edit A Transfer

1. On `Home`, go to `Latest`.
2. Tap or swipe a transfer row and choose edit.
3. Change the amount, direction, date, or note.
4. Save the transfer.

Expected result:

- Both linked entries update together.
- The transfer does not open in the normal income/expense editor.
- Account balances reflect the revised movement.

### Test Case 4: Delete A Transfer

1. Open a transfer row.
2. Delete it from the transfer form or swipe-delete one transfer row.

Expected result:

- Both linked entries are removed.
- Neither account keeps a stale half-transfer.
- Reports and budgets remain unchanged except for account balances.

### Trial Log

| Date | Tester | Build/Branch | Scenario | Result | Follow-Up |
| --- | --- | --- | --- | --- | --- |
| 2026-05-02 | Codex | Working tree | Transfer form wiring and row behavior smoke test | `tsc --noEmit` passed | Manual app/device pass still needed |

### Evolution Notes

- Transfers are stored as linked debit/credit transactions with a shared `transferPairId`.
- The floating add button opens quick add, which also links to transfers and importing.
- All Accounts collapses a transfer pair into one recent-entry row to avoid duplicate visual noise.
- Cross-currency transfers auto-convert when rates are available and require a manual received amount when rates are missing.

## Monthly Category Budgets

### What This Feature Does

Users can set a monthly spending cap per expense category, optionally scoped to a specific account. The Dashboard shows progress toward each budget, warns at 80%, marks budgets over at 100%, and Reports surfaces over-budget callouts. Budget values and progress are displayed in the selected reporting currency.

Carry-over budgets roll unused prior-month budget room into the current month. Prior overspend reduces the current month's available cap.

### Setup

1. Open the app.
2. Go to `Settings`.
3. Set the `Reporting Currency`, for example `USD` or `ZAR`.
4. Go to `Home`.
5. Make sure at least one account exists.
6. Optional multi-currency setup: create another account with a different currency.

### Test Case 1: Create A Basic Budget

1. On `Home`, scroll to the `Budgets` section.
2. Tap `Set your first budget` or `Add a budget`.
3. Pick an expense category, for example `Food`.
4. Set `Monthly cap` to `100`.
5. Keep the scope as `All accounts`.
6. Save the budget.

Expected result:

- A budget card appears on the Dashboard.
- It shows `Food`.
- It shows `0` spent out of the cap.
- The progress bar starts empty.

### Test Case 2: Progress, Warning, And Over-Budget States

1. Add an expense transaction:
   - Type: `Expense`
   - Category: same as the budget, for example `Food`
   - Amount: `50`
2. Return to the `Budgets` section.
3. Add another matching expense for `30`.
4. Add another matching expense for `25`.

Expected result:

- After `50`, the budget shows about `50%`.
- After `80`, the budget reaches the warning range.
- After `105`, the budget shows `Over`.
- The card shows how much the user is over by.

### Test Case 3: Account-Scoped Budget

1. Create or edit a budget.
2. Set the budget scope to a specific account.
3. Add a matching category expense in that account.
4. Add another matching category expense in a different account.

Expected result:

- Only the expense in the scoped account counts toward the scoped budget.
- The expense in the other account does not affect that budget.

### Test Case 4: Reporting Currency Conversion

1. Create two accounts with different currencies, for example `USD` and `ZAR`.
2. Set the reporting currency in `Settings`.
3. Create an `All accounts` budget.
4. Add matching expense transactions in both accounts.

Expected result:

- The budget totals are converted into the selected reporting currency.
- Amounts are not raw-summed across currencies.
- If exchange rates are unavailable, the UI should indicate that the estimate is partial or missing rates.

### Test Case 5: Reports Over-Budget Callout

1. Push any budget over 100%.
2. Go to `Reports`.

Expected result:

- An `Over Budget` section appears.
- It lists the over-budget category.
- It shows the relevant account scope or `All accounts`.
- It shows the amount over in the reporting currency.

### Test Case 6: Carry-Over

1. Create a budget with `Carry-over` enabled.
2. Add previous-month transactions in the same category.
3. Test two cases:
   - Previous month spent less than the cap.
   - Previous month spent more than the cap.

Expected result:

- If the previous month was under budget, the current cap increases by the unused amount.
- If the previous month was over budget, the current cap is reduced.
- The budget card shows a carry-over line.

### Trial Log

| Date | Tester | Build/Branch | Scenario | Result | Follow-Up |
| --- | --- | --- | --- | --- | --- |
| 2026-05-02 | Codex | Working tree | Initial implementation smoke test with TypeScript | `tsc --noEmit` passed | Manual app/device pass still needed |

### Evolution Notes

- Budgets currently support monthly periods only.
- Budget caps are stored in the reporting currency.
- Spending is converted into the reporting currency before comparison.
- Carry-over is calculated from the budget creation month through the previous month.
- Future improvement: add a month selector so testers can inspect historical budget periods directly.

## Savings Goals

### What This Feature Does

Users can create named savings goals linked to an account. The saved amount is derived from the linked account's running balance: opening balance plus income minus expenses. The Dashboard shows goal progress, deadline pacing, suggested monthly contribution, pause/resume controls, and a manual mark-complete action when the target is reached.

This v1 uses linked-account tracking only. Manual contribution entries are deferred.

### Setup

1. Open the app.
2. Go to `Home`.
3. Create or choose an active account for savings, ideally account type `Savings` or `Mobile money`.
4. Add an opening balance if you want to test a goal that already has money saved.

### Test Case 1: Create A Goal

1. On `Home`, scroll to the `Goals` section.
2. Tap `Create a savings goal` or `Add a goal`.
3. Enter a name, for example `Emergency fund`.
4. Pick a linked account.
5. Set a target amount in that account's currency.
6. Optional: enable a deadline, tap the target date row, and pick a future date.
7. Save the goal.

Expected result:

- A goal card appears on the Dashboard.
- It shows the linked account name.
- It shows saved amount, target amount, remaining amount, and progress percent.
- If a deadline was set, it shows days remaining and suggested monthly contribution.

### Test Case 2: Contributions Through Transactions

1. Add an `Income` transaction to the linked savings account.
2. Return to the `Goals` section.
3. Add an `Expense` transaction from the same account.

Expected result:

- Income increases the saved amount and progress bar.
- Expense decreases the saved amount and progress bar.
- No separate contribution entry is needed.

### Test Case 3: One Goal Per Account

1. Create a goal linked to an account.
2. Try creating another goal linked to the same account.

Expected result:

- The form blocks saving.
- A warning says another goal already uses that account.

### Test Case 4: Pause And Resume

1. Tap an active goal card.
2. Choose `Pause goal`.
3. Reopen the goal and choose `Resume goal`.

Expected result:

- A paused goal remains visible but shows a paused status.
- Suggested monthly contribution is `0` while paused.
- Resuming restores pacing calculations.

### Test Case 5: Mark Complete

1. Add enough income to the linked account so saved amount reaches or exceeds the target.
2. Return to the goal card.
3. Tap `Mark complete`.

Expected result:

- The goal first shows a ready/complete CTA instead of auto-completing.
- After tapping `Mark complete`, the goal moves into the completed goals footer.
- Tapping the completed footer opens the completed goals list.

### Test Case 6: Account Archive Or Delete

1. Create a goal linked to an account.
2. Archive that account.
3. Check the goal card.
4. Delete the linked account with reassignment.

Expected result:

- Archived linked accounts still compute progress, but the goal warns that the linked account is archived.
- Deleted linked accounts clear the goal link so the goal does not point at a stale account.
- Editing an orphaned goal requires picking an active account.

### Trial Log

| Date | Tester | Build/Branch | Scenario | Result | Follow-Up |
| --- | --- | --- | --- | --- | --- |
| 2026-05-02 | Codex | Working tree | Initial savings goals implementation smoke test | `tsc --noEmit` passed | Manual app/device pass still needed |

### Evolution Notes

- V1 requires a linked account; no manual contribution mode yet.
- Saved amount is the linked account running balance.
- One goal per linked account is enforced in the UI.
- Goals display in the linked account currency.
- Reached targets require a user-confirmed `Mark complete` action.
- Future improvement: manual contributions so multiple goals can share one account.

## Date Picker UX

### What This Feature Does

Date fields that used to require manual `YYYY-MM-DD` typing now open the shared calendar picker. This covers normal transaction dates, recurring first due dates, optional recurring end dates, and savings goal deadlines.

### Setup

1. Open the app.
2. Go to `Home`.
3. Make sure at least one active account exists.
4. For goal deadline testing, make sure at least one goal-capable account exists.

### Test Case 1: Transaction Entry Date

1. Tap `New entry`.
2. Tap the `Date` row.
3. Pick a different date from the calendar.
4. Save the transaction.

Expected result:

- The form shows the selected date in a readable format.
- The saved transaction uses the selected ISO date internally.
- No manual date typing is required.

### Test Case 2: Recurring Schedule Dates

1. Tap `New entry`.
2. Turn on `Recurring schedule`.
3. Tap `First due date` and choose a date.
4. Tap `Ends on` and choose a date after the first due date.
5. Reopen `Ends on` and choose `No end date`.

Expected result:

- First due date and end date are selected through the calendar.
- End date cannot be earlier than the first due date.
- `No end date` clears the optional end date.

### Test Case 3: Savings Goal Deadline

1. Create or edit a savings goal.
2. Turn on `Deadline`.
3. Tap the target date row and choose a future date.
4. Save the goal.

Expected result:

- New goals require a future deadline when deadline is enabled.
- The goal card shows deadline pacing and suggested monthly contribution.
- Editing an existing goal still allows reviewing older deadlines for behind-schedule goals.

### Trial Log

| Date | Tester | Build/Branch | Scenario | Result | Follow-Up |
| --- | --- | --- | --- | --- | --- |
| 2026-05-02 | Codex | Working tree | Replaced date text fields with shared calendar picker | `tsc --noEmit` passed | Manual app/device pass still needed |

### Evolution Notes

- The shared picker reuses the manually built calendar from the date range filter.
- Calendar navigation now supports future years for recurring dates and goal deadlines.
- No native date picker dependency has been added yet.

## Bills & Subscriptions Tracker

### What This Feature Does

Recurring income and expense transactions are surfaced as scheduled commitments in a dedicated `Bills` tab. Each due date can be confirmed into a real transaction, skipped, or postponed. Local reminders use the recurring schedule's `reminderDaysBefore` value.

### Setup

1. Open the app.
2. Go to `Home`.
3. Create an expense transaction for a bill, for example `Netflix` or `Rent`.
4. Turn on `Recurring schedule`.
5. Pick a first due date, frequency, and reminder days.
6. Save the transaction.

### Test Case 1: Schedule Appears In Bills Tab

1. Go to `Bills`.
2. Open `Due` and `Upcoming`.

Expected result:

- The recurring schedule appears as a commitment.
- The card shows due date, category, account, frequency, amount in reporting currency, and status.
- Income schedules appear too, with income-colored amounts.

### Test Case 2: Confirm With Default Values

1. Tap `Confirm` on a pending occurrence.
2. Leave the amount, date, account, and category unchanged.
3. Tap `Post transaction`.

Expected result:

- A real transaction appears in the Dashboard.
- The occurrence moves into the `Confirmed` filter.
- Stats, budgets, and reports reflect the newly posted transaction.

### Test Case 3: Confirm With Edited Amount Or Date

1. Tap `Confirm` on a pending occurrence.
2. Change the amount or post date in the confirm sheet.
3. Tap `Post transaction`.

Expected result:

- The created transaction uses the edited amount/date.
- The source recurring schedule remains unchanged.

### Test Case 4: Skip And Undo

1. Tap `Skip` on a pending occurrence.
2. Confirm the alert.
3. Switch to the `Skipped` filter.
4. Tap `Undo`.

Expected result:

- The occurrence moves to `Skipped`.
- It does not create a transaction.
- Undo returns it to the derived pending/upcoming status.

### Test Case 5: Postpone

1. Tap `Postpone` on a pending occurrence.
2. Pick a future date.

Expected result:

- The occurrence shows the new effective date.
- The occurrence appears in the `Postponed` filter.
- Projections use the postponed date.

### Test Case 6: Local Reminder Permission And Sync

1. Go to `Bills`.
2. Tap `Enable` on the reminders card.
3. Approve notification permission on the device.
4. Tap `Sync` after adding or editing another recurring schedule.

Expected result:

- Permission status changes to enabled.
- Upcoming open schedule reminders are scheduled using `reminderDaysBefore`.
- Confirmed or skipped occurrences are skipped and their scheduled reminders are cancelled.

### Trial Log

| Date | Tester | Build/Branch | Scenario | Result | Follow-Up |
| --- | --- | --- | --- | --- | --- |
| 2026-05-02 | Codex | Working tree | Bills tracker implementation smoke test | `tsc --noEmit` passed | Manual device notification pass still needed |
| 2026-05-02 | Codex | Working tree | Unified recurring controls smoke test | `tsc --noEmit` passed | Manual app/device pass still needed |

### Evolution Notes

- V1 now derives scheduled commitments from recurring income and expense transactions.
- Occurrence statuses are stored separately from transactions in `scheduled-occurrences:v2`.
- Confirm posts a real transaction; skip/postpone stay in the schedule layer.
- Local notification reminders are wired through `expo-notifications`.

## Bill Payment Evidence

### What This Feature Does

Bill occurrences can carry proof that explains why an item was marked paid. Proof can be attached while confirming a bill or later from the bill card. Current proof types are receipt/payment photo, pasted SMS alert, pasted email alert, and manual reference/note. Photos are copied into app document storage so they are not left in the picker cache.

### Setup

1. Create a recurring expense.
2. Let it appear in the `Bills` tab.
3. Open `Due` and tap `Confirm`.

### Test Case 1: Confirm With Pasted SMS Alert

1. In the confirm sheet, paste a bank SMS alert into `Payment proof`.
2. Add a reference if the pasted text does not include one.
3. Tap `Attach`.
4. Tap `Post with proof`.

Expected result:

- The occurrence is confirmed.
- A transaction is created.
- The bill card shows a proof pill with a count and confidence label.
- Opening `Proof` shows the pasted text evidence.

### Test Case 2: Confirm With Photo Proof

1. In the confirm sheet, tap `Photo`.
2. Grant camera permission if prompted.
3. Take a receipt/payment confirmation photo.
4. Tap `Post with proof`.

Expected result:

- The photo appears in the proof list before posting.
- After posting, the confirmed bill still shows the proof count.
- Opening `Proof` shows a thumbnail.

### Test Case 3: Add Proof After Confirmation

1. Confirm a bill without proof.
2. Open the `Confirmed` tab.
3. Tap `Proof`.
4. Add a pasted email alert or reference.

Expected result:

- The proof is saved against the occurrence.
- The card updates from `No proof` to a proof count.

### Test Case 4: Remove Proof

1. Open the `Proof` sheet for a bill with proof.
2. Tap the trash action on one proof row.

Expected result:

- The proof row disappears.
- If it was a photo, the stored attachment file is removed from app storage.

### Test Case 5: Preview Proof

1. Open the `Proof` sheet for a bill with photo or text proof.
2. Tap the proof row.
3. Review the preview sheet.
4. For text proof, confirm the original pasted alert and detected details are visible.
5. For photo proof, confirm the image is shown in a large contained preview.

Expected result:

- The preview opens without leaving the bill flow.
- The preview shows proof type, confidence, amount/date/reference where available, and the original pasted text or image.
- Removing proof from the preview closes the preview and updates the attached list.

### Test Case 6: SMS/Email Insight Tags

1. Paste a realistic bank or wallet alert, for example:
   - `Payment successful. R99.00 paid to Netflix. Avl bal R1,420.55. Ref ABC123 on 2026-05-02.`
   - `Your Acc ending 0001 has been debited with ZWG71.16 PRINCIPAL PAYMENT on 02.05.26:20.05HRS ref:. Bal ZWG23.79.`
2. Review the insights shown before attaching.
3. Attach the proof and open the preview.

Expected result:

- The app tags `Paid amount` separately from `Balance`.
- ZWG/ZWL amounts are not treated as USD.
- Account numbers, date fragments, and time fragments are not treated as money.
- The app tags merchant, reference, status, date, currency, and match quality where it can.
- High-confidence chips are visually stronger.
- A declined/reversed alert should show `Review needed` rather than looking like a normal payment.

### Trial Log

| Date | Tester | Build/Branch | Scenario | Result | Follow-Up |
| --- | --- | --- | --- | --- | --- |
| 2026-05-02 | Codex | Working tree | Bill evidence implementation smoke test | `tsc --noEmit` passed | Manual camera/photo picker pass still needed |
| 2026-05-02 | Codex | Working tree | Proof preview and capture metadata refinement | `tsc --noEmit` passed | Manual preview tap-through on device still recommended |
| 2026-05-02 | Codex | Working tree | Local SMS/email insight tagging | `tsc --noEmit` passed | Add more real bank/wallet samples for parser tuning |
| 2026-05-02 | Codex | Working tree | ZWG debit alert parser fix from screenshot sample | `tsc --noEmit` passed | Re-test on device with the same pasted SMS |

### Evolution Notes

- Evidence is stored separately from transactions under `budget:payment-evidence:v1`.
- Evidence links to the scheduled occurrence id, with optional `confirmedTransactionId` when attached during confirmation.
- Pasted SMS/email text is parsed locally for amount, reference, date, currency, and a confidence label.
- Proof rows open a clean preview sheet with image/text detail and parsed fields.
- SMS/email analysis now emits insight tags for paid amount, balance, fees, merchant, reference, account hint, payment status, channel, date, currency, and match quality.
- Bank/wallet matching is intentionally not live yet; the `bank_match` evidence type is reserved for later integrations.

## Recurring Engine Controls

### What This Feature Does

Recurring schedules no longer silently materialize every past-due occurrence. The app derives pending occurrences, lets the user confirm/skip/postpone them, supports pause/resume on the source schedule, and still supports auto-post for schedules where the user explicitly wants it.

### Setup

1. Open the app.
2. Create a recurring expense with `Auto-post without confirming` turned off.
3. Create a recurring income with `Auto-post without confirming` turned on.
4. Optional: enable `Schedule reminders` in Settings.

### Test Cases

1. Confirm a pending expense and verify a Dashboard transaction is created.
2. Skip an occurrence and verify Projections no longer count it.
3. Postpone an occurrence and verify Projections use the new date.
4. Edit a recurring schedule and change its frequency; pending records should refresh while confirmed/skipped decisions remain.
5. Pause a schedule from the edit sheet; future pending occurrences disappear.
6. Resume the schedule; it restarts from today without backfilling the pause gap.
7. Restart the app twice and verify no duplicate generated transactions or duplicate records appear.

### Trial Log

| Date | Tester | Build/Branch | Scenario | Result | Follow-Up |
| --- | --- | --- | --- | --- | --- |
| 2026-05-02 | Codex | Working tree | Recurring engine controls implementation smoke test | `tsc --noEmit` passed | Manual app/device pass still needed |

### Evolution Notes

- Expense schedules default to confirm-before-post.
- Income schedules default to auto-post.
- Users can override the auto-post mode per schedule.
- Source schedule pause/resume lives in the transaction edit sheet.

## Shared Budgets

### What This Feature Does

Two or more people track one monthly budget. Each phone shows a QR code that the others scan. There is no server, so people sync by scanning when together, or by sending a file on WhatsApp or another app. Peers' spending counts toward the shared budget only, never toward account balances or reports of your own spending.

Setup: two phones, A and B, on a build that includes the camera module. Try one iPhone and one Android phone.

### Test Case 1: Share And Join

1. On A, create a `Food` budget and a few `Food` expenses. Open it and tap `Share this budget`.
2. Enter a name and tap `Show QR code`.
3. On B, tap `Join a shared budget` in the Budgets section, then `Scan a QR code`, and scan A's screen.
4. Check the preview, enter a name, and tap `Join budget`.
5. On A, tap `Now scan their code` and scan B's screen.

Expected: both cards show `Shared · 2` and the same total. Account balances are unchanged.

### Test Case 2: Changes And Deletions

1. On B, edit one `Food` expense and delete another.
2. Sync both ways.

Expected: A shows B's corrected total. Scanning the same code again reports nothing new.

### Test Case 3: Many Codes

1. On A, turn on `Share descriptions` and have 100 or more `Food` expenses this month.
2. Show the code and scan it from B.

Expected: the code changes by itself, B shows progress, and the scan finishes. Record how long it takes.

### Test Case 4: Owner Controls

1. On A, change the cap, then sync. B shows the new cap and cannot edit it.
2. On A, open B's row and remove B. Have B scan A's code.

Expected: B is told they were removed and keeps a personal budget. Rejoining fails until A taps `Allow back` and shows a fresh code.

### Test Case 5: Camera And App Lock

1. With app lock on and the camera never allowed, tap `Join a shared budget`, then `Scan a QR code`.
2. Allow the camera. Repeat on a fresh install, but deny it.

Expected: allowing does not lock the app. Denying explains why the camera is needed and offers a way to allow it.

### Test Case 6: WhatsApp

1. On A, open the budget, tap `Share this budget`, then `Send on WhatsApp or another app`, and send the file to B.
2. On B, tap the file in the chat. Note whether Homwe is offered straight away.
3. If it is not, save the file, then use `Join a shared budget` > `Choose a file`.
4. Join, then send B's update back and open it on A.
5. Repeat step 2 with the app fully closed, with it open in the background, and with app lock on.
6. On Android, open an update, close the app from recent apps, and open it again.

Expected: both phones show the same total. With app lock on, the update appears after unlocking. In step 6 the old update does not pop up again.

## Graphs

1. On `Reports`, compare `Spending pace` with the same days last month. Tap the graph: the text above it changes to that day.
2. On `Reports`, tap each month in `Earned and spent`. A month without entries is shown empty, not skipped.
3. On `Reports`, under `Looking ahead`, check that the graph starts at your real total balance.
4. Check that entries dated the 1st and the last day of a month land in the right month.

## Entry details

1. Quick add `Electricity`, then tap `Add details`. Fill in units, token and meter number, add a note and take a receipt photo. Save.
2. Open the entry. Everything is there, with the price per unit. Press and hold the token to copy it. Tap the photo to enlarge it.
3. Quick add `Electricity` again. The meter number is already filled in. The token is not.
4. Add fuel twice with litres and odometer. The second shows the distance and km per litre.
5. Give a recurring `Medical cover` a member number. Tap it in `Bills`: the number is shown.
6. Add `Doctor` in `Health`. The member number is there already. Fill in what the cover paid: the entry shows the total and your share.
7. On any entry, tap `Add a field`, name it and fill it in. The next entry with the same name offers it, showing last time's answer.
8. Start adding a photo, then press the back button.
   Also: paste an electricity token SMS into the form, into payment proof, and through `Import payments`. Units, token and meter number are filled in, and the amount is the total paid. Nothing is saved.
9. Export a full backup and restore it. Details, notes and photos are back.
10. Share a budget with descriptions on. The other phone never sees details, notes or photos.

## Look

Steps elsewhere in this script use the Modern look unless they say otherwise.

1. In `Settings`, under `Look`, choose `Classic`. The app name, month and tagline return to the top, with five tabs.
2. Close and reopen the app. It is still Classic, with the same entries and totals.
3. Switch back to `Modern`. Try both looks with the bottom bar on and off, and in dark mode.

## Bills

1. Tap the circle beside a bill. It moves to `Paid and received`, an entry dated today is added, and `Undo` takes both back.
2. Tap the bill itself for a different amount or date, postponing, skipping and proof of payment.
3. Open `Paid and received`, tap a bill and choose `Not paid after all`. Its entry is removed.
4. Income set to auto-post has no circle and says `Adds itself`.

## Home

1. `Left to spend` shows money received this month, plus income still expected, less spending, unpaid bills and money moved to savings. Tap it to see each part.
2. Mark a bill as paid in `Bills`. The figure stays the same, because the bill was already taken off.
3. Late bills from last month are still taken off until paid or skipped.
4. Tap an account to see only its balance and entries. Hold it, or tap `Edit`, to change it.
5. Under `Latest`, tap `See all` for the month picker, type filters and older entries.
6. Swipe an entry right to edit and left to delete.

## Quick add

1. Tap `+`. The sheet shows its own number pad. The phone's keyboard does not open.
2. As a new user, tap `Electricity` without an amount. Nothing is saved and it asks for the amount.
3. Enter `12.50` and tap `Electricity`. It saves, and a message offers `Edit` and `Undo`.
4. Tap `Undo`. The entry and its effect on the balance are gone.
5. Swipe the row of amounts. The one in the middle fills in and the row settles on it. Tapping one does the same. The next digit starts a new amount.
6. Hold the delete key. The amount clears.
7. With accounts in two currencies, tap the account name and choose the other. The symbol and quick amounts change.
8. With earlier entries and no amount, tap one under `Same as last time`. It is saved again, dated today.

## Entry Sheet Keyboard

1. Tap `+`, then `Something else`. Type an amount, then a description, switching between the two fields several times.
2. Repeat for income, and while editing an existing entry.

Expected: the sheet moves up once when the keyboard opens and stays still while typing. `Save` stays visible above the keyboard. On Android, the back button closes the keyboard.

## Payment Import

### Test Case 1: Android SMS

1. Tap `+`, then `Import payments`, then `Find payments in my SMS`. Allow SMS access.
2. Compare the list with your real messages. Note anything missed, misread, or that is not a payment.
3. Untick one, edit the category of another, and add the rest.
4. Import again.

Expected: only ticked payments are added, and the second time they are marked `Already added from this message` and unticked. With app lock on, the permission prompt does not lock the app.

If Android refuses SMS access for an app installed outside the Play Store, open phone settings, the app's info page, the three-dot menu, then `Allow restricted settings`.

### Test Case 2: Deny Access

Deny SMS access. Expected: the app explains, and pasting still works.

### Test Case 3: Paste, On iPhone And Android

1. Copy a payment SMS, open `Import payments`, and paste it.
2. Repeat with a payment email, and with two messages separated by an empty line.

Expected: iPhone shows only the paste option. Amount, name and direction are right.

## Backup And Restore

1. Add a few entries, a budget, and a bill with a receipt photo. In `Settings`, under `Data`, tap `Export full backup (JSON)` and save the file outside the phone, for example to Drive.
2. On a second phone, open the app and go to the last welcome screen. Tap `Restore a backup` and choose the file.
3. Compare entries, balances, budgets and the photo.
4. Add an entry on that phone, restore the same file from `Settings`, then use `Undo last restore`.
5. Try a file that is not a backup.
6. Tap `Clear All Data & Reset` and cancel.

Expected: the preview shows the right counts, both phones match, undo brings back the entry, and a wrong file changes nothing. Clearing asks first. Bill reminders are scheduled again on the new phone.

Do not keep using a shared budget on both phones after a restore: they count as the same person.

## Email Sharing (Android)

1. In Gmail, open a receipt. Press and hold the text, choose `Select all`, then `Share` and pick Homwe.
2. Repeat, but look for Homwe directly in the text selection menu. It may be behind the three dots.
3. Try an income email, an unpaid bill and an advert.
4. Repeat with the app closed, open in the background, and with app lock on.
5. Reopen the app from recent apps afterwards.

Expected: receipts and income open ready to check, with the right total. Bills not yet paid and adverts are refused. Nothing is added until confirmed, and an old email does not come back in step 5.

## Upcoming Feature Test Sections

Use this template when the next feature lands.

### Feature Name

#### What This Feature Does

Short description.

#### Setup

1. Step one.
2. Step two.

#### Test Cases

1. Test the happy path.
2. Test empty states.
3. Test edge cases.
4. Test reporting currency behavior if money is involved.

#### Trial Log

| Date | Tester | Build/Branch | Scenario | Result | Follow-Up |
| --- | --- | --- | --- | --- | --- |

#### Evolution Notes

- Add notes here as the feature changes.
