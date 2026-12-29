# DESIGN.md — DeshLine Bus Operations

## Visual Direction (Hallmark)
- **Aesthetic**: High-clarity Bangladeshi transport command center — crisp, utilitarian, zero visual fluff. Inspired by modern transit control rooms and railway/airline dispatch boards.
- **Base System**: `@astryxdesign/core` (`0.7.36`) + `@astryxdesign/theme-neutral` (`0.7.36`), extended with Tailwind CSS v4 strictly for layout grids, responsive breakpoints (`360px+`), and spacing.
- **Color Tokens**:
  - Surface Primary: `#F8FAFC` (Slate 50) / Card: `#FFFFFF` with `1px solid #E2E8F0`
  - Ink Primary: `#0F172A` (Slate 900), Muted: `#475569` (Slate 600)
  - Brand / Primary Action: `#0F766E` (Deep Teal — fast recognition, high contrast)
  - Operational Statuses:
    - `AVAILABLE` / `FIT`: `#15803D` (Emerald 700) on `#DCFCE7`
    - `HELD` / `HOLD` / `DELAYED`: `#B45309` (Amber 700) on `#FEF3C7`
    - `SOLD` / `CONFIRMED`: `#1D4ED8` (Blue 700) on `#DBEAFE`
    - `BREAKDOWN` / `EXPIRED` / `ERROR`: `#B91C1C` (Red 700) on `#FEE2E2`
    - `PARTIAL` (segment sold): `#6D28D9` (Violet 700) on `#EDE9FE`
- **Typography**: `Inter`, `system-ui`, `sans-serif` with `font-variant-numeric: tabular-nums` on all fares, seat numbers, times, and P&L columns.
- **Responsive & Touch**:
  - Mobile-first from `360px` width, zero horizontal page overflow.
  - All interactive buttons, nav items, seat tiles, and inputs have minimum `44px x 44px` touch target on mobile.
  - Data tables automatically switch to stacked cards below `768px` (`md:`).
- **Illustrations**: `@lucasmarkes/hairline` isometric line figures ONLY on `/login` and empty states, never on dense operational screens.
