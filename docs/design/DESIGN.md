# OpenBoard design system

OpenBoard is a tool for collecting and arranging visual references, so the interface stays out of the images' way. It uses one quiet neutral palette, one off-black primary, one pastel for tags, pastel state colours only where they carry meaning, and floating controls that sit over the work instead of boxing it in.

Files in this folder:

| File | What it is |
|---|---|
| `DESIGN.md` | This document: principles, tokens, components, rules |
| `design-tokens.json` | Every token as data (colours for light and dark, type, radius, elevation, motion) |
| `styleguide.html` | A standalone visual style guide. Open it in a browser to see swatches, type, buttons and pills |
| `../screenshots/` | The app in light and dark, on desktop and phone |

The source of truth is `src/styles.css` (the `:root` block and its `prefers-color-scheme: dark` twin). If you change a token there, update `design-tokens.json` and this file.

## Principles

1. **Images first.** Chrome is neutral and low-contrast so references keep their own colour. Controls float over content instead of sitting in bands.
2. **One primary.** The only "brand" colour is off-black (`#18181a`), which flips to off-white (`#ededec`) in dark mode. It marks the primary action, the active view and selection.
3. **Colour means something.** One pastel marks tags; pastel states mark error, delete, success and warning. Nothing else is coloured. Tags are told apart by name, not colour.
4. **Quiet until touched.** Secondary actions (rename, delete, add child) appear on hover or focus; hints use the muted tone.
5. **Every state designed.** Loading shows skeletons, empty states offer a next step, errors name the fix, and disabled and focused controls look different from idle ones.

## Colour

### Neutrals and primary

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f6f6f5` | `#121213` | App background, canvas |
| `--panel` | `#fbfbfa` | `#18181a` | Sidebar, top bar, detail panel, cards |
| `--raised` | `#fefefe` | `#212123` | Inputs, floating pills, popovers |
| `--hover` | `#efefed` | `#26262a` | Hover fill, image placeholders |
| `--press` | `#e7e7e4` | `#2e2e32` | Pressed fill |
| `--line` | `#e7e7e4` | `#2a2a2e` | 1px borders and dividers |
| `--line-strong` | `#cfcfcb` | `#444449` | Focused inputs, dashed outlines, edges |
| `--text` | `#18181a` | `#ededec` | Primary text |
| `--text-2` | `#48484c` | `#c4c4c6` | Secondary text, row labels |
| `--muted` | `#707075` | `#96969b` | Hints, counts, captions |
| `--accent` | `#18181a` | `#ededec` | The one primary: main buttons, active segment, selection |
| `--accent-ink` | `#fafaf9` | `#18181a` | Text on `--accent` |
| `--accent-soft` | 7% off-black | 9% off-white | Active sidebar row, filter pills, drop targets |

### States (pastel)

| State | Text, light | Background, light | Text, dark | Background, dark |
|---|---|---|---|---|
| Danger / delete | `#9a3a30` | `#fbe6e3` | `#f0a69c` | 13% `#f0a69c` |
| Success | `#2f6a40` | `#e3f2e7` | `#a3d8b0` | 12% `#a3d8b0` |
| Warning | `#7f5d1c` | `#f9efd9` | `#e9cb8e` | 12% `#e9cb8e` |

### Tag colour

Every tag uses one colour, `--tag` (`#a3c3ea`, sky), in both themes. Tags don't have their own colours and there is nothing to pick or cycle: a tag is told apart by its name. To restyle all tags, change `--tag` in `src/styles.css`.

| Use | Value |
|---|---|
| Dot (sidebar, tiles, canvas, pickers, filter pills) | `--tag`, with a 1px inner ring so it reads on near-white |
| Chip fill | 32% `--tag` |
| Partial chip ("only some selected images") | 1px outline, 80% `--tag` + 10% `--text` |
| Mind-map tag node | border 50% `--tag`, hover fill 10% `--tag` |

Sky was picked because it sits apart from the state colours (rose is danger, sage success, butter warning), so a tag never reads as a status.

### Contrast (WCAG 2.x)

| Pair | Light | Dark |
|---|---|---|
| Text on background | 16.4:1 | 16.0:1 |
| Secondary text on background | 8.4:1 | 10.8:1 |
| Muted on panel | 4.8:1 | 6.0:1 |
| Primary button text on primary | 17.0:1 | 15.1:1 |
| Danger text on its tint (light) / on panel (dark) | 5.8:1 | 9.0:1 |
| Success text on its tint (light) / on panel (dark) | 5.6:1 | 11.0:1 |

All text pairs pass AA (4.5:1). Focus rings are 2px of `--accent`.

## Typography

- **Typeface:** Geist (variable), self-hosted through `@fontsource-variable/geist`, so there are no requests to font CDNs. Fallback is `ui-sans-serif, system-ui`.
- **Base:** 13px / 1.45, weight 400, with `ss01` and `cv11` features on. Counts and sizes use tabular numerals.
- **Scale:**

| Role | Size | Weight |
|---|---|---|
| Caption, help, counts | 11–12px | 400 |
| Field label | 12px | 500 |
| Body, controls | 13px | 400 / 500 |
| Section and pill titles | 14px | 600 |
| Dialog title | 16px | 600 |
| Empty-state title | 15–18px | 600 |

- **Copy:** sentence case, plain verbs, controls name their action ("Add image", "Make canvas", "Move to trash"). No em or en dashes in UI text. Errors say what happened and how to fix it.

## Shape, space and elevation

- **Radius:** 6px for controls (buttons, inputs), 10px for surfaces (tiles, cards, popovers, dialogs). Pills (999px) are only used for chips, the floating view dock, the bottom-right action pill and mind-map tag nodes.
- **Spacing:** 4px base. Groups are tight (4–8px) and separated generously (16–28px). Page padding is 16px (10px on phones).
- **Elevation:** declared once per element. In-layout surfaces (sidebar, cards, rows) use a 1px `--line` border. Floating surfaces (view dock, action pill, popovers, toasts, dialogs) use `--shadow-float` and no border. Canvas images use `--shadow-image`.
- **Frosted pills:** the floating view dock is 84% `--raised` with a 14px backdrop blur, so it stays legible over images. It falls back to solid under `prefers-reduced-transparency`.

## Motion

- **Easing:** `cubic-bezier(0.16, 1, 0.3, 1)` (exponential ease-out) everywhere.
- **Durations:** 100–160ms for hover, press and popover fade; 200–240ms for the dialog rise, panel slide and toast.
- **Grid:** tiles are animated with Motion springs (`stiffness 620, damping 50, mass 0.55`). Tile width follows the size slider pixel by pixel, and the gap scales with it (5.5% of tile size, clamped to 8–22px). When the column count changes, tiles glide to their new places.
- **Reduced motion:** all animation collapses to about 1ms under `prefers-reduced-motion`, and the springs honour it via `MotionConfig reducedMotion="user"`.

## Iconography

Phosphor icons only (`@phosphor-icons/react`): regular weight, fill for active states, 12–18px. No text glyphs or emoji stand in for icons.

## Layout

```
┌ sidebar ─────┬ top bar: [search………………]                    [sort] [filter] ┐
│ Add images   │ ( All images · 12 ) (Grid|Canvas|Mind map) (Make canvas) ← floating │
│ All images   │                                                              │
│ Untagged     │      grid / canvas / mind map (content scrolls under pills)  │
│ Folders ›    │                                                              │
│ Tags ›       │                                        ( ▭─●── | Add images )│
└──────────────┴──────────────────────────────────────────────────────────────┘
```

- **Sidebar:** navigation. The Folders and Tags headings open library pages; rows show counts, and a small canvas mark when the section has its own canvas.
- **Top bar:** search on the left; sort and filter on the right.
- **View dock** (floating, one row): title pill on the left (breadcrumb, count, rename/delete), Grid / Canvas / Mind map centred, and the canvas action on the right (Make canvas or Reset canvas).
- **Action pill** (floating, bottom right, every page): tile-size slider in grid views, and Add images.
- **Detail panel** (right) appears when images are selected.
- **Narrow screens:** the sidebar becomes a drawer and the detail panel a sheet; the pills drop their labels and keep their icons.

## Components

| Component | Notes |
|---|---|
| Title pill, view dock, canvas action | `src/components/ViewDock.jsx`, `PageHeader.jsx` |
| Masonry grid | `src/views/GridView.jsx`: shortest-column packing, virtualised, spring-animated slots |
| Canvas | `src/views/CanvasView.jsx`: pan/zoom, resize handle, floating selection bar (`CanvasBar.jsx`), right-click menu |
| Mind map | `src/views/MindMapView.jsx` (React Flow + d3-hierarchy), lazy-loaded |
| Library pages | `src/views/LibraryView.jsx`: 2x2 cover collages for folders and tags |
| Upload page and card | `UploadView.jsx`, `UploadCard.jsx`: nothing is saved until "Add image", and closing asks before discarding |
| Pickers | `TagPicker.jsx` (combobox), `FolderPicker.jsx` (Recent, New folder, All folders) |
| Sort and filter | `SortFilter.jsx` |
| Chips | Tag chips are tinted with `--tag` (32%). Outlined chips mean "only some selected images have this" |

## Accessibility

- Labels sit above inputs, never as placeholders. Help and error text sit below.
- Keyboard: `1` `2` `3` switch views, `/` focuses search, `Esc` clears or closes, `⌘A` selects all, `⌘C` copies an image, `⌘V` pastes images. Tag rows support Enter, F2, and ← / → to fold.
- Dialogs trap focus and return it on close; menus support arrow keys.
- Visible 2px focus rings, AA contrast throughout, and reduced motion and reduced transparency are respected.
