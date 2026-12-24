# A simpler, more useful app

Status: steps 0 to 4 are built. Step 5 is a plan.

**The idea:** adding something should take an amount and one tap. Everything
else is optional, filled in for you, or found later. Everything stays on the
phone: no server, no sign-up.

## Order of work

| Step | What | Why here |
| --- | --- | --- |
| 0 | "Ledger" becomes "Account" or "Home"; FBC example removed | Done |
| 1 | New name: Homwe | Done |
| 2 | Quick add | Done. Not yet tested on a phone |
| 3 | Details on an entry | Done, including from electricity token SMS |
| 4 | Calmer Home screen | Done. See `UX_AUDIT.md` |
| 5 | Features others charge for | One at a time, starting with subscriptions |

## 1. New name: Homwe

Chosen by the owner. Still to do: check both app stores and trademarks.

Names considered, after one quick web search each:

| Name | For | Against |
| --- | --- | --- |
| Homwe | Shona for "pocket"; short; no app by this name turned up | Needs explaining outside Zimbabwe |
| Spendwell | Says what it does; no exact match turned up | Many similar names (SpendWise, Spendly, Spendful) |
| Pocketful | Friendly | Taken: a private expense tracker on the App Store |

Changes: app name, header, lock screen, intro, permission messages, help text
and export file names.

Does not change: the package ID, Expo slug, and the `the-budget` marker inside
backup and shared budget files. Changing the marker would make existing files
unreadable, and a new package ID would be a different app to the stores.

## 2. Quick add

Before this, a new entry needed an amount and a typed description, with category,
account, date and schedule all on the same screen.

1. Tap **+** and the app's own number pad opens straight away.
2. Type the amount, or scroll or tap a quick amount.
3. Tap an item: *Electricity*, *Groceries*, *Medical cover*, *Taxi*. It is saved.

- Items you use most come first. Each one remembers its category and account,
  unless that account is in another currency than the amount typed.
- Description becomes optional. The item name is used when it is empty.
- Date is today and the account is the last one used. Both sit under **More**,
  with the schedule.
- After saving, a short message offers **Undo** and **Edit**. Step 3 adds details there.
- "Same as last time" repeats an earlier entry in one tap.

## 3. Details on an entry

An item is more specific than a category: Utilities > *Electricity*, Health >
*Medical cover*. Each has a few optional fields that suit it:

| Item | Optional details | What it makes possible |
| --- | --- | --- |
| Electricity | Units (kWh), token, meter number | Price per unit; how long a top-up lasts |
| Medical cover | Provider, member number, who is covered | Member number to hand at the clinic |
| Fuel | Litres, odometer | Price per litre; distance per litre |
| School fees | Child, term, receipt number | Total per child |
| Doctor, clinic, pharmacy | Who it was for, paid by cover, claim number, member number | The full cost and your share |
| Car costs | Garage, odometer, next service | When the next service is due |
| Airtime and data | Phone number, bundle | Topping up the same number |
| Groceries | Shop | Where the money goes |
| Water, internet, rent | Account or reference number | Copy it when paying next time |
| Anything | Note, receipt photo, fields people add themselves | Searchable later |

- Numbers that never change, like a meter number, are typed once.
- Imported SMS messages could fill in units and tokens. Needs real sample messages.
- Details appear when an entry is opened, and in search, backups and CSV.
- Details are **never** included in shared budgets.
- Old entries keep working. Fields are optional, so nothing is converted.

## 4. Calmer Home screen

- Lead with one number: **what is left to spend** this month, after bills still due.
- Below it: the next bills, then recent entries. Graphs move to Reports.
- Hide budgets and goals until the first one is made.
- Plainer words: *Projections* > *Looking ahead*, *Audit trail* > *Changes*,
  *Post transaction* > *Mark as paid*, *Recurring schedule* > *Repeats*.
- No streaks, guilt or red warnings for missing a day. A monthly "anything
  missing?" check is enough.
- Decide whether the bottom bar becomes the default.

## 5. Features others charge for

### Already here, free

| Feature | Charged for by |
| --- | --- |
| More than a few accounts | Wallet (free up to 3 on Android), Goodbudget (free: 1) |
| Unlimited budgets | Spendee, Rocket Money, Goodbudget |
| Budgets shared with others | Spendee (shared wallets) |
| Own categories | Rocket Money |
| App lock and dark mode | Monefy |
| More than a year of history | Goodbudget |

This is worth saying in the store listing. Recheck each claim first.

### Worth building, all on the phone

| Order | Feature | Charged for by | Size |
| --- | --- | --- | --- |
| 1 | **Subscriptions:** repeating payments, yearly cost, price rises | Not checked; Rocket Money's basic version is free | Small |
| 2 | **Net worth over time,** from accounts, cards and loans | Rocket Money | Small |
| 3 | **Debt payoff plan:** smallest or costliest debt first, with an end date | PocketGuard | Medium |
| 4 | **Labels** across categories, such as "December trip" | Spendee | Small |
| 5 | **Monthly recap:** what changed, in three sentences | Not checked | Small |
| 6 | **Home screen widget** for quick add and what is left | Not checked | Large: native code |
| 7 | **Read a receipt photo** on the phone | Not checked | Large: native code |

Not planned: bank connections and live sync. Both need a server and would break
the "nothing leaves your phone" promise.

## Before starting

- **`refactor-1` overlaps.** It splits up the Home, Bills, Reports and Settings
  screens and has its own backup, including encrypted backups. Steps 2 to 4 change
  the same files, so decide first whether it is merged or dropped.
- `src/services/legal.ts` still has placeholder privacy policy and support links.

## Sources

Read as search summaries in December 2026; plans and prices change.

- [Wallet, support page](https://support.budgetbakers.com/hc/en-us/articles/7151349344018) and [Finder review](https://www.finder.com/uk/budgeting/wallet-budgetbakers-review)
- [Spendee plans](https://www.spendee.com/premium)
- [Rocket Money, free and Premium](https://www.rocketmoney.com/learn/personal-finance/how-much-does-rocket-money-cost) and [DollarSprout review](https://dollarsprout.com/rocket-money-review/)
- [Goodbudget, NerdWallet review](https://www.nerdwallet.com/finance/learn/goodbudget-app-review)
- [PocketGuard, Penny Hoarder review](https://www.thepennyhoarder.com/budgeting/pocketguard-review/)
- [Monefy comparison](https://pocketclear.app/blog/pocket-clear-vs-monefy.html). Sources disagree on details.
- [Pocketful on the App Store](https://apps.apple.com/ca/app/pocketful/id6753969062)
