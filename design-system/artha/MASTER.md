# Design System Master File — Artha Personal Finance

**Project:** Artha (Aplikasi Keuangan Pribadi)
**Style:** Minimalism & Swiss Precision Banking
**Design Dials:** Variance 3/10 (Centered / Minimal) | Motion 4/10 (Crisp Micro-interactions) | Density 6/10 (Balanced Dashboard)

---

## Color Architecture (`color-scheme: light dark` + `light-dark()`)

| Semantic Token | Light Mode | Dark Mode | Purpose |
|---|---|---|---|
| `--bg-canvas` | `#F6F7F9` | `#0B0F17` | Page background canvas |
| `--bg-surface` | `#FFFFFF` | `#121824` | Primary cards, sidebar, modals |
| `--bg-subtle` | `#F0F2F5` | `#1A2233` | Elevated chips, hover backgrounds, table header |
| `--bg-surface-hover` | `#F8FAFC` | `#172031` | Subtle interactive surface lift |
| `--text-primary` | `#0B1120` | `#F8FAFC` | Headings, KPI figures, primary body (>= 14:1) |
| `--text-secondary` | `#475569` | `#94A3B8` | Labels, supporting descriptions (>= 6.8:1) |
| `--text-muted` | `#64748B` | `#7F8FA6` | Captions, metadata, placeholders (>= 4.6:1) |
| `--border-subtle` | `#E5E7EB` | `#1F2937` | Hairline card and section dividers |
| `--border-strong` | `#CBD5E1` | `#334155` | Inputs, interactive outlines |
| `--action-primary` | `#0F172A` | `#F8FAFC` | Primary CTA buttons (high-contrast ink) |
| `--action-primary-text` | `#FFFFFF` | `#0B0F17` | Primary CTA button text |
| `--accent-emerald` | `#059669` | `#10B981` | Income, positive cashflow, goals, growth |
| `--accent-emerald-soft` | `#ECFDF5` | `rgba(16, 185, 129, 0.14)` | Income / positive status badge tint |
| `--accent-rose` | `#DC2626` | `#F87171` | Expense, overspent budget, destructive action |
| `--accent-rose-soft` | `#FEF2F2` | `rgba(248, 113, 113, 0.14)` | Expense / danger status badge tint |
| `--accent-amber` | `#B45309` | `#F59E0B` | Budget warning (75%–99%), due soon |
| `--accent-amber-soft` | `#FFFBEB` | `rgba(245, 158, 11, 0.14)` | Warning status badge tint |
| `--accent-blue` | `#1D4ED8` | `#60A5FA` | Transfers, investments, informational highlights |
| `--accent-blue-soft` | `#EFF6FF` | `rgba(96, 165, 250, 0.14)` | Transfer / info status badge tint |

## Typography

- **UI & Headings:** `'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`
- **Financial Figures & Mono Metadata:** `'IBM Plex Mono', ui-monospace, monospace` with `font-variant-numeric: tabular-nums`
- **Tracking:** `-0.025em` for display KPI numerals and headings; `0.05em` uppercase for micro labels

## Icons

- **Library:** `@phosphor-icons/react` (consistent `regular` & `duotone`/`fill` hierarchy, zero structural emojis)

## Modern Web Standards

- Native `<dialog closedby="any">` with backdrop light-dismiss fallback & `overscroll-behavior: contain`
- Post-interaction form validation (`:user-invalid` + synced `aria-invalid` / `aria-describedby`)
- Responsive `@container`-driven data tables with sticky headers & mobile stacked cards
- Tri-state color scheme preference (`System`, `Light`, `Dark`) via `<meta name="color-scheme">` + CSS `light-dark()`
