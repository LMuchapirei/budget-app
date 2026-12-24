# Interface audit

December 2026. Every tab, the intro, an entry's details and quick add, using a
year of demo data at 390 x 844 in light mode.

**How to read this:** sizes, contrast and lengths were measured in a browser
preview. The rest is expert judgement. Nobody has been watched using the app,
and nothing here was checked on a phone. Test the top fixes with 3 to 5 people.

**Progress:** 1, 2, 3, 5 and 6 are built, along with category icons and the add
button in the bar. Nothing was removed: the month comparison, spending graph and
all-time totals moved to Reports, and Projections is now *Looking ahead* there.
The earlier layout is still available: *Settings, Look, Classic*. The Modern look
reaches every screen and sheet through `src/lookStyles.ts`, which also covers most
of 4, and Settings (7) now puts backup before themes. Quick add (9) and the
intro's questions (8) are still to do.

## In short

Homwe looks distinctive and is honest about money. It feels like work because
each screen **reports everything** instead of **answering one question**. The
fix is mostly removing, reordering and rewording, not new features.

| Area | Verdict |
| --- | --- |
| Usability | Small targets, small text, some controls that do nothing |
| UX | Home does not say what is safe to spend; Bills makes every bill a task |
| Design | Strong identity, but everything has the same weight |
| Feel | Calm colours, bookkeeping language |

## What works: keep it

- The cream, rust and serif look is recognisable and unlike most finance apps.
- Contrast is good. Only one style failed: the percentages in Reports (3.7,
  where 4.5 is the usual minimum).
- Sentences that explain numbers, such as "$119.55 more than by the same day in
  November". This is the best writing in the app. Use more of it.
- Quick add, with Undo.

## Fix first

### 1. Home does not answer "can I spend this?"

- It shows two sets of income and expenses with no explanation: $28,008 and
  $18,765 (all time) above $548 and $1,264 (this month).
- The page is about 4,300 px long, over five screens. Recent entries, the thing
  people check most, start about three screens down.
- **Do:** lead with *Left to spend: $X until 31 Dec*, after bills still due. Then
  the next bills, then the last five entries. Move the graph to Reports, and drop
  the all-time totals.

### 2. The header takes a fifth of every screen

- Logo, rule, month picker and tagline use about 165 px on all five tabs.
- The month picker **does nothing** on Bills, Projections and Settings.
- **Do:** use a short title for each tab ("Bills"). Show the month picker only
  where it works. Keep the logo and tagline for the intro and lock screen.

### 3. Bills turns each bill into a form

- Each bill has four or five buttons. The main ones are 28 px tall; 44 to 48 is
  the usual minimum.
- "Due soon net $1,767" adds salary to bills, which hides that $83 is owed.
- An unpaid bill is called "Missed", which sounds like blame. "Confirmed" breaks
  across two lines in its box.
- **Do:** one large **Mark as paid** button per bill. Put postpone, skip and proof
  behind a tap on the bill. Show *To pay* and *Coming in* separately, and say
  "4 days late".

### 4. Text and targets are too small

| Tab | Text under 12 px | Buttons under 44 px |
| --- | --- | --- |
| Home | 83 of 183 | 20 of 95 |
| Bills | 42 of 65 | 22 of 28 |
| Projections | 39 of 95 | 3 of 10 |
| Reports | 22 of 47 | 11 of 18 |
| Settings | 23 of 73 | 27 of 50 |

Some small buttons accept taps slightly outside their edges, so the real figure
is a little better.

- **Do:** 13 px minimum for anything worth reading, 44 px for anything tappable.
- Give every icon and colour button a name for screen readers. 13 in Settings and
  the previous-month arrow have none.

## Fix next

### 5. Entry lists are hard to scan

- Category, account and date are squeezed into one grey line that often wraps.
- Transfers are red, as if money was spent. Expenses are black in this list and
  red elsewhere.
- **Do:** group by day (*Today*, *Yesterday*), show the category's icon instead of
  a dot, and drop the date from each row. Use grey for transfers, green for money
  in, and keep red for problems.

### 6. Projections says the same thing twice

- *Schedule Calendar* and *Recurring Items* list the same payments, so the page is
  about 3,000 px long. Bills shows many of them a third time.
- **Do:** keep the headline and graph as *Looking ahead*, inside Reports. Leave the
  lists to Bills. That takes the bar from five tabs to four.

### 7. Settings puts decoration first

- Themes, 13 accent choices and four fonts fill about half the page, ahead of
  backup, the setting that protects someone's data.
- The app lock label runs into its switch, and the categories text is cut off.
- **Do:** order it *Security, Backup, Money, Appearance, About*, and put themes on
  their own page.

### 8. The intro sets nothing up

- Four slides to read, then an empty Home full of $0.00 and "~0%" badges.
- It says "No accounts", but the app then asks people to manage accounts. "No
  sign-up" is clearer.
- **Do:** one welcome screen, then two questions: *What do you have now?* and *When
  does money come in?* That is enough to show a useful number straight away.

### 9. Quick add is stacked high

- Six areas compete: amount, account, quick amounts, items, pad and links.
- **Do:** hide quick amounts once typing starts, show items as two rows of icon
  tiles, and move Transfer and Import into a small menu.

## What to learn from Dueo

[Dueo](https://dueo.space) plans bills and goals for one person, two, or a group
of up to six. Based on its website and the seven app screens shown there; the app
itself was not used.

| Dueo does | Homwe now | Take from it |
| --- | --- | --- |
| Home leads with one figure: "Available after commitments", and says it is a planning figure, not a bank balance | Two cards, seven figures | One figure, with the sum explained in a line |
| Bills are ticked off with a circle, grouped *Overdue* and *Later*, with a total for each | Four or five buttons on each bill | Tick to pay, grouped by when |
| A coloured icon for every category | A small dot | Icons everywhere, which also speeds up scanning |
| Short relative dates: "In 8 days" | "Dec 25, 2026 / USD" | Say how long is left |
| Picks the category from the name, and says so | Quick add items already do this | Do it in the full form too |
| Shows what a reminder will look like, with a test button | A switch | Add the preview |
| Add button in the middle of the bottom bar | Floating button that covers amounts | Move it into the bar |
| Says plainly what it does not do | Privacy text is thorough but hidden | Put three short promises in the intro |

**Where Homwe is already stronger.** Say these on the store page:

- No sign-up. Dueo asks for an Apple, Google or email sign-in.
- Nothing is uploaded. Dueo syncs, so it needs an account.
- Dueo has a subscription. What it leaves free is not clear from the site.
- Several currencies with conversion, payment SMS import and a 12-month outlook.
  None of these is mentioned on Dueo's site.

**What not to copy:** its green, its typeface or its wording. Homwe's cream, rust
and serif are its own. Borrow the structure, not the look.

## Direction

![Home, Bills and quick add, simplified](docs/homwe-direction.png)

A sketch, not a build, using demo data and rounded figures. Home fits on one
screen, a bill takes one tap, and quick add drops from six areas to four.

*Left to spend* is money in so far, plus income still expected this month, minus
what is spent and the bills left to pay. It must say so on the screen, and it
needs a sensible answer for people who have not entered any income.

## Language

| Now | Better |
| --- | --- |
| Commitments | Bills |
| Projections, Recurring outlook | Looking ahead |
| Confirm, Post transaction | Mark as paid |
| Missed | Late |
| Recurring schedule | Repeats |
| Net for the period | Left this month |
| Audit Trail | Changes |
| Transaction | Entry |
| Reporting currency | Main currency |

## Suggested order

1. **Quick wins:** 2, 4, the wording, and the cut-off text in 7.
2. **Home:** 1 and 5, with category icons and the add button in the bar.
3. **Bills:** 3, then 6.
4. **Quick add and first run:** 9, then 8.
