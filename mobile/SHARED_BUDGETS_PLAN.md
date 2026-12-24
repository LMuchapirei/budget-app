# Shared budgets via QR or message

Status: built on `feat-offline-sync`. Not yet tested on physical phones.

## Goal

Someone shares one of their monthly budgets by showing a QR code. Peers scan it
to join, everyone's spending counts toward the same cap, and members sync by
scanning each other's codes.

"Contribute" here means **logging spending against the shared budget**. It does
not mean paying money into a pot. Shared savings goals could reuse this later.

## Approach: the QR code carries the data

No server and no accounts. Codes hold the budget itself, so sync works offline
and the app's "nothing is uploaded to a server" promise stays true.

The trade-off is that peers must be together to sync, and nobody sees new
spending until they next scan. Remote or live sync would need a backend, sign-in
and new privacy declarations. The sync rules below would still apply, with only
the transport changing.

## Sending updates by message

The same data can be sent as a small `.json` file through the phone's share sheet,
so WhatsApp or any other app can carry it and people need not be together. Sync
rules are unchanged; in a group chat one file updates everyone who opens it.

- The app registers for JSON files, so tapping the file in a chat offers it. Which
  apps offer this varies, so *Join a shared budget > Choose a file* always works.
- Files are checked exactly like scanned codes.
- Privacy difference: the file passes through, and stays in, the messaging app.
- Code: `files.ts` (send, read, pick) and `useOpenedUpdate.ts` (files opened from
  other apps). This was added after the QR version, so the trade-off below about
  being together applies to QR only.

## User flow

1. **Share:** open a budget, tap *Share*, enter a display name the first time,
   and show the QR code.
2. **Join:** tap *Scan* in the budgets section, preview the budget name, cap and
   members, pick a local category and account scope, then confirm. Nothing is
   saved before confirming.
3. **Sync:** A shows and B scans, then B shows and A scans. The screen leads
   through both halves, because one scan only moves data one way.
4. **View:** the budget card shows combined spending, a per-member breakdown and
   when each member's figures were last updated.
5. **Leave or stop sharing:** the budget becomes a normal personal budget and
   peer data is deleted from this device. Other people's copies can't be recalled.

## Sync rules

Current records can't be merged safely across phones. IDs come from
`Date.now()`, every phone has the same `default-ledger` ID, and records have no
modified time or deletion marker. The plan avoids merging transactions at all:

- **Each member writes only their own spending.** It is published as one complete
  snapshot per member, with a revision number that rises every time a code is shown.
- **Only the creator changes the name, cap or members**, with its own revision.
- **Merging keeps the highest revision** of each snapshot. Rescanning is
  harmless, scan order doesn't matter, and edits and deletions carry over because
  a snapshot replaces the previous one.
- **Codes include every member's latest snapshot**, so A can receive C's spending
  through B.
- **Peer spending is stored separately** from `transactions`, so it never changes
  account balances, reports, goals or CSV exports.

```ts
interface SharedBudget {
  id: string;                // random UUID
  budgetId: string;          // local Budget it is linked to
  ownerId: string;
  name: string;
  cap: number;
  currencyCode: string;      // Budget has no currency today
  revision: number;
  removedMembers: { id: string; name: string }[];
  members: SharedMember[];
  shareNotes: boolean;       // local only, like budgetId
}

interface SharedMember {
  id: string;
  name: string;
  revision: number;          // Unix seconds, always rising
  months: Record<string, { day: number; amount: number; currencyCode: string; note?: string }[]>;
}
```

Amounts travel as integers in minor units. Each phone converts currencies with
its existing cached rates, so totals can differ slightly between phones.
Snapshots cover the current and previous month. Carry-over is disabled on shared
budgets in v1 because it needs full history from every member.

## Privacy and safety

- Shared: display name, budget name and cap, and the date and amount of matching
  expenses. Descriptions are **off by default** and each member can opt in.
- Never shared: account names or numbers, balances, other categories, transfers,
  receipts.
- Anyone who photographs the code can read it. The share screen says so.
- Scanned data is untrusted: check version, size, types, ranges and budget ID,
  and reject bad input without changing anything.
- Codes aren't signed in v1, so a member could alter relayed figures. This suits
  people who trust each other, not strangers.

## QR format

`compact JSON -> deflate -> base64url -> frames`, each frame carrying a version,
transfer ID, index, total and checksum. Large payloads cycle through several
codes and the scanner collects them in any order, showing progress.

Codes hold 440 characters each. Early sizing with synthetic data, one month, at
600 characters per code:

| Members | Entries each | Codes, no descriptions | Codes, with descriptions |
|---|---|---|---|
| 2 | 15 | 1 | 2 |
| 3 | 30 | 2 | 3 |
| 5 | 40 | 3 | 5 |

The smaller size and the previous month both add codes. Tune `FRAME_CHARS` in
`codec.ts` on real phones. Months over 200 entries are sent as daily totals, and
a budget holds at most 12 members.

## Dependencies (Expo SDK 54)

| Package | Use |
|---|---|
| `expo-camera` ~17.0.10 | Scanning |
| `expo-crypto` ~15.0.9 | Random IDs |
| `react-native-qrcode-svg` | Drawing codes, uses the installed `react-native-svg` |
| `expo-document-picker` ~14.0.8 | Choosing an update file |
| `fflate` | Compression, pure JavaScript |

The Expo packages are native, so this needs a new store build rather than an
over-the-air update.

## Build order

Steps 0 to 4 are done. State lives in `BudgetContext` rather than a separate
context, because joining and leaving change budgets too. In step 5 the in-app copy
and `STORE_LAUNCH.md` are done; the hosted privacy policy and the test on real
phones remain.

0. **Repair the baseline.** `npm ci` fails because `package-lock.json` lacks
   Sentry and `expo-sharing`. `tsc` has one error, at
   `src/services/dataExport.ts:115` (`c.name` should be `c.title`).
1. **Sync core, no UI.** `src/services/sharedBudgets/` with snapshot, merge,
   encode/decode and validation as pure functions, plus the first unit tests.
   Cover repeated and out-of-order scans, relays, deletions, and corrupt or
   mixed frames.
2. **Storage and context.** New storage keys, a small `SharedBudgetContext`, and
   peer spending added to `budgetProgress`. Include the new data in
   `clearAllData` and the JSON backup.
3. **Share and join.** `ShareBudgetSheet`, `ScanBudgetSheet`, entry points in
   `BudgetSheet` and `DashboardScreen`, and a camera-denied state.
4. **Sync and members.** Two-way sync flow, member breakdown, leave and remove.
5. **Release.** Update the data-handling sheet, onboarding copy, privacy policy
   and `STORE_LAUNCH.md`, then test on a real iPhone and Android phone.

## Known risks

- `LockContext` locks whenever the app goes inactive, which the camera permission
  prompt can trigger. The scanner must survive this or suppress it.
- `expo-image-picker` already sets a receipt-only camera message. The iOS text
  must cover both receipts and scanning.
- `persist*` functions in `BudgetContext` write from render-time state, so a merge
  must be one update, not several in a row.
- *Clear all data* gives a returning person a new member ID. The creator must
  remove the old one or their spending counts twice.

## Out of scope for v1

Automatic sync, the `web/` app, shared goals or accounts, editing another member's
spending, and opening codes from the phone's own camera app.
