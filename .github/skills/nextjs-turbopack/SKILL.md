---
name: nextjs-turbopack
description: Version-aware Next.js App Router and Turbopack guidance for FixFlow's planned TypeScript frontend. Use when developing, debugging, or evaluating bundler behavior and build performance.
license: MIT
metadata:
  origin: ECC
---

# Next.js App Router and Turbopack

Guidance adapted from the ECC `nextjs-turbopack` skill for FixFlow's planned frontend stack: Next.js App Router, TypeScript, Tailwind CSS, DaisyUI, Axios, Zod, React Hook Form, and pnpm.

## When to Use

- Developing or debugging a Next.js App Router frontend.
- Investigating slow development startup, rebuilds, or hot updates.
- Deciding whether a development issue is specific to Turbopack or a webpack-only integration.
- Checking which bundler behavior or analysis tools are supported by the installed Next.js version.
- Investigating production bundle size using tooling supported by the project.

## Check the Project's Version and Scripts

FixFlow's frontend stack is planned; do not assume a frontend package, script, or Next.js version exists until verified. Inspect the relevant `package.json` and lockfile, and run commands from the frontend package directory.

Use the installed version as the authority:

```bash
pnpm exec next --version
pnpm exec next dev --help
```

Prefer the project's declared pnpm scripts when available. For example, if the package defines `dev`, `build`, and `start` scripts:

```bash
pnpm run dev
pnpm run build
pnpm run start
```

When no suitable script exists, use the installed Next.js CLI through pnpm:

```bash
pnpm exec next dev
pnpm exec next build
pnpm exec next start
```

Do not substitute npm or yarn commands.

## Turbopack and Version-Dependent Behavior

- Turbopack is Next.js's incremental bundler, implemented in Rust. It can improve development startup and hot updates, with results depending on the project and environment.
- According to the ECC guidance, Next.js 16 and later use Turbopack by default for `next dev`. Verify the installed version and its documentation instead of assuming this applies to every version.
- Development defaults and CLI flags can change between Next.js releases. If a webpack-only plugin or a confirmed Turbopack issue requires a fallback, check the installed CLI's help and that release's official documentation first. Some releases use `--webpack`; other documented flags may differ. Do not add a webpack dependency or plugin as a workaround without a demonstrated need.
- The production bundler used by `next build` is version-dependent. Do not infer production behavior from `next dev`; check the installed version's documentation and build output.
- Next.js 16.1 introduced an experimental Bundle Analyzer in the ECC source guidance. Availability, configuration, and flags are version-dependent. Confirm support for the installed version before using it, and do not install a separate analyzer package unless the project requires one.

## Caching and Development Workflow

- Turbopack incrementally processes changes and may reuse filesystem cache data across restarts. Next.js commonly stores its local build/cache data under `.next`; confirm the behavior for the installed release.
- Avoid clearing the cache as a routine first response to slow development or a build error. Reproduce the issue, inspect diagnostics, and determine whether stale cache data is relevant before removing generated cache files.
- Compare startup and hot-update behavior on the same project and environment before attributing a performance change to the bundler. Avoid treating benchmark figures from another app as a FixFlow guarantee.

## Fit with FixFlow's Planned Frontend

- Use the **App Router** conventions; do not introduce Pages Router examples or structure.
- With **TypeScript**, follow the frontend project's compiler and component conventions. Turbopack selection does not require changing application types.
- Use **Tailwind CSS** and **DaisyUI** as planned for styling. A bundler change alone is not a reason to replace either library or add a styling dependency.
- Keep **Axios** API access in the project's shared client or API layer. Do not expose private credentials through browser code or `NEXT_PUBLIC_` variables.
- Keep **Zod** schemas and **React Hook Form** form logic in the established form layer. Turbopack does not change validation responsibilities or replace backend validation.
- Use **pnpm** for package scripts and direct Next.js CLI commands. Do not switch package managers to troubleshoot bundling.
- Turbopack concerns bundling and development/build tooling; it does not prescribe a different component, styling, API, or form architecture.

## Troubleshooting Checklist

1. Reproduce the issue with the project's existing pnpm script.
2. Record the installed Next.js version and relevant CLI options.
3. Check whether the issue occurs only in development, only in production builds, or in both.
4. Inspect the first actionable compiler or bundler diagnostic and identify any plugin or configuration involved.
5. Consult documentation for the exact installed Next.js version before changing bundler flags or configuration.
6. Try an alternate bundler only when the installed version supports it and evidence points to a compatibility issue.
7. Keep any workaround narrow, and verify it does not change the expected production build behavior.

## Attribution

Adapted from the ECC `nextjs-turbopack` skill. The original skill identifies its license as MIT; this adaptation retains that license.
