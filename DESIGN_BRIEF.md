# DESIGN_BRIEF.md

Source of truth for the visual redesign of the web app (`web/`). Generated 2026-12-23 from live measurements via the Awwwards MCP (computed styles, motion census, hover census, component capture), not from memory. Everything here maps onto the existing setup: CSS variables in `web/src/app/globals.css`, Tailwind 4 `@theme inline`, `next/font/google` in `web/src/app/layout.tsx`.

**Palette revision (2026-12-23):** the shipped colors are now **deep teal ink + warm ivory + coral** (rev 2), replacing the navy + champagne of rev 1. Typography, spacing, radii and motion are unchanged and still come from the measured references. The measured reference colors in sections 2 to 4 are kept as evidence of what the references use; section 5 is what the app ships. Token names still say `gold` for the accent so no component class changes.

Hard constraints for the redesign: keep all routes (`/`, `/api/lottery`), all copy, and all data bindings and `data-testid`s. Only presentation changes.

## 1. Current state (before)

| Area | Today |
|---|---|
| Stack | Next.js 16 (App Router, Cache Components), React 19, Tailwind 4, TypeScript |
| Pages | `/` (single page: header, prize hero, action panel, position, how it works, winners, risks, footer), `/api/lottery` |
| Core message | "Save USDC. Win the interest." A no-loss savings lottery on Stellar; deposits are never spent on prizes |
| Fonts | Fraunces (display), Geist (UI), Geist Mono (numbers/addresses) |
| Colors | bg `#090b10`, panel `#10131a`, text `#eeece6`, muted `#9096a6`, gold `#f4b942`, mint `#5fd8a8`, danger `#ff7a7a` |
| Feel | Competent dark SaaS. Gold is bright yellow, not luxurious. Type hierarchy is flat (many bold labels) |

Target feel: **quiet luxury for money**. Deep ink, warm metallic accent, a thin high-contrast serif for big moments, tiny tracked uppercase labels, and slow expo-out motion. Calm and trustworthy, not "casino".

## 2. Six references considered

Awwwards' local index is thin for fintech (searches for "fintech"/"crypto"/"finance" returned 0 to 2 sites), so the pool widened to adjacent categories with strong type. Screenshots are the Awwwards submission images.

| # | Site | Why considered | Stack (fingerprint) | Screenshot |
|---|---|---|---|---|
| 1 | [Frédéric Jouvenot](https://www.fjouvenot.com/) (luxury watchmaker, nominee) | Dark stage, copper metal accent, thin serif | Nuxt, custom CSS, no animation library | https://assets.awwwards.com/awards/submissions/2026/12/6b16c864dbdb7409431646.png |
| 2 | [Hole Money](https://hole.money) (finance manager, nominee) | Same industry; serif display + calm hierarchy; glass shadows | Static HTML, custom CSS | https://assets.awwwards.com/awards/submissions/2026/10/6adf3cef3cff3380454578.jpg |
| 3 | [Premotio](https://premotio.com/) (**Site of the Day**, 7.67) | Floating pill nav, oversized type hierarchy | Nuxt, custom CSS | https://assets.awwwards.com/awards/submissions/2026/10/6ad604f94b29f341656672.jpg |
| 4 | [Koèsia](https://koesia.it) (nominee) | Refined cream luxury, product-first | Nuxt, custom CSS | https://assets.awwwards.com/awards/submissions/2026/12/6b11a61f72af9939493831.jpg |
| 5 | [DBS Bank](https://www.dbs.si/) (nominee) | Same industry (banking) | Static, Tailwind | https://assets.awwwards.com/awards/submissions/2022/01/61f236e668ec7504826671.jpg |
| 6 | [John Torres](https://www.johntorres.co) (nominee) | Dark minimal, strong hierarchy | Fingerprint failed (HTTP 429) | https://assets.awwwards.com/awards/submissions/2026/12/6b163c981dcb3453093632.png |

Notes: Awwwards returned no extracted palettes for these (mostly nominees), so palettes below come from live computed styles. Only Premotio has a jury score. Stack fingerprints are from one polite HTML fetch each and have low confidence for static sites.

## 3. Top 3 and what we take

1. **Jouvenot**: the palette (ink + ivory + rose-gold), the type pairing (thin serif display + light grotesque), tracked-uppercase micro labels, the nav behavior, and the entire motion system.
2. **Hole Money**: finance-appropriate restraint, glass inset hairline + soft drop shadows, pill radii, semantic green/red used sparingly.
3. **Premotio**: oversized display hierarchy with tight leading, the floating pill nav pattern on scroll, `Inter Tight`-style tight sans for numerals if needed.

## 4. Design DNA (measured)

### Color
| Token (ref) | Jouvenot | Hole Money | Premotio |
|---|---|---|---|
| Ink / base dark | `#0d0d25` (254 nodes) | `#1c1c1c`, `#18181b` | `#1d1d1f` |
| Light surface | `#f9f7f4` ivory, `#f4f0ea` | `#ffffff` | `#f5f5f7` |
| Accent | `#cfa07e` rose-gold, `#c48e66` hover, `#d8bdaa` pale | `#006b57` green (semantic) | none (monochrome) |
| Muted | `rgba(249,247,244,.5)` | `#797986`, `rgba(255,255,255,.45)` | rgba white .5 |
| Danger | none | `#b42318` | none |
| Overlays | `rgba(13,13,37,.76)`, `rgba(207,160,126,.26)`, `rgba(244,240,234,.15)` hairline | | |

### Typography
| | Jouvenot | Hole Money | Premotio |
|---|---|---|---|
| Display | Distrampler (thin high-contrast serif), 80 / 50 / 33 px, line-height 1.0, tracking -1px to -1.6px | IBM Plex Sans / SF, 32-34 px | Inter Tight 500-700, 100 px, line-height 0.9 |
| UI / body | Albert Sans 300/400/500, body 17/29.75 (1.75) | IBM Plex Sans 16/22-24 | Inter Tight 15-16 |
| Micro labels | Albert Sans 9.5-12 px, **uppercase, tracking 1.2-2.7 px** | 8-12 px | none |
| Scale in use | 80, 50, 33, 24, 17, 15, 12, 9.5 | 34, 24, 22, 16, 12, 10 | 100, 24, 16, 15 |

### Spacing, radii, shadows
- Jouvenot rhythm: 12, 16, 24, 32, 40, 48, 64, **86, 144**. Nav padding `28px 72px`. Section padding 144 px desktop.
- Radii: Jouvenot pill 65 + 12; Hole 12 / 24 / 50 / 99 (pills); Premotio 10 / 20 / 999.
- Shadows (Hole, glass): `0 4px 10px rgb(0 0 0 / .04), inset 0 0 0 .5px rgb(255 255 255 / .45)` and a large `0 40px 90px rgb(0 0 0 / .22)` for floating panels. Premotio: `0 6px 14px -8px rgb(255 255 255 / .35)` (a faint top-lit glow).
- Layout grid (measured): content width 1296 px at 1440 viewport (72 px gutters), 12 columns, 24 px column gap. Hero copy bottom-left, large negative space.

## 5. Token mapping to this project

Update `web/src/app/globals.css` `:root` and keep the existing `@theme inline` names so no component class has to change (`bg-bg`, `bg-panel`, `text-gold`, `border-line`, ...).

| Our variable | Old | New | Source / reason |
|---|---|---|---|
| `--bg` | `#090b10` | `#061417` | deep teal-black; cool counterpart to the coral accent |
| `--panel` | `#10131a` | `#0a1d21` | teal ink as card surface |
| `--panel-2` | `#151a23` | `#11292f` | ink lifted ~6% for raised surfaces |
| `--text` | `#eeece6` | `#f5f2ea` | warm ivory (kept from Jouvenot) |
| `--muted` | `#9096a6` | `#9fb6b5` | teal-tinted gray; passes AA for body text on `--bg` |
| `--gold` | `#f4b942` | `#ff8f66` (coral) | complement of teal; strong contrast on ink. Used for accent text, buttons, focus ring |
| `--gold-deep` (new) | n/a | `#e5603a` | hover/pressed accent |
| `--gold-soft` | `#f4b94226` | `rgb(255 143 102 / .15)` | tinted fills (icon chips, safety note) |
| `--line` | `rgb(255 255 255 / .08)` | `rgb(240 244 238 / .12)` | hairline, a touch lighter |
| `--mint`, `--danger` | `#5fd8a8`, `#ff7a7a` | mint `#7be0b8`, danger `#ff7a7a` | semantic only (success / error); mint lightened to stay distinct from teal |
| `--ease-out-expo` (new) | n/a | `cubic-bezier(0.22, 1, 0.36, 1)` | the only easing Jouvenot uses (23 of 23 uses) |
| `--shadow-glass` (new) | n/a | `0 4px 14px rgb(0 0 0 / .18), inset 0 0 0 1px rgb(240 244 238 / .10)` | Hole's inset-hairline glass |
| `--shadow-float` (new) | n/a | `0 40px 90px rgb(0 0 0 / .45), inset 0 0 0 1px rgb(240 244 238 / .12)` | Hole's floating panel |

Fonts in `layout.tsx` (`next/font/google`):
| Role | Old | New | Why |
|---|---|---|---|
| `--font-display` | Fraunces | **Instrument Serif** (400, plus italic) | thin, high-contrast, classy; closest free match to Distrampler |
| `--font-sans` | Geist | **Albert Sans** (300-600) | exact UI font of the Jouvenot reference |
| `--font-mono` | Geist Mono | keep | addresses and amounts |

Type scale (Tailwind arbitrary or `@theme` additions):
| Use | Size / line / tracking |
|---|---|
| Hero H1 | `clamp(3rem, 7.2vw, 5rem)` / 1.0 / `-0.02em`, weight 400 serif |
| Pot number | `clamp(3.75rem, 8vw, 5.5rem)` / 1 serif, decimals at 45% opacity |
| Section H2 | `clamp(2rem, 3.4vw, 3.125rem)` / 1.05 / `-0.015em` serif |
| Body | `1.0625rem` (17 px) / 1.75 / weight 300 |
| Micro label | `0.6875-0.75rem` (11-12 px) / 1.4 / `0.14em` tracking / uppercase / weight 400-500 |

Spacing: 8 px base. Page gutter `px-5` mobile, `sm:px-8`, `lg:px-[72px]` (Jouvenot). Section vertical rhythm `py-24` mobile, `lg:py-36` (144 px). Max content width `max-w-[1296px]`.

Radii: buttons and nav pill `rounded-full`; inputs and stat tiles `rounded-xl` (12); panels and cards `rounded-3xl` (24).

## 6. Component specs

### Navbar (from Jouvenot nav capture + Premotio pill)
- Fixed, `z-50`. At top: fully transparent, `padding-block 28px`, `padding-inline 72px` (desktop). After 24 px scroll: becomes a floating pill (Premotio): `rounded-full`, inset `12px` from the edges, `bg: rgb(13 13 37 / .72)`, `backdrop-filter: blur(14px)`, `--shadow-glass`, padding-block 10 px.
- Transitions (measured on Jouvenot): `background .6s`, `padding-block .6s`, `backdrop-filter .6s`, all `cubic-bezier(0.22,1,0.36,1)`; `transform .4s` for hide/show.
- Links: 12 px, uppercase, tracking `0.1em`, weight 400, ivory. Hover/active: a 1 px coral underline drawn with `::after { transform: scaleX(0)->scaleX(1); transform-origin: left; transition: transform .3s expo-out }`.
- Primary action (wallet button): ghost pill (translucent ivory 10% fill, 1 px inset hairline), text 12 px uppercase tracked; on hover fill goes coral and text ink; a 44 px 1 px rule that extends on hover is the reference's CTA tell.
- Brand: serif wordmark with the existing orbit mark; network badge kept.

### Hero (from Jouvenot hero + Premotio scale)
- Left-aligned, generous negative space, kicker (micro label) above the H1, H1 in serif with the second line in coral italic, 17 px light body in muted ivory, max 34 rem measure.
- Prize card: glass panel (`--shadow-glass`), serif pot number, tiny uppercase "Current prize pot" label, 3 stat tiles with hairlines instead of filled boxes.
- Background: ink with one soft coral radial glow top-right plus a faint mint glow top-left and a faint 1 px grain-free hairline grid is **not** used (keep it simple and fast).

### Feature cards (how it works)
- Ink panel, 1 px hairline border, 24 px radius, number as a tracked micro label, serif card title, 17 px light body. On hover: border lightens to coral at 30% and the card lifts 2 px (`transform .5s expo-out`). No image dependency.

## 7. Motion spec (what Jouvenot actually does)

Census of the live page: **0 GSAP ScrollTriggers, 0 native scroll timelines, 20 CSS keyframe animations.** One easing for everything: `cubic-bezier(0.22, 1, 0.36, 1)` (quint-style ease-out). Durations: median 700 ms, p75 1400 ms. So no animation library is needed; Framer Motion/GSAP would add weight for nothing.

| Effect | Spec | Measured |
|---|---|---|
| Nav background/blur/padding | transition on `background, padding-block, backdrop-filter` | 600 ms expo-out |
| Nav hide/show | `transform` | 400 ms expo-out |
| Link underline | `::after` `scaleX(0 -> 1)`, origin left | 300 ms expo-out |
| Link/CTA color | `color`, `opacity` | 300 ms expo-out |
| Masked headline reveal | each line wrapped in `overflow:hidden`; inner `span` `translateY(112%) -> 0` | 900 ms, **stagger 55 ms** per line |
| Block rise | `translateY(48px) -> 0` | 700 ms, delay 120 ms |
| Fade in | `opacity 0 -> 1` | 700 ms, delay 240 ms |
| Hero supporting copy | `translateY(16px)+opacity 0 -> 0+1`, `linear` | 600 ms @ 400 ms, then 700 ms @ 1100 ms, CTA 600 ms @ 1400 ms |
| Image settle | `scale(1.04) -> 1` | 1400 ms |
| Parallax-ish image drift | `translateY(125%) -> translateY(-31%)` | 1400 ms (we skip; we have no imagery) |
| Scroll cue | `scaleY(.5->1->.5)` + opacity .3->1->.3, infinite | 2400 ms linear |
| Marquee | `translateX(-432px -> 432px)` | 28 s linear (we skip) |

Implementation rules for our build (performance):
- Animate only `transform`, `opacity` (and the nav's `backdrop-filter`, which is a single element). No layout-property animation.
- Use CSS `@keyframes` plus one tiny `IntersectionObserver` hook that adds `data-in` once; no animation library.
- No `will-change` except on the nav while it transitions; no scroll listeners except one passive listener (or `IntersectionObserver` sentinel) for the nav state.
- Wrap everything in `@media (prefers-reduced-motion: reduce)`: reveals render in their final state, no infinite animations.
- Existing `pot-flash` text-shadow animation stays (value-change feedback).

Hover census: the tool found 23 hover rules on the reference but returned no per-property samples (compact mode). The nav capture gives the measured values used above (300 ms color/opacity, 300 ms underline and CTA rule).

## 8. Evidence gaps (be honest)

- Awwwards had no palette data for these nominees; colors/typography are from `export_design_tokens` on the live pages and are capped by `maxNodes` (400/300), so rare tokens may be missing.
- Premotio and Hole Money motion was **not** censused; motion numbers are Jouvenot only. Premotio is used for scale and nav shape only.
- The Jouvenot display face (Distrampler) is commercial; Instrument Serif is a visual stand-in, not a metric match.
- John Torres could not be fingerprinted (HTTP 429).
- A recorded filmstrip of Jouvenot is at `~/.awwwards-mcp/images/motion-1db351f95c-desktop/` (sheet.html, motion-sheet.md, .webm).

## 9. Redesign order

1. Global variables and fonts: `globals.css`, `layout.tsx`.
2. Navbar: `Header.tsx` (floating pill on scroll, link underline, ghost CTA).
3. Hero: `PrizeHero.tsx` (kicker, serif H1 with masked reveal, glass prize card).
4. Then the rest inherits the tokens; remaining sections (action panel, position, how it works, winners, risks, footer) get a pass for hairlines, radii and label style.

Verify after each step: `npm run lint`, `npx tsc --noEmit`, browser check at 1360 px and 390 px, no horizontal scroll, `data-testid`s intact.


## Theme revision 2 (2026-12-23)

Palette moved from teal/coral to midnight indigo + cream + lime-gold: `--bg #0b0a24`, `--panel #131238`, `--panel-2 #1c1b4a`, `--text #f4efe3`, `--muted #aeadd4`, `--gold #d6f55b`, `--gold-deep #b4d63a`; accent-text `#161a05`. Fonts moved to Fraunces (display), Inter Tight (UI), JetBrains Mono (numbers). Token names, motion rules and layout are unchanged. Anything above that cites the teal/coral values or the old fonts is historical.

## Hero revision (2026-12-23)

Hook: "A lottery with no ticket to lose." with the italic accent line, a CTA pair ("Start saving" scrolls to the deposit panel, "See how it works"), and a trust row. The prize pot now sits in a live **draw dial** (`web/src/components/PrizeHero.tsx`): 60 ticks, a sweep hand that turns once per draw period and goes mint when a draw is due, one dot per saver on the ring, a breathing radial glow, and yield particles drifting up into the pot. Below the hero every section fades and lifts in once on scroll (`Reveal.tsx`). All of it animates transform or opacity only, uses the existing easing curve, and is switched off under `prefers-reduced-motion`. Test ids are unchanged; `hero-cta`, `hero-secondary` and `draw-dial` were added.

## Scoreboard revision (2026-12-23)

Chosen from three Kombai variants (canvas "Aurelune hero", variant B). The site moved from indigo and lime to **saffron + onyx + platinum**: `--bg #eec643`, `--panel #e2b52f`, `--panel-2 #d8a925`, `--text #141414`, `--muted #514621`, accent `--gold #141414` (onyx), `--on-accent #eef0f2`, `--platinum #eef0f2`, `--mint #0b5d3b`, `--danger #9b1c1c`. Fonts: Abril Fatface (display), Chivo (UI), JetBrains Mono (addresses). Shapes: pills for actions, 16px tiles, a 32px deposit slab chamfered at the top-left. No shadows except the ticker's hard 8px offset and the slab's inset rim. Hero: kicker, two-line headline, CTAs, a pulsing LIVE DRAW pill, the pot at up to 9.25rem (scaled with the container), a platinum ticker of real recent winners, then three stat tiles (the next-draw tile has a progress rule). The deposit panel is the onyx slab (`.theme-slab`). Motion: line-mask headline reveal, pill heartbeat, pot pulse on change, ticker loop, section reveal on scroll; transform and opacity only, off under reduced motion. Earlier sections of this file describe superseded palettes.
