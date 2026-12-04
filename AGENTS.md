# AGENTS.md

## Project overview

Studio Admin is a responsive admin dashboard built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, and shadcn/ui.

This repository uses the shadcn `radix-nova` style. The shadcn CLI reports `base: "radix"`, which refers to Radix UI. Always inspect the local components in `src/components/ui/` because individual wrappers may use different primitives.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## shadcn skill

Use the shadcn skill for all work involving shadcn/ui components, styling, composition, registries, presets, or `components.json`.

If the skill is not available, install it with:

```bash
npx skills add shadcn/ui
```

The skill contains the component, styling, composition, accessibility, and CLI rules. Do not duplicate those rules here. Always inspect the local component source before using it.

Do not modify files inside `src/components/ui/` or `src/components/calendar/`. Keep these components intact and apply styling or customization where they are used.

## Setup

This project uses npm.

```bash
npm install
npm run dev
```

Available commands:

```bash
npm run build
npm run lint
npm run format
npm run check
npm run check:fix
npm run generate:presets
```

There is currently no automated test command. Run build, lint, check, or other validation commands only when the user explicitly requests that validation.

## Co-location-based structure

Keep feature code close to the route that owns it.

- Dashboard routes: `src/app/(main)/dashboard/<screen>/page.tsx`
- Screen-specific components, data, and schemas: `src/app/(main)/dashboard/<screen>/_components/`
- Shared dashboard components: `src/app/(main)/dashboard/_components/`
- Shared application components: `src/components/`
- Local shadcn components: `src/components/ui/`
- Shared hooks and utilities: `src/hooks/` and `src/lib/`
- Theme presets: `src/styles/presets/`

Keep a component inside its route until it is reused by another feature. Do not move screen-specific code into a shared directory preemptively.

## Creating or extending a screen

1. Inspect the closest current screen before writing code. Finance, Infrastructure, CRM, and Analytics are useful references. Do not use routes under `(legacy)` as references for new screens unless maintaining a legacy route.
2. When reproducing a UI from a screenshot or image, follow its visual direction closely, including layout, hierarchy, spacing, component structure, and important details. Implement it with the project's existing components and semantic theme tokens rather than copying raw color values. If the design needs a color that is not available through the existing theme tokens, or the user explicitly requests a non-theme color, use a named color from Tailwind's default palette. Do not use arbitrary hex, RGB, HSL, or OKLCH values.
3. Reuse the existing dashboard shell, local components, layout controls, and theme tokens.
4. Break each new page into focused components inside the route's `_components/` directory. Keep `page.tsx` small and focused on composing those pieces.
5. Keep `page.tsx` as a Server Component by default. Move interactive or browser-dependent code into a dedicated Client Component.
6. Add the screen to `src/navigation/sidebar/sidebar-items.ts` when it should appear in the dashboard navigation.
7. Decide the information hierarchy before choosing widgets. Let the content determine the page structure.
8. Keep the established visual rhythm where it fits: compact spacing, clear typography hierarchy, responsive action rows, and grids that collapse cleanly on smaller screens.
9. Widget selection is not a fixed formula. Try different arrangements of cards, resource rows, meters, charts, tabs, empty states, and actions, then keep the version that communicates the content clearly and feels consistent with the project.
10. Match nearby screens in card density, borders, radius, spacing, content width, and responsive behavior.
11. Use semantic theme tokens so new screens work with light mode, dark mode, and the existing theme presets.
12. Handle relevant loading, empty, error, disabled, and overflow states.
13. Keep screens accessible with semantic HTML, keyboard support, visible focus states, labels, and appropriate ARIA attributes.

## Code conventions

- TypeScript strict mode is enabled. Use precise types and avoid `any`.
- Use the existing `@/` import aliases.
- Follow the Biome configuration: double quotes, semicolons, two-space indentation, sorted imports, and a 120-character line width.
- Avoid unnecessary dependencies.
- Keep changes focused and do not refactor unrelated files.

## Contributions

- Use conventional commit prefixes such as `feat:`, `fix:`, `refactor:`, `docs:`, and `chore:`.
- Include screenshots for new screens and material visual changes. Include mobile and dark-theme states when relevant.
- Explain new reusable patterns or dependencies in the pull request.
- Follow `CONTRIBUTING.md` for the contribution workflow.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## OnMuhasebe project rules

This repository is a Turkish pre-accounting (ön muhasebe) multi-tenant SaaS built on the Studio Admin template. The roadmap lives in `docs/YOL-HARITASI.md`.

- **Three surfaces, one design system:** Landing (`src/app/(external)`), Tenant (`src/app/(main)/dashboard`), Platform Admin (`src/app/(main)/admin`, planned). All three must use the same tokens, `Typography`, and `PageHeader` so headings, subtitles, body text, and colors stay consistent.
- **Typography:** Text style comes only from role tokens defined in `src/app/globals.css` (`--text-<role>`): `text-display` and `text-lead` (Landing only), `text-page-title`, `text-section-title`, `text-card-title`, `text-kpi`, `text-body`, `text-table`, `text-caption`, `text-overline` (uppercase only). Use `PageHeader`, `SectionHeader`, `Typography`, and `MoneyText size=...` from `src/components/shared/`. Every screen has exactly one `h1`, rendered by `PageHeader`. Weights are 400/500/600 only. `text-[Npx]`, `text-xs/sm/base/lg/xl...`, raw palette colors (`text-gray-500`), and hex/oklch values are forbidden outside `src/components/ui/`; mark deliberate exceptions with `// tipografi-istisna: <reason>`. `npm run check:typography` enforces this in CI.
- **SEO and metadata:** Define public page metadata with `createPageMetadata` from `src/lib/seo/metadata.ts`; site-wide constants live in `src/config/seo.ts`. Only Landing and legal pages are indexable. Panel, onboarding, auth, API, and error pages stay `noindex` (use `PRIVATE_AREA_METADATA`). Add public routes to `src/app/sitemap.ts`. Feed JSON-LD from the same content source as the visible UI (for example `landing-content.ts`), never from separate copy. Do not publish unverifiable claims (pricing, customer counts, certifications, live e-invoice support) in meta text or structured data. Follow `docs/SEO.md`; set `SEO_BLOCK_INDEXING=true` during pre-release.
- **`cn`:** `import { cn } from "cn"` is aliased to `src/lib/cn.ts` (`turbopack.resolveAlias` in `next.config.mjs`) so it treats the typography roles as font sizes. When adding a role, add it to both `globals.css` and `TYPOGRAPHY_ROLES` in `src/lib/cn.ts`, otherwise `cn` will drop it or a text color.
- **UI language:** All user-facing text is Turkish. Format numbers, currency, and dates with the `tr-TR` locale (`MoneyText` for money).
- **Money:** Store money as Prisma `Decimal`; calculate totals, VAT, and balances on the server. Never use `Float` for money.
- **Tenant isolation:** Import `prisma` from `@/lib/prisma` in feature code. It is guarded: queries on tenant-owned models without `tenantId` in `where` (or in `data` for creates) throw `TenantScopeError`. Update/delete by id as `where: { id, tenantId: ctx.tenant.id }`. Validate every foreign id coming from the client (category, cash register, counterparty...) with a tenant-scoped lookup before using it. `prismaUnscoped` is only for auth, tenant resolution, provisioning, and the future platform admin. `npm run check:tenant` scans for missing `tenantId` statically.
- **Auth guards:** Pages and server actions start with `requireTenantContext("<permission>")`; route handlers use `requireApiTenantContext("<permission>")`, which returns a JSON 401/403/503 response. `src/proxy.ts` only does an optimistic cookie check. Never render demo/preview data when the session or database is missing. Sidebar items are hidden via `navItemsWithoutPermission` in `src/lib/rbac.ts`; keep its map in sync with page permissions.
- **Auth flows:** Better Auth (`src/lib/auth.ts`): `tenantId`, `roleId`, and `isActive` are `input: false`. Email verification is required in production. Invites reuse the password-reset flow with `redirectTo: "/auth/v2/reset-password?davet=1"`. Send all email through `sendMail` in `src/lib/email/mailer.ts` and escape user text with `escapeHtml`.
- **No fake data in production paths:** Do not render demo numbers when the database or session is unavailable; show an error or empty state instead.
- **Environment variables:** Read server env through `src/lib/env.ts` (Zod-validated). Add new variables there and to `.env.example`.
- **Database changes:** Edit `prisma/schema.prisma`, then create a migration with `npm run db:migrate -- --name <change>`. Never use `db push` against shared or production databases. Production applies migrations with `npm run db:migrate:deploy`.
- **Seed:** `prisma/seed.ts` must stay idempotent. System data runs everywhere; the demo tenant runs only outside production or with `SEED_DEMO=true`.
- **Deployment:** Self-hosted VPS (Nginx + PM2 + PostgreSQL) deployed from GitHub. Do not add Vercel, Cloudflare, or Docker specific code.
