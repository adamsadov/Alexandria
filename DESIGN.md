# Alexandria design

The look of Alexandria: deep library green on parchment, set in a book face. It started on the landing page (`frontend/src/components/landing`) and is the palette for the rest of the app as it's rebuilt.

**Where it lives:**
- **Colours and fonts as CSS variables:** `frontend/src/styles/alexandria-palette.css`. `app/globals.css` loads it on every page.
- **Tailwind:** `bg-ax-paper`, `text-ax-ink`, `border-ax-line`, `bg-ax-accent`, `text-ax-accent-ink`, `bg-ax-deep`, `font-display`, `font-text`, and so on.
- **The fonts:** loaded in `app/layout.tsx` with `next/font`.

**Status:** the existing pages still use the older amber palette (`--background`, `--primary` and Tailwind `amber-*` classes). Move each page to these colours when it's rebuilt, then delete the amber variables once nothing uses them.

## Colours

### Paper: the default page
| Token | Hex | Use |
|---|---|---|
| `--ax-paper` | `#f2e8d5` | Page background (parchment) |
| `--ax-paper-raised` | `#fbf7ee` | Cards, panels, inputs, menus on the page |
| `--ax-surface` | `#e8dcc2` | Bands, hovered rows, secondary blocks |
| `--ax-line` | `#d9caa8` | Borders and dividers |
| `--ax-ink` | `#1c2a22` | Body text and headings |
| `--ax-muted` | `#565e52` | Secondary text: dates, counts, captions |

### Green: actions and accents
| Token | Hex | Use |
|---|---|---|
| `--ax-accent` | `#2c5a43` | Main buttons, links, focus rings, the selected item |
| `--ax-accent-hover` | `#234a37` | Hover and pressed state of `--ax-accent` |
| `--ax-accent-ink` | `#f2e8d5` | Text and icons on `--ax-accent` |
| `--ax-accent-tint` | `#e5ebe2` | Selected rows, chips (with `--ax-accent` text) |

### Deep: dark sections
Use this for a band that should stand apart, like the landing page's privacy section. It can also be the starting point for a dark theme.

| Token | Hex | Use |
|---|---|---|
| `--ax-deep` | `#1d3a2c` | Background |
| `--ax-deep-surface` | `#264837` | Cards on it |
| `--ax-deep-ink` | `#f2e8d5` | Text |
| `--ax-deep-muted` | `#b9bea8` | Secondary text |
| `--ax-gold` | `#e3cf9c` | Accent and main button on deep (with `--ax-deep` text) |

### Details: small marks only, never large areas
| Token | Hex | Use |
|---|---|---|
| `--ax-brass` | `#b39a62` | Decorative rules and edges |
| `--ax-label` | `#71531a` light, `#dcc48c` dark | Gold lettering on paper: the small capitals over a heading (`ui/Kicker`) and short highlighted notes |
| `--ax-star` | `#b3893a` | Rating stars |
| `--ax-heart` | `#9b4a3c` | Likes |

### Danger: anything that deletes, removes or takes down
| Token | Light | Dark | Use |
|---|---|---|---|
| `--ax-danger` | `#a8352a` | `#c2493a` | The button's background |
| `--ax-danger-ink` | `#fff4ec` | `#fff8f4` | Text on it |
| `--ax-danger-text` | `#a1301f` | `#f3a294` | Red text on paper |

Put `data-danger` on the button (`styles/danger.css`): `"solid"` for a button in its own right and for the one that does it, `"soft"` for one in a row of small tools, `"text"` for plain red words that only open a question ("Delete" by the reading window). It's red before you touch it, not only on hover.

### Event colours
Eight presets an owner can give a club event, in `styles/event-colors.css` (`data-event-color`). They are for events only, and none is red.

## Contrast
WCAG AA asks for 4.5:1 for text and 3:1 for icons and control edges.

| Pairing | Ratio |
|---|---|
| ink on paper | 12.3 |
| muted on paper | 5.5 |
| muted on surface | 5.0 |
| muted on raised | 6.3 |
| accent on paper (links) | 6.5 |
| accent-ink on accent (buttons) | 6.5 |
| accent on accent-tint | 6.5 |
| deep-ink on deep | 10.2 |
| deep-muted on deep | 6.5 |
| gold on deep | 8.1 |
| heart on raised | 5.7 |
| danger-ink on danger | 6.1 (dark 4.6) |
| event colours with their ink | 5.6 or more (dark 8.2 or more) |
| star on raised (an icon, not text) | 3.0 |

**Borders:** `--ax-line` is only 1.3:1 against paper, so use it for dividers and card edges, never as the only edge of a control. Give inputs a `--ax-muted` border instead; a focused input gets a `--ax-accent` ring.

**Details colours:** `--ax-brass` (2.2:1) and `--ax-star` are never text colours. Gold text on paper is `--ax-label`.

## Type
| Token | Font | Use |
|---|---|---|
| `--ax-font-display` (`font-display`) | EB Garamond, regular weight, slightly tight tracking | Page titles, section headings, book titles |
| `--ax-font-text` (`font-text`) | Jost | Everything else: body, UI, buttons, labels |

Book titles are the one place the serif appears inside UI, such as on cards, in lists and on shelves. It signals "this is a book".

## Principles
- **Parchment, not white.** Pages sit on `--ax-paper`; content that needs to lift sits on `--ax-paper-raised`.
- **Green means act.** `--ax-accent` is for things you can press or that are selected. Don't use it for decoration, so it keeps that meaning.
- **Red means it removes something.** Every destructive action uses `data-danger`, and the button that does it is solid red; nothing else is red.
- **Our own pickers.** Use `ui/DatePicker` and `ui/TimePicker`, never `<input type="date">` or `"time"`. Times read as 7:30 PM.
- **One main button per view,** filled green; other actions are outlined or plain text in green.
- **No violet or blue accents.** The old palette's blue links (`--link`) and blue tags (`--tag-*`) go away as pages move over.
