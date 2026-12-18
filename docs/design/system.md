# Sidepage design system

One system under every screen, on every platform. Everything Sidepage draws (bars, buttons, fields, tabs, lists,
cards, menus, dialogs, sheets, toasts, Home, the readers, notes and settings) takes its values from here and from
nowhere else. The values live in `src/design.css`; the overlay behaviour lives in `src/ui.tsx`.

## Where it comes from

Each decision is taken from the app that does it best, then merged.

| Decision | Taken from |
|---|---|
| A few inputs make a whole theme: neutral greys with little blue, one accent, contrast | Linear (its 2024 theme generator) |
| Hairline rings instead of borders, small stacked shadows instead of one heavy one | Vercel Geist |
| Colour only where it carries meaning; everything else neutral | Things 3 |
| One command field for everything, with shortcuts shown beside each action | Raycast, Linear |
| Menus never cascade; opening one closes the other | Apple HIG (popovers) |
| A menu opens on the side with room and stays inside the window, flipping or shifting, never clipped | Radix and Floating UI |
| Phones get sheets from the bottom with a grabber, resting heights, and a swipe down to close | Apple HIG (sheets), Vaul |
| A dialog on a phone is a tall sheet, on a computer a centred card in the upper third | Apple HIG, Raycast |
| Bottom sheets become side panels on large screens; side panels never cover the reading | Material 3, Readwise Reader |
| The reading view hides busy bars; the page is the hero, tools come back on a tap | Apple Books, Readwise Reader |
| Toasts at the bottom centre, short, stacking, going away by themselves | Sonner |
| A short motion with a reason: from the button that opened it, quick out | Things 3, Linear |
| Density: structured and compact on a computer, roomy on a phone | Linear on desktop, iOS on phones |

## Foundations

**Colour.** Three themes (light, sepia, dark) from the same roles:

- `canvas`: the desk under everything
- `surface`: panels, cards and the page frame
- `raised`: menus, dialogs and sheets, one step above surface
- `sunken`: fields and wells
- `line`: hairlines, drawn as a ring, never a heavy border
- `text`, `text-2` (secondary), `text-3` (hints)
- `accent`, `accent-soft` (selected), `accent-ring` (focus)
- `danger`, `success`, `warning`, used only when they mean something

**Type.** Inter where present, then the system face. One scale:
11, 12, 13, 14, 16, 20, 24, 32. Interface text is 13.5 on a computer and 15 on a phone. Headings tighten their
letter spacing as they grow; numbers that change use tabular figures.

**Space.** A 4 point grid: 4, 8, 12, 16, 20, 24, 32, 48.

**Corners.** 6 for small things inside controls, 8 for buttons and fields, 12 for cards and menus, 16 for dialogs
and sheets, round for pills and avatars.

**Elevation.** Four steps:

1. flat: on the surface, no shadow
2. ring: a hairline only (cards, fields)
3. float: ring plus two small shadows (menus, popovers, the selection bar)
4. modal: ring plus a deep soft shadow (dialogs, sheets)

**Layers.** One ladder, nothing in between:

| Layer | Holds |
|---|---|
| 0 | the app |
| 10 | bars that stick |
| 1000 | menus and popovers |
| 1100 | side panels and drawers |
| 1200 | dialogs and sheets |
| 1300 | toasts |
| 1400 | tooltips |

Every overlay is drawn in one top layer at the end of the page, never inside a panel, so no panel can cut it off
or paint over it.

**Motion.** Menus: 140 ms in, scaling from 0.97 from the side of the button that opened them; 100 ms out.
Sheets: 280 ms in on the iOS curve, following the finger while dragged. Dialogs: 180 ms in. Nothing moves when the
system asks for reduced motion. No blur over content that scrolls.

## Controls

- **Buttons.** Primary (accent, filled), secondary (surface with a ring), quiet (no fill until pointed at),
  danger. Heights 28, 32 and 40 on a computer; at least 44 under a finger.
- **Fields and selects.** 32 high, sunken fill, a ring, the accent ring on focus.
- **Tool buttons.** An icon at 18 in a 32 square; the name beside it where the bar has room, always in the
  tooltip.
- **Tabs.** Quiet names; the open one sits on the surface. On a phone the tabs are a segmented control.
- **Rows.** 32 high on a computer, 44 on a phone; a soft fill on hover; the selected row in accent-soft.
- **Cards.** Surface, ring, corner 12, no shadow until lifted.

## Overlays

| Kind | Computer | Phone |
|---|---|---|
| Menu | anchored to its button, flips and shifts to stay inside the window, arrow keys move, Escape closes, focus goes back | sheet from the bottom with a grabber, swipe down to close |
| Dialog | centred card in the upper third, scrim behind | tall sheet from the bottom |
| Side panel | beside the page, never over it | sheet from the bottom with two resting heights |
| Toast | bottom centre | bottom centre, above the bar |
| Selection bar | above the selection, inside the window | above the selection, inside the window |

Only one menu is open at a time. A tap outside, Escape, or opening another closes it. Picking an action closes it;
a setting changed inside it keeps it open.

## Viewers

Rules every file viewer follows, learnt from going through each kind against the app that does it best.

- **What a file lies on.** Pages (a PDF, a Word page, a slide, a scan, a photo) lie on the grey desk, as a document
  app lays its pages. Everything else (a list, a table, a player, a map, a canvas, cards) lies on white.
- **Reading text.** Plain text and Markdown read on white in a column of about 72 characters, as GitHub, Obsidian and
  iA Writer set them.
- **The bar.** Every file has one bar above it, never floating over the file (a pill that steps aside while reading
  is a choice in Go to anything). A bar is one row: names give way first, then it scrolls with a fading edge.
- **Canvases** (maps, diagrams, drawings, mind maps, CAD): open fitted and centred, and stay fitted while their panel
  settles or is resized, until the reader moves them. Their zoom sits in a corner, as Figma, Miro and maps keep it.
- **Lists that choose what is shown** sit where the kind's own app keeps them: a mailbox's messages and a database's
  tables on the left; a preview or details on the right.
- **Spreadsheets** look like a spreadsheet program: letters and numbers round a full grid, a formula bar with the
  chosen cell, the sheets as tabs at the foot.
- **Sound** plays like a music app: its art (or art made from its name), a scrubber with the time gone and left, one
  large play button between the skips. Video keeps the system's own player.
- **On a phone**, a book's actions on its cover wait behind one button.
- **Covers.** A picture of the file where there is one. Otherwise a light sheet tinted with the colour of its kind
  (red for PDFs, blue for documents, green for spreadsheets), its name in the app's own type.
- **Note paper** is clean white. Lines, squares and dots are a choice in Settings, drawn faintly behind the writing.
- **A field with an icon** is one field: the row is the well, never a field inside a field.
- **Short panels.** The controls always stay in view; pictures and art give way first.
- **Changing a file never loses what was not changed.** Editing a cell writes that cell alone, so every formula stays
  a formula; what rests on it is worked out again.
