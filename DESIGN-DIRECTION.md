# Design direction: By HVT add-ons

The bar: someone opens the landing page or dashboard and thinks **"this is a funded, premium SaaS product"**, in the class of Linear, Ramp, Mercury, Stripe, Attio, Raycast and Vercel. Not "an AI made this prototype".

## 1. Banned (these are what make it look like AI slop)
- The hero formula: **a pill badge above the headline + a two-colour gradient headline + two buttons + a row of monospace keywords + a glowing dark background.** Don't use it.
- Blurry gradient blobs or "aurora" glows as the main visual. Glow is allowed only as a tiny accent.
- A grid of 6 feature cards, each with an icon in a rounded square, a title and two lines of text.
- Gradient borders on every card, glassmorphism everywhere, neon on black.
- Emoji in UI. Exclamation marks. Hype copy ("Supercharge", "Revolutionise", "Seamless", "Unlock", "Next-gen", "AI-powered" when it isn't).
- "Get Started Free" + "Launch Console" pairs, or "Infrastructure" / "Platform" buzzwords.
- Fake metrics, fake customer logos, fake testimonials, fake "trusted by" rows, fake star ratings.
- Default Tailwind look: `rounded-2xl` everything, `shadow-lg` everything, `gap-6` everywhere, slate-on-slate.
- Centred everything. Every section the same height and layout.
- The Next.js dev "N" badge in screenshots: set `devIndicators: false` in `next.config`.

## 2. Required
- **Typography leads.** Pick a deliberate type pairing with `next/font/google` (see §4), a large editorial display size (64–112px on desktop), tight tracking on headlines (−0.03 to −0.05em), and comfortable body text (16–18px, 1.55 line height). UI text 13–14px. **Tabular numbers** wherever numbers line up.
- **A real product in the hero.** Build a crisp, accurate HTML/CSS rendering of the actual app with realistic Indian data, at full sharpness. Animate it with real behaviour (an item moving, a number ticking, a booking appearing), not a floating screenshot.
- **One accent colour, used sparingly**: for the main action, the active state, and one or two highlights per screen. Everything else is neutral.
- **Spacing on an 8px grid.** Generous whitespace on marketing pages; dense but calm in the app.
- **1px hairline borders** (low-contrast) instead of heavy shadows. Shadows, if any, are soft and layered.
- **Varied section rhythm.** For example: an asymmetric hero → full-bleed product moment → split text/visual → a "how it works" built as a real sequence → specifics (Indian context) → pricing or FAQ → a footer CTA. Left-aligned editorial text is fine, and often better.
- **Specific, plain copy** that says what it does for an Indian HR or finance team, e.g. "PF for November is due on 15 December. Meera owns it."
- **Motion that feels expensive**:
  - 150–400 ms, `cubic-bezier(0.16, 1, 0.3, 1)`.
  - A staggered reveal on scroll (IntersectionObserver), a scroll-linked hero product animation, and number tick-ups.
  - Hover and press states on every interactive element.
  - Respect `prefers-reduced-motion`.
  - No janky layout shift.
- **Dashboard quality** (Linear / Ramp / Attio level):
  - A sidebar with grouped nav and a workspace switcher area.
  - A top bar with search and a ⌘K command palette (at least navigation and actions).
  - Page headers with a title, a one-line description and the primary action on the right.
  - Data tables with sticky headers, row hover, and status pills in muted tints, not saturated.
  - Empty states with a helpful line plus an action, and skeletons while loading.
  - Keyboard hints where it makes sense.
  - Charts minimal: one accent, thin lines, labelled axes, no 3D or neon.
  - Light and dark themes both polished, if the app has a theme switch; otherwise pick one and make it excellent.
- **Responsive:** check at 1440, 1024 and 375 wide, with no horizontal scroll.
- **Accessibility:** visible focus rings, contrast AA, labelled inputs, buttons that are buttons.
- **Footer:** the product's own wordmark leads, with the "by HVT" signature (`public/brand/by-hvt.webp` as a CSS mask) signed underneath, linking to https://harshdev.pages.dev/. "© 2026 <Product> · A product by HVT".

## 3. Family consistency
All five are siblings of **Atlas** (people OS for Indian teams) and share:
- Asia/Kolkata time, en-IN number formatting (₹1,42,860), and FY April–March.
- The same footer lockup pattern and the same honesty rules.
- Similar quality of motion and spacing.

Each has its **own world** (below), so they don't look like five copies.

## 4. Per-product art direction

### Duedate: "the Swiss ledger"
- **Mood:** precise, calm, trustworthy. A finance tool you'd show your CA.
- **Theme:** light first. Paper background `#FBFAF7`, ink `#111111`, hairlines `#E7E4DC`, accent **emerald `#0B7A5C`**, with amber only for "due soon" and red only for overdue.
- **Type:** *Instrument Serif* (display) + *Inter Tight* (UI) + *JetBrains Mono* (references, challan numbers).
- **Hero:** left-aligned serif headline ("Every statutory deadline, on one page."). On the right, a real month calendar of December 2026 where obligations (PF 15 Dec, TDS 7 Dec, KA PT 20 Dec) slot into their days, then one gets "Filed · challan 0510308…" stamped.
- **Signature details:** a ruled-ledger feel, small caps labels, date numerals in serif.

### Hirewise: "the editorial careers magazine"
- **Mood:** warm, human, confident. Hiring is about people.
- **Theme:** light. Warm off-white `#FAF8F5`, ink `#16121F`, accent **violet `#5B3FD6`**, soft lilac tints.
- **Type:** *Fraunces* (display, optical size) + *Inter* (UI).
- **Hero:** a magazine-style split. The headline sits on the left; on the right, a beautiful example careers page for a fictional company that builds itself (cover, role list, apply). Then a referral link being shared turns into an applicant card.
- **Signature details:** large photography-like gradient placeholders (tasteful, no stock people), pull quotes from the product's own copy (not fake testimonials), and generous margins.

### Pulse: "quiet and safe"
- **Mood:** gentle, human, private. The anonymity promise is the hero.
- **Theme:** light. Soft neutral `#F7F6F8`, ink `#1C1A22`, accent **rose `#D9466F`**, low-saturation tints.
- **Type:** *Geist* (UI) + *Newsreader* italic for the emotional lines.
- **Hero:** individual answers float in as small anonymous dots, then gather into a department heatmap. One cell stays blurred with "Fewer than 5 responses — hidden". That moment *is* the pitch.
- **Signature details:** rounded but not bubbly (8–12px radii), calm motion, the eNPS gauge drawn with a single thin arc.

### Deskly: "the architect's blueprint"
- **Mood:** spatial, organised, effortless.
- **Theme:** dark. Deep blueprint navy `#0B1220`, hairline grid `#1C2740`, accent **sky blue `#4C9BFF`**, white text.
- **Type:** *Space Grotesk* (display) + *Inter* (UI) + *IBM Plex Mono* (desk codes).
- **Hero:** a crisp top-down floor plan drawn with thin lines. Desks light up as people book them for Tuesday, a meeting room turns "Busy · Design review", and a visitor pass QR flips in.
- **Signature details:** architectural line weights, measurement-style labels, a subtle dot grid.

### Standup: "keyboard-fast"
- **Mood:** quick, sharp, daily habit. Raycast / Linear energy.
- **Theme:** dark near-black `#0A0A0B`, surfaces `#121214`, hairlines `#232326`, accent **amber `#FFB020`**.
- **Type:** *Geist* + *Geist Mono*.
- **Hero:** the 60-second check-in playing out. Yesterday is prefilled, "today" is typed with a task picked by keyboard, a blocker is added, ⏎ submits, and the lead's digest assembles with blockers on top. Show keycaps (⌘K, ⏎, Tab).
- **Signature details:** keycap components, a 60-second progress ring, monospace timestamps in IST.
