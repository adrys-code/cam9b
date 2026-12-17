---
name: cam9b-page-consistency
description: Use before building, redesigning or reviewing ANY page or route in the cam9b app (src/app/**), including mockups for it. The owner requires every page to look and behave the same: standard page top, editable header for section pages, page tabs below it, same layout family. Run its checklist before opening a PR that adds or changes a screen.
---

# CAM 9B: every page looks the same

The owner has asked for this many times: **homogeneity across all pages**. A page that ships without the
standard top, without its editable header or with its own one-off layout is a bug, even if the feature
works. Read `docs/DESIGN.md` («Page tops», «Editable sections», «Page patterns») and apply the rules
below. If a design (or a mockup the owner approved) seems to drop one of them, keep the rule and say so.

## Rules

1. **Page top.** Every page starts with the standard top from `src/ui/PageTop.tsx`:
   - Section pages (`/qui-som`, `/calendari`, `/sortides`, `/esdeveniments`, `/material`, `/botiga`, and
     any new top-level page): `EditablePageHeader address="<page>/capcalera"`, registered in
     `src/sections/registry.ts` with ca/es defaults, so admins get the edit bar and can change label,
     title, accent, intro, background and photo. A new section page = a new `<page>/capcalera` entry.
   - **Sub-pages of a section reuse that section's header** (same address) and its tabs: e.g.
     `/botiga/carret` and `/botiga/<slug>` show `botiga/capcalera` + the Botiga tabs. Never a bare
     title, never no header.
   - Detail pages (`/sortides/[id]`, `/events/[id]`): `PageHero variant="detail"`.
   - Form/account/admin pages: the `Screen` + title pattern from DESIGN.md, consistent with each other.
2. **Tabs go below the header**, full width: `SubTabs variant="page"` (as in Material and Botiga), not
   beside the title. A tab must never lead to a page that lacks the same header/tabs (no dead ends):
   if a destination belongs elsewhere (e.g. orders → profile «Comandes» tab), move it there.
3. **Same layout family for the same kind of page.** Catalogue pages (Material, Botiga) share: sticky
   left sidebar (dates/search/categories with counts), centre grid or list with pagination and a fixed
   min-height (the footer must not jump when filters change), sticky right panel («La teva reserva» /
   «La teva comanda») with − N + and a bin per line, and a bottom bar on narrow screens. Change one,
   change the other.
4. **Same controls everywhere.** Reuse the shared components (`GearStepper`, `RemoveLineButton`,
   `SubTabs`, `Button`, `Chip`, `PageHeader`…) instead of new look-alikes. Explicit buttons
   («Afegir»/«Treure», «Triar»); a card body is not a hidden add button.
5. **Header nav** marks the current page with the mustard underline, anchors included (`navActive`).
6. **Copy** in ca and es; never name payment providers.

## Checklist before a PR that touches a screen

- [ ] The page has the standard top for its kind (rule 1); section pages and their sub-pages render
      `section:<page>/capcalera` (assert it in the screen test).
- [ ] Tabs, if any, are `SubTabs variant="page"` under the header, and every tab destination has the
      same header + tabs.
- [ ] Compared side by side with its sibling pages (Material ↔ Botiga, list ↔ list, detail ↔ detail)
      at 1440 px and 390 px: same widths, paddings, sidebar/panel, pagination, bottom bar.
- [ ] Admin in edit mode sees the edit bar and one «Editar» on the header; members/visitors don't.
- [ ] Nav underline correct on this page.

Quick audit of pages without the editable header:

```bash
for f in $(find src/app -name '*.tsx' ! -name '_layout.tsx' ! -path '*__tests__*'); do
  grep -qE 'EditablePageHeader|PageHero|ShopPage top=' "$f" || echo "no standard top: $f"
done
```

The grep only looks at the route file: routes that hand the whole screen to a component (e.g.
`/botiga/[slug]` → `ProductDetail`, `/sortides/[id]` → the detail screen) show up too, so check that
component. Every page listed must either have the standard top (in the route or its component) or be a
form/account/admin/auth page that follows the form pattern; say which in the PR body.
