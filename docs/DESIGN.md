# CAM 9B design system

The web app follows one visual system: paper and ink, a mustard accent, condensed uppercase
headlines with a serif italic second line, and mono labels. This file is the reference for
every screen. Tokens live in `src/theme/tokens.ts`, shared components in `src/ui/` and
`src/public/`.

**Rule: every new page uses these components and tokens. No ad-hoc colours, font families,
radii or shadows.** If a page needs something the system lacks, add it to `src/ui/` (or the
tokens) and document it here, then use it.

## Tokens (`src/theme/tokens.ts`)

### Colours

| Token | Value | Use |
| --- | --- | --- |
| `colors.paper` (`bg`) | `#ECEDE4` | Page background |
| `colors.paperRaised` (`surface`) | `#F5F6EF` | Inputs, raised panels |
| `colors.ink` (`primary`, `border`, `body`) | `#16291F` | Text, rules, dark bands, primary buttons |
| `colors.ink2` | `#24382C` | Second dark tone (hover on ink) |
| `colors.muted` (`sub`) | `#55604F` | Secondary text, mono labels on paper |
| `colors.placeholder` (`tint`) | `#D6D9CC` | Image placeholders, empty states |
| `colors.mustard` (`accent`) | `#E0B23A` | CTA backgrounds, active underline, join band |
| `colors.mustardText` (`accentText`) | `#B07D0E` | Accent text on paper (headline line 2) |
| `colors.mustardLight` | `#E9C766` | Accent text on ink |
| `colors.onPrimary` / `mutedOnPrimary` | paper / paper 75 % | Text on ink |
| `colors.hairline` / `hairlineOnInk` | ink 20 % / paper 25 % | Thin rules inside lists |
| `colors.danger` / `success` | `#A3261B` / `#2E6B3F` | Errors, confirmations only |
| `colors.scrim` | ink 45 % | Backdrop behind bottom sheets (date/time pickers) |
| `colors.productBg` | `#FFFFFF` | Behind Botiga product photos (shot on white): `ProductPhoto` only |
| `trackColors` | ink, `#B07D0E`, `#2F5D7C`, `#8E3B5E`, `#5E7A2B` | GPX track lines on one map and their legend swatches, in track order (cycles) |

The legacy role names (`primary`, `bg`, `surface`, `accent`...) map onto the palette so older
screens pick it up. New code may use either, never a hex literal.

### Type

| Token | Font | Use |
| --- | --- | --- |
| `fonts.display` | Archivo wdth 68 / wght 850 | Headline line 1, big numerals. Always uppercase |
| `fonts.condensed` | Archivo wdth 75 / wght 800 | Wordmark, card and row titles |
| `fonts.condensedBold` | Archivo wdth 75 / wght 700 | Ticker strip |
| `fonts.serifItalic` | Instrument Serif italic | Headline line 2, month headers, lead text |
| `fonts.serif` | Instrument Serif | Rare: roman serif text |
| `fonts.mono` / `monoMedium` | IBM Plex Mono | Labels, nav, buttons, chips, meta. Uppercase, tracked |
| `fonts.body` / `bodySemiBold` | Archivo | Running text, form values |

Fonts are self-hosted in `assets/fonts/` (OFL, see its README) and loaded in
`src/app/_layout.tsx`. Never import a Google Fonts package or reference another family.

Type scale:

- Headlines: `<Headline size=...>` only (sizes below). Never hand-size a display font.
- Mono labels: 11–13 px, `letterSpacing: tracking(size, 0.1–0.16)`, uppercase.
- Body: 16–18 px Archivo, line height ~1.5. Lead paragraphs: serif italic 22–28 px (`Lead`).
- Card titles: condensed 22–30 px uppercase.

### Shape, spacing, layout

- **Every box has rounded corners.** There is no square radius token: a new box picks one of these.
- `radius.control` (8 px) for every text input, select/date/time trigger and rectangular button
  (`Button`, `ButtonLink`, hand-rolled mono buttons like the Wikiloc link), picker cells (calendar
  days, time options), the event chips inside month-calendar cells, small tags on photos and the
  place-search result list. `radius.pill` for chips and pill filters,
  `radius.card` (12 px, with `overflow: 'hidden'`) for small cards (`MemberCard`, `AdminItemCard`;
  frame in `smallCardStyle` from `src/ui/SmallCard.ts`),
  `radius.media` (12 px, with `overflow: 'hidden'`) for photos and maps (photo cards, galleries,
  the Instagram grid, event covers, every Google and Leaflet map), `radius.panel` (12 px) for every
  bordered box: the detail-page `Aside` (with `overflow: 'hidden'`, so its rows and maps clip to the
  corners; on phones too, where it stacks under the main column), `Card`, the login box
  (`Screen card`), the WhatsApp group box inside the aside, organizer/admin/reservation/form
  cards, option tiles (the "Què vols crear?" `KindChooser` cards), tables (the `/calendari` month
  grid: the grid draws the frame and clips, cells draw only the inner rules), popovers
  (`PickerPopover`), dialogs and panels (`PlacePicker` on wide screens), menus (the header account
  menu: one rounded box, items split by `hairline`), the Wikiloc card and the big date box on
  outing heroes without a photo. Bottom sheets (`PickerPopover` and `PlacePicker` on phones) round
  only their top corners; a tab pinned to a rounded corner (the mustard date tab on event covers)
  rounds only its free inner corner. A new bordered box uses `radius.panel` (or `Card`). Photo
  thumbnails in forms use `radius.media`.
- Deliberately square: full-bleed bands and heroes (`PageHero` runs edge to edge), rules and
  strips (`StatsStrip`, `SubTabs`, filter bars, list separators), the 14 px check squares
  (`CheckChip`, "Què cal portar") and calendar legend swatches. Circles stay circles. **No shadows.**
- Rules are 1 px ink (`colors.ink`); list separators use `colors.hairline`.
- `space.*` for gaps; `layout.maxWidth` 1480; gutter `clamp(20, 4vw, 56)`; section padding
  `clamp(80, 10vw, 140)`.
- `clamp(min, vw, max, width)` with `useViewportWidth()` gives fluid sizes. Before hydration
  the width is 0 and you get the phone size, so static HTML matches the first render.

## Responsive and hydration rules

- Use `useWide()` / `useViewportWidth()` / `useHydrated()` from `src/public/useWide.ts`. Never
  read `window` or `Dimensions` during render before hydration.
- Lay out with flexbox: `Grid` + `Cell` (flexWrap with a basis) instead of fixed columns.
- Check every page at 360, 390 and 1440 px. Nothing may overflow horizontally; long rows wrap.
- Phones get no sticky bands besides the site header: a filter bar sticks (`stickyHeaderIndices`)
  only from `useWide()` (768 px), or it would pin a third of the screen.
- Tap targets are at least 44 px where there is room (buttons, pills, header controls). Inline text
  links get a taller target with a padding/negative-margin pair that takes no room (grown upwards only
  when they draw a bottom border, so the underline stays put).
- The document never scrolls: `pinDocument` (`src/lib/startup.ts`) sets `overscroll-behavior: none`
  on `html`/`body`, so iOS rubber-banding and Android pull-to-refresh can't drag the header down.

## Components

### Layout (`src/ui/Screen.tsx`, `src/ui/Section.tsx`)

- `Page` — full-width scrolling page with the site footer (`footer={false}` to drop it).
  Use for public and content pages. Supports `stickyHeaderIndices` (filter bars).
- `Screen` — narrow centred column (`maxWidth`, default 480) for forms and account pages.
  `card` draws the bordered login-style box with the logo. Same site footer as `Page`
  (`footer={false}` to drop it); it is a full-width band below the column.
- `SectionContainer` (also exported as `Section` from `src/public/Section.tsx`) — max-width,
  gutters and optional section padding (`padded`). One per band.
- `Grid` / `Cell` — wrapping grid; `basis` is the minimum column width, `span` widens a cell.

### Text

- `Headline` — the two-line title on every page and band: `line1` condensed uppercase,
  `line2` serif italic accent. Sizes: `hero` (photo page tops, picked by `PageHero`), `page`
  (title-only page tops, picked by `PageHeader`), `section` (home sections), `band` (dark/mustard
  bands), `cta`, `small` (login box, panels). Pages never pass `hero`/`page` themselves. `tone` = background it sits on (`paper`, `ink`, `mustard`).
- `MonoLabel` — eyebrows, field labels, meta. Section eyebrows are written `(LABEL)`.
- `Title`, `Body`, `Lead`, `Notice` (`src/ui/Text.tsx`) — screen title, running text,
  serif lead paragraph, info/error/success message.
- `TextLink` — inline underlined mono link (internal route). `ExternalLink` for URLs.
- Brand links (`src/ui/InstagramLink.tsx`, `src/ui/WikilocLink.tsx`) — a third-party mark only
  identifies where a link goes (nominative use); the page never takes on that brand's colours.
  `InstagramLink` is an icon-only glyph drawn in our ink. `WikilocLink` (the "Track" link)
  is a mono button (outlined, or `filled` ink in the Wikiloc card) with Wikiloc's own round mark at
  22 px before the text label, which stays as the accessible name. Brand bitmaps live in
  `assets/brands/` with their source in its README; use the owner's official asset, never a
  redrawn copy.

### Actions

- `Button` — every pressable action. Variants: `primary` (ink), `accent`/`mustard`
  (mustard CTA), `outline`, `outlineLight` (on ink), `paper` (on photos), `ghost` (header),
  `danger`. Corners `radius.control`. `compact` for header/inline use; `pill` rounds it (`radius.pill`, compact height)
  for the action at the foot of a small card (`AdminItemCard` "Editar").
- `ButtonLink` — the same look as a link (`href`). Use for navigation, not `Button` + router.
- `BackLink` — "← back" mono link at the top of detail pages.
- `ExternalButtonLink` (`src/ui/ExternalButtonLink.tsx`) — the `Button` look for an external URL: a real
  `<a href>` on web (new tab by default; `newTab={false}` for `webcal://`), `Linking` elsewhere. Google
  Calendar links, calendar subscriptions.
- Links: expo-router `Link` and `<Link asChild>` children take **one style object**, never
  an array. Merge with `StyleSheet.flatten` or spread first.

### Data display

- `Chip` — pill tag (`ink`, `mustard`, `outline`, `outlineLight`, `mustardOutline`, `success`). Event
  type, status, discipline. Use `chipKindFor` from `src/events/presentation.ts` for events.
  `success` (success fill, paper text) marks a done status, `mustard` its pending pair (fee chips).
  When the label is a short form for a narrow card, pass the full wording as `accessibilityLabel`.
- `Avatar` (`src/ui/Avatar.tsx`) — round photo or initials on ink; `size`, and `ring` (a 3 px
  border in the given colour) when it overlaps a band.
- `MemberLine` (`src/material/MemberLine.tsx`) — a 28 px `Avatar` vertically centred beside the
  text that names a member (admin material calendar day list, open reservations, item holders);
  the text wraps beside the photo.
- Small cards share their frame from `src/ui/SmallCard.ts`: `smallCardStyle` (raised paper,
  1 px `hairline`, `radius.card`, `overflow: 'hidden'`, one plain object so it works as a
  `<Link asChild>` child), `smallCardFooterStyle` (pill pushed to the bottom, lined up across a
  row) and `smallCardPillText` (outline pill drawn as text when the whole card is the link).
  `/material` lays them out with `gridColumns(viewportWidth, maxWidth, min)` / `rowsOf` from
  `src/ui/cardGrid.ts` (never fewer than two columns; 2 before hydration) with `CARD_GAP`. Grids
  stay inside the page's normal `Screen` column: don't widen the page to fit more cards.
- `MemberCard` (`src/membership/MemberCard.tsx`) — admin "people you may know" card: small
  (~165–175 px), `radius.card` with a 1 px `hairline` border and `overflow: 'hidden'`; 56 px band
  (mustard for admins, ink for members), 76 px ringed `Avatar` centred over it, then centred name
  (Archivo semibold 16), muted role line ("Soci · Federat/da", "Admin"), the year's fee `Chip`
  (`success` "Quota 2026 ✓ pagada" / `mustard` "pendent") and an outline pill "Veure perfil" at
  the bottom (lined up across a row). The whole card is a link to `/admin/members/<id>`, where
  contact details and actions live. `/admin/members` uses the same `Screen maxWidth={720}` column
  as the other admin tabs: 4 cards per row there (~170 px), 3 on mid widths, 2 on phones (and
  before hydration), via `useViewportWidth`, cards at least 150 px. Under 200 px the card is
  `narrow` and the chip drops "Quota" ("2026 ✓ pagada") to stay on one line.
- Member catalogue `/material` (`src/app/material/index.tsx`, `src/material/`) — pick several
  items, book them in one go. `Screen maxWidth={1320}`; the title, then `SubTabs variant="page"`
  («Reservar» · «Les meves reserves» with a mustard count). From 1100 px three columns: a sticky
  (web) sidebar (`radius.panel`, raised paper: «Recollida i retorn» `DateRangeField`, search,
  categories with counts as ink-when-selected rows, «Vista: Targetes / Llista» `SegmentedChoice`),
  the catalogue grouped by category (display-font heading + mono count), and the sticky
  `BookingPanel` «La teva reserva» (ink border: each picked item with a − N + `GearStepper`, one
  accent «Reservar N peces», a short muted note; no dates, they live only in the sidebar).
  900–1100 px: sidebar + catalogue. Below 900 px (phones, the app): date, `CategoryChips`
  (horizontal), search and view on top. Below 1100 px a picked booking shows as an ink bar pinned
  to the bottom («2 peces · 9–11 gen.» + accent «Reservar»), outside the scroll view, which opens
  the `BookingPanel` in a bottom sheet to review and book. Nothing can be added until there are
  dates; new dates trim the booking to what is free (`reconcile` in `src/material/booking.ts`).
  - The catalogue is one flat list in the club's category order (no group headings), paged
    (`src/ui/paging.ts`: about 12 cards a page rounded up to full rows, 15 list rows), with
    `Pager` under it. Under «Tot» each item carries its category as a small mono label. A new
    category, search, dates or view goes back to page 1. A short page is padded with invisible
    fillers to a full page and the whole area sits in a `StableHeight`, so the footer never moves
    between pages, categories or an empty result.
  - `GearTile` — compact card: photo 4:3 (`GearPhoto`: initial on `colors.placeholder` without
    one), optional category label, name (semibold 14, always two lines tall), one
    `AvailabilityChip`, and an explicit pill button: outline «Afegir» (disabled with the reason as
    hint when occupied or without dates), ink «Treure» once picked. Picked → ink count badge on the
    photo, ink border with a 2 px mustard ring, and a compact − N + `GearStepper` in the chip's
    place when more than one unit is free. Tapping the card itself does nothing. Min 128 px wide
    (140 on phones: two per row). Every part has a fixed height, so all cards match.
  - `GearRow` — dense row of one fixed height (64 px; 92 on phones), one-line name over
    «Categoria · N al club · notes», the chip in a fixed 110 px column, and a fixed 220 px control
    column: «Afegir», or − N + and «Treure». On phones the chip (or the stepper) goes under the
    name and only the button stays on the right.
  - `AvailabilityChip` — with dates «3 lliures» (`success`) or «Ocupat» (`mustard`); before
    them today's «1 de 3» (outline). The full wording ("Del … al …: 2 de 3 disponibles",
    "Disponibles ara: 1 de 3") is its `accessibilityLabel`.
- `StatsStrip` — row of big numerals with mono labels, separated by ink rules. Only show
  stats we actually have; never render a placeholder dash. `md` (detail pages, part of the page
  top) is slim: 12 px vertical padding, values `clamp(24, 2.2vw, 34)`, 120 px min cells (3 per row
  on a phone), ~78 px tall on desktop. `lg` (season totals on `/sortides`): 22 px padding, values
  `clamp(40, 4vw, 64)`, 180 px cells. It is a full-bleed band, not a box: ink rules above and
  below, and rules only between cells (never at the row ends; wrapped rows get a rule between).
- `Card` — plain bordered panel (`radius.panel`, 1 px ink). Keep it minimal.
- `PhotoCard` — image card linking somewhere (archive grids, "more" rows): rounded photo (`radius.media`), optional
  badge and eyebrow, condensed title.
- `PageHero` / `PageHeader` — the top of every page, see "Page tops" below. `Scrim` is the dark
  gradient behind hero text (stops in `pageTop.heroScrim`).
- `EventCard` (`src/events/EventCard.tsx`) — event row (`list`, `home`, `compact`).
  `MonthGroups` groups rows under serif month headers.

### Detail pages (`src/ui/Detail.tsx`)

- `DetailBody` — main column + sticky aside on wide screens, stacked on phones.
- `Block` — numbered/labelled content section in the main column.
- `Aside` / `AsideSection` / `Fact` — right column panels and label/value rows.
- `PlaceFact` (`src/events/PlaceFact.tsx`) — a `Fact`-style place row: text, a small map when the
  place has a pin, and "Com arribar →" (directions to the pin, else a Google Maps search of the
  text). Labels: "On" (meetings/events), "Trobada" and "Destinació" (outings).
- `AddToCalendar` (`src/events/AddToCalendar.tsx`) — in the event aside, upcoming events only: a
  `radius.panel` group (like the WhatsApp group) with the mono label "Afegir al calendari" and two compact
  outline buttons side by side (wrapping on phones): "Google Calendar" (`googleCalendarUrl`, Google's
  keyless add-event template) and "Apple / Outlook (.ics)" (download, web only).
- `SubscribeCalendar` (`src/events/SubscribeCalendar.tsx`) — `/calendari` band "Subscriu-te / al calendari
  del club": Google Calendar add-by-URL (`cid`), `webcal://` for Apple and others, and the feed URL in an
  input-look box with "Copiar l'enllaç" (web). The feed is the public `calendar-feed` Edge Function; members and admins get their personal `/calendari-socis.ics?k=<token>` instead (every event), with a note that the link is personal.
- `EventPhoto` (`src/events/EventPhoto.tsx`) — the event's optional body photo (`events.photo_path`,
  private `event-photos` bucket, signed URL), inside the description block right under its text (alone
  in that place when there is no description), on every event page. Full column width, `radius.media`,
  at the photo's own proportions clamped to 4:5–2:1 (3:2 until it loads), alt "Foto de l'esdeveniment
  «títol»". No photo → nothing at all (no placeholder box). The event form shows it as a preview with
  "Canvia la foto" / "Treu la foto".
- `RouteSection` (`src/events/RouteSection.tsx`) — "(0n) Com arribar" block: the driving route
  from the meeting point pin to the destination pin on Google's keyless embed (on the crònica, the
  crònica's own place when it has a pin, else the outing's destination), and "Obre a Google Maps →"
  (directions between the two). Only with both pins (`hasRouteSection`): one pin is already the
  aside's mini map.
- `TrackSection` (`src/events/TrackSection.tsx`) — "(0n) Track" block, right after "Com arribar":
  every GPX track of the event (`event_tracks`, loaded by the page before rendering) on one map,
  each line in its own `trackColors` colour, fitted to all of them, with a legend row per track
  (a 24×4 swatch of its colour, the name in body semibold, its distance, and an underlined mono
  "Descarrega «nom»" link); else a Wikiloc link card (event track, else the crònica's link);
  never the place pins; hidden with nothing to show (`hasTrackSection`). The crònica shows the
  outing's tracks the same way. Each of the two blocks takes a number only when it renders.
- Sortida detail (`OutingDetail` in `src/events/EventLayouts.tsx`): "(0n) Itinerari" rows are a
  display-font time | body-text step between ink rules; "Què cal portar" is a CSS grid
  (`repeat(auto-fill, minmax(min(100%, 240px), 1fr))`, column gap 32) of square-check rows, one per
  gear line, catalog items localized. For members, a row whose catalog key is linked to
  a lendable item (`gear_items.catalog_key`) adds a `TextLink` "El club en presta · N disponibles"
  to `/material?item=…&from=…&to=…`. Facts (Trobada, Nivell, Transport, Guia, Socis, No socis) only
  when set.

### Forms

- `TrackField` (`src/events/TrackField.tsx`) — outings' "Track (Wikiloc o GPX)": the Wikiloc link,
  then one row per GPX track (a `TextField` "Nom del track N", compact outline ↑/↓ buttons and a
  ghost "Treu") and a compact outline "Afegeix un GPX" that picks one .gpx (≤ 2 MB) at a time.
  New files are uploaded after the event is saved (`saveTracks`).

- `TextField` — mono label above, paper-raised input, 1 px ink border, `radius.control` (8 px).
  Its `fieldInput` style is the shared input box (date/time triggers, `PickerPopover` fields).
- `SegmentedChoice` (`src/ui/Choice.tsx`) — pill radio group for filters and choices (44 px tall pills);
  `inline` puts the label on the same row; options may show a `count`; `hideLabel` keeps the label as the
  group's accessible name without drawing it (a yes/no question written above it in body text).
  `pillStyle(selected)` from the same file is that pill as one flat style object, for links
  that look like filter pills (e.g. the admin `AdminTabs`).
- `SubTabs` (`src/ui/SubTabs.tsx`) — a page's own section switcher, one level below `AdminTabs`
  and clearly secondary to its pills: no pill, just mono 12 px uppercase labels on a 1 px `hairline`
  rule, muted when idle, ink (`monoMedium`) with the header nav's 2 px mustard underline when active;
  44 px tall touch targets, `space.lg` between labels, wrapping onto a second row on phones.
  `role="tablist"`/`tab` with the selected state. A tab may carry a `badge` count that needs
  attention (a small `danger` pill with paper numerals) plus a spoken `badgeLabel`. The page keeps
  the choice in a search param (`router.setParams`) so reload and back keep it, and renders only the
  chosen section. Used by `/admin/material`. `variant="page"` is a page's main switch right under
  its title (member `/material`): a full-width bar on a 1 px ink rule, mono 13 px labels, 52 px
  tall targets with 14 px side padding (both labels fit one row on a 360 px phone), a 3 px mustard underline when active, and the badge as a
  mustard count pill (a plain count, not an alert).
- Catalogue parts (`src/ui/`), shared by the paged catalogues: `Pager` («‹ Anterior · 2 / 3 ·
  Següent ›», compact outline pills around a mono `page / count`, always drawn, ends disabled),
  `CategoryList` (a sidebar radio group of categories: one 40 px row each with its mono count,
  ink with paper text and a mustard count when selected; options read «Escalada, 9»),
  `StableHeight` (keeps the tallest height it has had as its min height until its `resetKey`
  changes) and `paging.ts` (`pageSize`, `pageOf`).
- `Toggle` — boolean switch.
- `MemberFormFields` / `MemberFormEditor` / `MemberFormSection` (`src/membership/`) — the club's
  membership form («Fitxa d'inscripció»): `TextField`s, a `DateField` for the birth date, yes/no
  questions as a body-text question over Sí/No pills (`hideLabel`; required ones start unanswered),
  the licence as two `SegmentedChoice`s (federation, then A–E with the total), and a `Card` with the
  amount in the display font and the payment instructions. Errors show under each field after the
  first send. Prices come only from `src/membership/licences.ts` (one catalogue per year).
  `MemberFormSection` is a paper `Card` ("Fitxa de soci 2027") on the profile and the admin member page:
  label/value rows, a gentle `Notice` when something is missing (never blocking), and the editor on demand.
  `compact` (the profile's Fitxa tab): no card, "Edita la fitxa" beside the title and the data as a
  two-column grid (`MemberFormSummary layout="grid"`: mono 10 px muted label over a semibold 15 px value,
  hairline under each; address and licence across), with the phone and email.
- Profile (`/profile`, `src/app/(private)/profile.tsx`, 720 px `Screen`) — a top strip (`ProfileTop`):
  64 px round photo with a mustard ✎ badge (pressing it changes the photo), the name as the page `Title`,
  role `Chip`s (`ink` Soci, `outline` Admin, `ink` Usuari) and, on the right (below on phones), the fee
  summary for socis (`FeeSummary`: `mustard` "Quota 2027 pendent" + accent "Pagar 110,90 €", `success`
  "pagada", `outline` "en tràmit") or the accent "Fer-me soci" for users. Then `SubTabs` (`?tab=`), only
  those that apply: Fitxa (socis: `MemberFormSection compact`; users: name + phone) · Quota (socis:
  `FeeCardView`; `?pagament=` opens it) · Avisos (push switch + admin notices in one card; only when there
  is something to switch) · Compte (photo, language, sign out as hairline rows). Name and phone are edited
  in one place. No Admin button (it is in the menu). The fee is loaded once (`useFee`) for both places.
- `DateField` (`src/ui/DateField.tsx`) — every date input. Never a text box for dates.
  `value`/`onChange` are a `'YYYY-MM-DD'` string (`''` = empty), so schemas and APIs keep
  their format. Props: `label`, `error`, `min`/`max` (days outside are disabled),
  `placeholder` (default "Tria una data"), `clearable` (adds "Esborrar" for optional fields).
  The field shows the day via Intl in the current language ("dg., 20 de des. 2026"), always
  built and formatted in UTC so it never shifts. Pressing it opens `Calendar`.
- `DateRangeField` (`src/ui/DateRangeField.tsx`) — a period (pickup/return) in one field, used on
  `/material`. `value`/`onChange` are `{ from, to }` (`'YYYY-MM-DD'`, `''` = empty); props `label`,
  `error`, `min`/`max`, `placeholder` (default "Tria les dates"). The field shows
  "dv., 25 de des. – dg., 27 de des. 2026" (the year once when both days share it; one day for a
  one-day period). It opens one `Calendar` in range mode with a mono hint above ("Tria el primer dia"
  / "Tria l'últim dia"): the first click sets the start (and clears the end), the second the end; a
  second click before the start moves the start instead, the same day twice is a one-day period.
  The second click closes it and calls `onChange`; closing after one click (Escape, backdrop,
  "Tancar") keeps the previous period. Start and end are ink with paper numerals, the days between
  on `colors.mustard`; all three are `selected` and their label gets "…, inici / dins / final del
  període" (so it is announced on web too).
 — month view: serif italic month title, round ← → buttons,
  Monday-first grid with `events.calendar.weekdays`, today on `paperRaised` with a
  `mustardText` numeral, selected day ink fill / paper text, disabled days at 30 % opacity.
  Opens on the selected month (else today's, via `useNow`, else `min`). Keyboard on web:
  arrows, Home/End, PageUp/PageDown move the focus (roving tab stop), Enter/space select,
  Escape closes. Each day has the full date as its accessibility label.
- `MaterialCalendar` (`src/material/MaterialCalendar.tsx`, admin `/admin/material`) — a display month
  view (not a field) with the `Calendar` look: under each numeral a 10 px mono units line ("3 u.")
  for the material out or reserved that day, on a `danger` pill with paper text when some units are
  overdue. Default selected day = today; the day's reservations are listed below
  ("Anna Sòcia · Piolet ×2 · recollit (fins al 20 de des.)", overdue ones marked). Logic in
  `src/material/calendar.ts`. Returned reservations of the month on screen (`past`, fetched per
  month by the page via `onMonthChange`) are history: from pickup to the Madrid day they came back,
  their units show on days with no open load as a muted count in a dashed `muted` pill ("2 u.",
  "…: 2 u. ja retornades" for screen readers), never in the open/overdue count, and the day list
  adds them below the open ones in muted text with an outline "Retornat" `Chip`.
- `/admin/treasury` (Tresoreria, `src/treasury/`) — one fiscal (calendar) year at a time, `?y=`, moved
  with outline compact ← → buttons around the year in the display font (no pill per year), plus an
  accent compact "Exportar PDF" (web). Sections (`SubTabs`, `?s=`): Resum (`resum`, default) and
  Moviments (`moviments`), Quotes (`quotes`: the fee checklist with the year's amount, i.e. the
  club quota; «Preus de les llicències <any>», a `tint` `radius.panel` box
  with one line per federation "FEEC: A 66,05 € · B …" and "Canvia els preus" opening ten
  `TextField`s, five per federation, wrapping on phones) and Llicències (`llicencies`: one row per soci between
  `hairline` rules with name, a `success`/`mustard` paid chip, the licence in mono and "80,90 € FEEC +
  30,00 € quota = 110,90 €", then a totals `Card` and "Exportar CSV"). Resum: a `StatsStrip md` (Saldo inicial · Ingressos · Despeses · Saldo
  actual, or Saldo final for past years); the first year's opening balance is edited in a `Card`,
  later years say "Ve del saldo final del 2025"; category rows between `hairline` rules (name and
  signed net, muted mono income/expense line); `MonthlyFlow`: one stacked row per month (mono month
  name, an ink income bar and a mustard expense bar on `placeholder` tracks, `radius.pill`, scaled
  to the busiest month, signed amounts in muted mono, the month-end balance on the right), so it
  fits 360 px without a table. Moviments: "+ Nou moviment", an inline `SegmentedChoice` filter
  (Tots/Ingressos/Despeses), rows newest first between `hairline` rules (mono date · category,
  signed amount in condensed 22, concept, event/notes muted, "Últim canvi: …", then ghost "Veure
  justificant", outline "Editar" and `danger` "Eliminar" with `confirm()`); editing replaces the
  row with the `MovementForm` `Card`. Member-fee lines are automatic (no actions). Amounts are
  formatted by `formatCents` ("1.234,56 €", "−1,50 €"). The PDF is a standalone print document
  (`reportHtml`) opened in a new tab, coloured from the tokens and using the page's @font-face rules.
- `/admin/material` sections (`SubTabs`, `?s=`): Calendari (`calendari`) · Reserves (`reserves`,
  the default: open reservations are what needs doing; the tab counts overdue returns) · Historial
  (`historial`) · Per material (`material`, `&item=<id>`) · Inventari (`inventari`). An unknown `s`
  falls back to Reserves. Page-level data (items, open reservations, the calendar month's returns)
  stays loaded across sections, so pickups/returns/cancellations still refresh everything.
- `/admin/meetings` ("Reunions", `src/app/admin/meetings.tsx`) — every meeting under serif italic year
  headings (newest first, 2 px ink rule), rows between `hairline` rules: mono date, title (link to the
  meeting), a status `Chip` (`outline` "Sense acta", `success` "Acta pujada · 15 des. 2026") and a `pill`
  "Pujar l'acta" / "Editar l'acta" (ink "Tancar" while open) that opens the meeting page's
  `MinutesSection` under the row. Meetings still to come show "Encara no s'ha fet" instead. The meeting
  page's `MinutesSection` adds a muted mono line "Acta actualitzada el …" (`events.minutes_updated_at`).
- `ReservationHistory` (`src/material/ReservationHistory.tsx`, "Historial de reserves" on
  `/admin/material`) — returned and cancelled reservations, newest first (pickup date), 20 at a time
  with an outline "Carregar més". One filter only: a "Cerca per material o persona" `TextField` with
  an outline "Cercar", matching item or member names, case- and accent-insensitive (`fold` /
  `matches` in `src/material/search.ts`; only members who ever reserved are matched, so the id list stays short). Rows between `hairline` rules: `MemberLine`,
  status `Chip`, "Corda · 2 u.", the period
  ("25 de des. → 27 de des. del 2026"), "Retornat el …" and the incident as an error `Notice`.
  The row is `ReservationRow` and the paging `useReservationPages`, both exported for reuse. Status
  chips: `mustard` Reservada, `ink` Recollida, `success` Retornat, `outline` Cancel·lada; with
  `today`, an open reservation past its return date adds an error `Notice` "Vençuda".
- `ItemReservations` (`src/material/ItemReservations.tsx`, "Per material" on `/admin/material`) —
  every reservation of one item, open and past, newest first (`listItemReservations`), 20 at a time
  with "Carregar més", in `ReservationRow`s (so the incident stands out): who had the helmet before
  it came back cracked. The item is picked by typing in "Cerca un article" (accent-insensitive): at
  most seven matching items appear as `SegmentedChoice` pills (archived ones as "Casc (arxivat)"),
  the chosen one stays as the first, selected pill; the choice goes to `?item=`.
- **Filter rule (admin):** no section shows more than ~7 pills. With a long list (the inventory has
  dozens of items) filter with one search box, or type-ahead suggestions capped at seven, never a
  pill per item.
- `AdminInventory` + `AdminItemCard` (`src/material/`, "Inventari" on `/admin/material`) — the
  items as small cards (`smallCardStyle`, `gridColumns` /
  `rowsOf`, min 150 px: 4 per row in the 720 px column, 2 on phones): photo or initial, name,
  category, an outline "Arxivat" chip when archived (card at 75 % opacity), bold "Stock" over a
  "1 de 3" chip (units at the Masia now = total minus picked-up units; `success` above 0, `mustard`
  at 0), then one `pill` "Editar" (ink while its panel is open) and a ghost compact "Veure
  reserves" (opens "Per material" with the item). "Editar" opens one `radius.card` panel under the
  card's row (as the catalogue's reserve panel) with the item form, who has it (`ItemHolders`) and
  "Arxivar" / "Recuperar"; an archived item's panel adds a `danger` "Eliminar definitivament"
  (browser `confirm` naming how many past reservations go with it; refused with a `Notice` while it
  has open reservations). "+ Nou article" opens the same panel above the grid. Archived items are
  hidden until the "Mostrar arxivats" `Toggle`.
- `TimeField` (`src/ui/TimeField.tsx`) — `'HH:MM'` (24 h). Quick picker: hour grid 00–23, then
  minutes in quarter-hour steps (00, 15, 30, 45) (picking the minute closes it; an off-step minute like 08:07 is
  kept when only the hour changes).
- Pickers open in `PickerPopover` (`src/ui/PickerPopover.tsx`): a popover anchored under the
  field on wide web (measured on open, flips above when there is no room; `radius.panel`), a bottom
  sheet over `colors.scrim` on phones and native (top corners `radius.panel`). Backdrop, Escape and "Tancar" close it; focus returns
  to the field.
- Ranges (pickup/return, start/end): prefer one `DateRangeField` (as on `/material`). Where two
  `DateField`s remain (e.g. the event form), the end field gets `min` = start, and
  choosing a start after the current end clears the end.
- `CheckChip` (`src/ui/CheckChip.tsx`) — multi-select pill with the design's 14 px square check
  (ink fill when checked); with `onRemove` it is a removable chip ("×") for custom items. Used by
  `GearPicker` ("Què cal portar": catalog in `src/events/gearCatalog.ts`, stored as `@key` lines).
- `PlaceField` (`src/ui/PlaceField.tsx`) — a place: `TextField` + optional muted `hint` line +
  "Marcar al mapa" (outline, compact) which opens `PlacePicker` (bottom sheet on phones, centred
  panel on wide screens) to search (Nominatim, on submit only) and tap the map to drop the pin;
  "Fet" saves, "Treure el punt" clears. Value `{ text, lat, lng }` (`lat`/`lng` null = no pin).
  Where maps are not supported (native for now) it is a plain text field. In the event form use
  `PlaceFormField` (`src/events/`), which binds the text and its lat/lng pair to react-hook-form.

### Maps (`src/ui/map/`)

- `GoogleMapEmbed` — every read-only map (home "On som", the event aside `PlaceFact`, the
  "Com arribar" route). Web (`GoogleMapEmbed.web.tsx`): an `<iframe>` to Google's free, keyless
  embed (`maps.google.com/maps?q=…&output=embed`, built by `googleEmbedUrl` in `googleEmbed.ts`):
  a pin (`q=lat,lng`), a place by name when there is no pin (`q=<text>`), or a route between the
  meeting point and the destination (`saddr`/`daddr`). `hl` follows the UI language. The iframe
  is created only after hydration (placeholder box before), `loading="lazy"`, with a `title`.
  Native (`GoogleMapEmbed.tsx`): renders nothing, `EMBED_SUPPORTED` is false.
- `MapView` — the interactive map, used where the free embed can't do the job: the pin picker
  (`PlacePicker`/`PlaceField`) and drawing the GPX track lines (`TrackSection`). Web
  (`MapView.web.tsx`) picks the provider: the official Google Maps JavaScript API
  (`GoogleMapView.web.tsx`, `@googlemaps/js-api-loader`, helpers in `googleMap.ts`) when
  `EXPO_PUBLIC_GOOGLE_MAPS_KEY` is set (`env.googleMapsKey`); Leaflet + OpenStreetMap
  (`LeafletMapView.web.tsx`) when there is no key, or as soon as the Google script fails to load
  or Google rejects the key (`gm_authFailure`), for that map and every later one on the page.
  Both load their JS lazily in an effect (never during the pre-render) and render the same
  placeholder box first. Google loads once per page in the UI language of the first map. In the
  picker a click drops the pin and the Google pin can also be dragged. Native (`MapView.tsx`):
  renders nothing and `MAP_SUPPORTED` is false. Props: `pin`, `pins`, `line` (ink), `lines` (several
  `{ points, color }` lines, each with a small start dot; the view fits them all), `center`, `zoom`,
  `onPress`, `style`, plus `markers` (tappable pins with a `tone` and an accessible `label`),
  `onMarkerPress(index)` and `maxZoom` (zoom of a lone pin / closest fit). Tests mock this module (or the Google loader); only `LeafletMapView`
  imports `leaflet`.
- Look: rounded `radius.media` box on the placeholder tint, `overflow: 'hidden'`; aside, track and
  places maps add a 1 px ink border. Pins (Google and Leaflet) are mustard dots with an ink ring
  (an `upcoming` marker is a paper dot with the same ring),
  routes an ink line; keep the provider attribution visible. Default view: Masia de la Guineueta
  (41.441, 2.170), zoom 13. Pages scroll past maps (Leaflet scroll-wheel zoom off and, on phones, no one-finger drag on read-only maps; Google
  `gestureHandling: 'cooperative'`); the Google picker (in its modal) is `'greedy'`.
- `PlacesMap` (`src/sortides/PlacesMap.tsx`, "On hem estat i on anirem" on `/sortides`, under the
  totals strip): one pin per place outings went (destination pin, else location; outings within
  250 m merge; grouping in `src/sortides/places.ts`), mustard = done, paper = upcoming only, with a
  circle-swatch legend ("Fetes" / "Properes"). Tapping a pin opens a `radius.panel` card under the
  map (not a map popup, so it reads the same at 390 px and with either provider): place name,
  dates and outing titles linking to the crònica (`/sortides/<id>`) or the outing (`/events/<id>`).
  Map height `clamp(320, 40vw, 520)`, `gestureHandling: 'cooperative'`. Hidden with no pins.
- Services, within their policies: Google's keyless embed and Maps links, the Google Maps
  JavaScript API with a referrer-restricted key (optional), OSM tiles, Nominatim (≤ 1 request/s,
  explicit search, UI language, no personal data).

### Site chrome (`src/public/`)

- `SiteHeader` / `PublicHeader` — paper header, logo + wordmark, nav with mustard underline
  on the active page, language radios, account (Entrar, or a 36 px round avatar with a 44 px touch
  target, once signed in: photo, or initials in paper on ink) and CTA. The avatar opens a menu (one
  `radius.panel` box, at least 200 px wide and as wide as its longest item, 44 px rows, never wrapped
  text) on mouse hover or on tap; a touch never opens it by hover. The header band sits above the page
  (`zIndex`), so the menu always paints over it. Routes get it via `headerOptionsFor` in
  `src/app/_layout.tsx`. Nav items come from `navItems(role, t, withAnchors)`: add new sections there.
  - What sits in the bar at each width comes from the pure `headerLayout(width, signedIn)`
    (`src/public/headerLayout.ts`, unit-tested). From `HEADER_ONE_ROW` (1180) the links are in the bar
    (desktop, unchanged). Below it the bar is always **one row** of the same height for every role
    (~61 px on phones): logo, language switch, avatar and/or CTA, and a 44 px menu button (three ink
    bars in a `radius.control` box, "Obrir el menú" / "Tancar el menú", `expanded` state).
  - The menu button opens a panel in a `Modal` (so it behaves the same in the Stack header and in the
    home page's sticky header): it drops from the top edge over `colors.scrim`, rounds only its bottom
    corners (`radius.panel`), repeats the logo with a × close button where the menu button was, and
    lists every nav item (home anchors included) as 52 px rows split by `hairline`, the current page
    marked with a 3 px mustard bar. Anything the bar had no room for follows as full-width buttons
    (Entrar on phones; the signed-in CTA below 420 px). A press on a link, the backdrop, Escape or a
    route change closes it.
  - Phones (under 600 px) drop the wordmark text (the logo keeps the "CAM 9 Barris" name) and show the
    join CTA with its short wording (`public.ctaJoinShort`: "Fes-te soci"), so the bar fits at 360 px in
    both languages.
- `SiteFooter` — ink footer, identical on every page (home included): logo + club name, Club
  links (home anchors are `/#id`, so they work from any page), location + map + Instagram, and a
  bottom bar with the club name and Privacitat. Below 640 px: tighter spacing and the two link columns side by side. No variants.
- `Logo` — `assets/logo.png`; `onDark` tints it paper.
- Photos: only `public/seed/*`, `public/activities/*` and uploaded covers/report photos.
  Named photos live in `src/public/sitePhotos.ts`. No stock images.

### Botiga (`src/shop/`)

- `ProductPhoto` — a product photo, contained (never cropped) on `productBg`.
- The Botiga is laid out like /material (`src/shop/ShopFrame.tsx`): the page column (1320), the
  page tabs «Productes · Carret N · Comandes» (`SubTabs` `page`), and from 1100 px «La teva comanda»
  (`OrderPanel`, sticky, 300 px) on the right; narrower screens get `OrderBar` pinned to the bottom
  («2 articles · 16,00 € · Comprar», ink). The panel lists each line (44 px photo, name, «variant ·
  2 × 35,00 €», line total, compact − N +; − at one takes the line out), the total and «Comprar ·
  total» (to /botiga/carret). Adding on a Botiga page never opens the drawer: the panel and the bar
  change in place.
- `ShopCard` — the listing's compact card (four a row at 1440, two on phones, paged by about 8 with
  `Pager` and `StableHeight`): square photo and name are links to the product; under «Tot» the
  category in mono caps; `Price`; a mono hint of the variants («3 colors · XS–XL»); then «Triar»
  (an outline pill link to the product) when it has options, else «Afegir», then − N + in the hint's
  place and a primary «Treure». The buttons wait while a change is on its way.
- `CategoryChips` — the category filter on narrow screens (`CategoryList` in the sidebar from 900
  px, with search above it): «Tot» plus one pill per category with products on sale, each with its
  count («Roba 4»). One row that scrolls sideways on phones; pills 44 px tall, 1.5 px ink border,
  `bodySemiBold` 15 (14 compact) label and a `monoMedium` 11 muted count; selected = ink fill, paper
  label, mustard count. A radio group; the choice lives in `/botiga?cat=<slug>`.
- Admin › Botiga › Productes starts with `AdminCategories` (rows: condensed name, muted «es name ·
  N productes», compact outline ↑ / ↓ / Editar, ghost Esborrar with a confirm; «+ Nova categoria»).
  The product form picks its category with a `SegmentedChoice` («Sense categoria» + the categories).
- `Swatch` — colour dot; a bicolour product (`panel`) shows its second tone in the lower-right half.
- `StatusChip` / `OrderProgress` — an order's status (Pagada mustard, Encarregada outline, Llesta ink,
  Recollida success) and its four-step bar.
- `CartButton` (header, signed in only: trolley glyph + count badge, 44 px) and `CartDrawerHost` —
  the mini-cart that slides in from the right (max 420 px): lines, total, «Pagar», «Seguir comprant».
  The header button opens it. Word: «carret» / «carrito».
- `LoginGate` — the «Entra per comprar» box visitors get on «Afegir».
- Routes: `/botiga` (catalogue, `EditablePageHeader` `botiga/capcalera`), `/botiga/<slug>` («‹ Botiga»,
  gallery beside the options and «Afegir a la comanda», with «La teva comanda»), `/botiga/carret` (title
  «Carret», big rows with a 96 px photo, sticky «Resum» with «Pagar · total»), `/botiga/comanda/<id>` (order progress),
  `/profile/comandes` («Les meves comandes»), `/admin/botiga` (Comandes / Productes / Recollida; Recollida also holds «Despeses de gestió de la Botiga», the
  `tint` `radius.panel` handling fee box).

## Page tops (global rule)

**Every page top uses `PageHero` or `PageHeader` (`src/ui/PageTop.tsx`); their sizes come from
`pageTop` in `src/theme/tokens.ts`.** Change a token there and every page follows. No page sets its
own hero height, top padding or headline size.

- `PageHero` — photo top of the home, event pages (outings and meetings/events) and crònica pages.
  Two variants, all sizes in `pageTop`:
  - `variant="home"` (home only): min height `clamp(420, 50vh, 560)` of the window height
    (`pageTop.heroMinHeight`): about half a 900 px desktop window, never full screen; on a 390×844
    phone the next band peeks in. Paddings `heroPadTop` / `heroPadBottom`, row gap `heroGap`,
    headline `hero` (`clamp(52, 8vw, 120)`).
  - `variant="detail"` (the default: `/events/[id]`, `/sortides/[id]`): compact, `pageTop.detail`.
    Min height `clamp(240, 30vh, 300)`, paddings `clamp(14, 1.4vw, 20)` / `clamp(20, 2vw, 28)`, row
    gap `clamp(10, 0.9vw, 14)`, band gap (no photo) `clamp(20, 2vw, 28)`. Headline `detail`
    (`clamp(34, 4.2vw, 60)`, serif line `clamp(30, 3.6vw, 52)`); a title line longer than
    `longTitle` (28) characters steps down to `detailLong` (`clamp(30, 3.6vw, 52)` / `clamp(28,
    3.1vw, 46)`) so it fits in 1–2 lines. Measured: ~270 px at 1440×900 and ~250 px at 390×844, so
    hero + stats strip stay ≈ 350 px on desktop and the first content line shows on a phone.
    Pictures beside the text (meeting/event posters) are `heroMediaHeight` `clamp(160, 16vw, 240)`.

  It is a min height with the content in flow, so long titles grow the hero instead of clipping.
  Scrim `heroScrim`. Slots:
  `top` (back link + place), `eyebrow` (chips / mono label), `title`, `children` (intro, CTAs, date
  line), `aside` (date tab or big date: beside the text on wide screens, below it on phones) and
  `decoration` (the home's rotated logo, absolutely positioned). No photo → ink band with the same
  slots and no min height. Meetings/events put their cover photo behind the hero and the mustard
  date tab in `aside`; without a cover, the logo and the outlined big date.
- `PageHeader` — title-only top of list and text pages (`/sortides`, `/calendari`,
  `/esdeveniments`, `/privacitat`): optional mono eyebrow, `page` headline, optional `action` on the
  right (wraps under on phones), paddings `headerPadTop` / `headerPadBottom`, `maxWidth` for text
  columns. One view, so a sticky filter bar can follow it (`stickyHeaderIndices`, wide screens only).
- `/calendari` month grid: under 640 px (`MONTH_DOTS_BELOW`) the ~45 px cells show an 8 px dot per
  event (up to three, in the event's chip colours) instead of titles, which stay in the day list below;
  the month title steps down to 26 px and the arrows to 44 px so "Desembre del 2026" fits. The selected
  day's 2 px frame is drawn inside the cell, so selecting a day never moves the grid's rules.
- Section pages (`/material`, `/botiga` and their sub-pages `/botiga/carret`, `/botiga/<slug>`) use
  `EditablePageHeader` (`<page>/capcalera`) with the page tabs (`SubTabs variant="page"`) below it.
- Form, account and admin pages (`Screen` + `Title`: `/admin/*`, profile, editors) keep their compact
  title inside the column; they have no band.

## Editable sections (`src/sections/`)

Admins edit the wrapper of page sections straight on the site (no PR). Every editable section
shares one skeleton: per language (ca, es) a **label** (eyebrow), **title**, **accent** (the serif
second line) and **text** (paragraphs split by a blank line); **layout** 1 or 2 columns (2 = text +
the section's photos); **background** `paper` / `ink` / `mustard` / `photo` (only these four; `photo`
= the first photo behind the band at its focal point under the `sections.photoScrim` ink scrim,
`ink` when there is no photo); up to **3 photos**, each with a focal point (`FocusPicker`).

- Data: `page_sections` (one row per edited section, keyed `"<page>/<section>"`). No row = the page
  as it ships. A missing text key or a null `cols`/`bg`/`photos` keeps the default; `""` hides that
  field. Saving stores only what differs from the defaults; "Tornar a l'original" deletes the row.
- Registry (`src/sections/registry.ts`): each address with its defaults (i18n keys, cols, bg, photos)
  mirroring what the page renders today. New sections need no migration.
- `EditableSection address=… last?` renders `children(content)`; build the band with `SectionBand`
  (background, photo + scrim, `rule` + `above`: the content-width rule is drawn only between two
  paper sections, `ruleAfter`; pass `above` = the background of the section right above, read with
  `useSectionContent(address).bg`, so a paper section never gets a rule stuck to an ink, photo or
  mustard band; every `SectionBand` with `rule` passes it. The home page's head rules
  (`calendar-preview-rule`, «On som») sit inside the section's top padding, not on its edge, so they
  stay), `SectionLabel`, `SectionHeadline` (nothing when
  title and accent are both empty; an empty title leaves only the serif line), `SectionParagraphs`,
  `SectionPhotos` (photo column) and `DataPanel` (automatic data such as event rows sits on a paper
  panel when the band is ink/photo). Buttons on the band take `buttonsFor(tone)`; text colours
  `textColor(tone)`. Page tops use `PageHero` (which takes a `tone` for paper/mustard bands).
- Automatic data (calendar rows, archives, maps, the Instagram tiles, CTAs) never becomes editable:
  only the wrapper is.
- Footer rule: the last section passes `last`; if an admin makes it ink or photo, a paper gap
  (`sections.footerGap`) keeps it off the ink footer.
- Loading: the static HTML ships the defaults; after hydration (`afterHydration`) the rows come from
  the localStorage cache (`cam9b.sections`), then the table; a block whose content changes fades in
  (240 ms) instead of jumping.
- Edit mode (admins only): a mustard bar (`EditBar`) toggles it. The root layout draws it once
  (`EditingFrame`), above the site header on every page (home included), only on pages with editable
  sections; visitors get nothing. Each section gets a dashed mustard frame (ink on mustard bands) and,
  in a paper strip of its own above the section (never over its content: the hero logo, a header),
  its name and the EDITAR button. The side drawer (`SectionDrawer`, `sections.drawerWidth` 460 px,
  full width on phones, only its free corners rounded) has CA/ES texts with counters and limits
  (`LIMITS`), Disposició, Fons, Fotos (the `FocusPicker` with section wording via `labels`: «Com a
  fons» / «Al costat del text»), Desar and Tornar a l'original, and the page previews every change
  live. From `sections.drawerPushFrom` (1024 px) the drawer pushes the page aside instead of covering
  it: `useViewportWidth`/`useWide` return the width left (`drawerInset`), so the page reflows and the
  edited section is scrolled back into view. Closing discards.

## Page patterns

- **Archive / list page** (`/sortides`, `/esdeveniments`, `/calendari`): `Page` → `PageHeader`
  (eyebrow + title + optional action) → optional `StatsStrip` → filters
  (`SegmentedChoice inline`) → rows (`EventCard`/`MonthGroups`) or a `PhotoCard` grid →
  ink band linking related archives.
- **Detail page** (`/events/[id]`, `/sortides/[id]`): `PageHero` (photo or ink band) with chips
  → `StatsStrip` of known facts → `DetailBody` with `Block`s and an
  `Aside` (date, time, places, facts, actions; no sign-ups: attendance is handled in WhatsApp) → "more" row of `PhotoCard`s or compact `EventCard`s.
- **Form / account page** (auth, profile, membership, admin, editors): `Screen` (use `card`
  for single-purpose auth forms) → `MonoLabel` + `Headline size="small"` or `Title` →
  `TextField`s, `SegmentedChoice`, `Button`s → `TextLink`s for secondary routes.
- **Home bands**: alternate paper, ink and mustard sections; each opens with an eyebrow and a
  two-line `Headline` sized `section` or `band`.

## Copy

All UI strings go through i18next with keys in **both** `src/i18n/ca.json` and
`src/i18n/es.json`. Hide sections whose data we don't have rather than showing filler.
