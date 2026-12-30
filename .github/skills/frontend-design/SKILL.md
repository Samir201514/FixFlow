---
name: frontend-design
description: Create distinctive, intentional, accessible frontend interfaces for FixFlow. Use when building new UI or substantially reshaping existing pages and components.
license: Complete terms in LICENSE.txt
---

# Frontend Design

> **Adaptation notice:** This `SKILL.md` is adapted for FixFlow from Anthropic's official [frontend-design skill](https://github.com/anthropics/skills/tree/main/skills/frontend-design). The accompanying `LICENSE.txt` contains the original Apache License 2.0.

Use the actual product, audience, and requirements to make deliberate visual and interaction choices. Do not impose a particular aesthetic: follow any visual direction in the brief, and make original choices only where the brief leaves room.

FixFlow's planned frontend stack is Next.js App Router, TypeScript, Tailwind CSS, DaisyUI, Axios, Zod, React Hook Form, and pnpm. Treat this as the intended stack, not evidence that a frontend or a particular dependency version is already present. Inspect the existing frontend files and follow the project's established patterns before implementing.

## When to Use

- Building a new page, feature, or reusable UI component.
- Substantially redesigning existing pages or components.
- Planning an interface's visual direction, responsive behavior, content, or states.
- Reviewing whether an interface is distinctive, coherent, accessible, and appropriate to its product.

For small, localized changes, keep the design process proportional; do not create an elaborate concept document for a minor adjustment.

## Ground the Design in the Brief

Identify the user, their goal, the product context, and the primary job of the interface. Use verified product requirements and existing project behavior; do not invent product capabilities or rely on assumed memory.

If a major design decision depends on missing information, propose a concrete direction and ask the user to confirm it before committing to that direction. A dashboard, form, account screen, and public landing page have different needs; do not add a marketing-style hero to a task-focused application screen unless it serves the brief.

## Design Principles

- **Make choices, not defaults.** Choose color, typography, spacing, density, and composition for the actual product and audience. No specific visual style is mandatory; a familiar pattern is appropriate when the brief and user task call for it.
- **Give hierarchy a job.** Use headings, alignment, spacing, borders, and other structural cues to explain relationships or guide actions, not as decoration. Use numbering only for genuine sequences.
- **Use typography intentionally.** Establish readable type roles, scale, weight, and line length. Avoid arbitrary all-caps labels, accenting a single headline word, or other repeated flourishes when they do not serve the content.
- **Use motion purposefully.** Prefer motion that communicates a user-triggered change. Keep ambient animation restrained and respect reduced-motion preferences.
- **Keep content useful.** Write from the user's perspective in plain language. Make actions clear and consistent across controls and confirmation messages. Empty and error states should explain what happened and give a useful next step.
- **Choose a focal point and exercise restraint.** Let the most important element carry the visual distinction; remove decoration that does not support the brief.

## Design and Implementation Workflow

For a new page or substantial redesign:

1. **Plan.** Summarize the audience, task, and design direction. Define a compact set of design tokens: 4–6 named base colors with hex values, typography roles, layout and alignment guidance, and a few principles that distinguish the design. If the project already defines tokens or the brief supplies them, use those instead of inventing replacements.
2. **Compare.** Sketch one or more layout options in prose or simple ASCII. Check the proposal against the actual brief: would the same palette, typography, and layout be an unexamined default for another product? Revise generic choices. Follow the user's explicit direction even if it resembles a familiar pattern.
3. **Build.** Implement the approved direction using the existing project stack and conventions. Keep components reusable where reuse improves consistency, but do not add abstractions for their own sake.
4. **Cover states and sizes.** Consider loading, empty, error, and success states for relevant interactions. Check both desktop and mobile layouts; preserve clear hierarchy and usable controls at each size.
5. **Critique.** Review the implementation against the brief, content, responsiveness, accessibility, and state coverage. If browser previews or screenshots are available, use them to inspect the actual rendered UI. Make focused improvements rather than adding decoration to fill space.

For a small component change, apply the same checks briefly without requiring a separate plan.

## FixFlow Frontend Conventions

### Next.js App Router and TypeScript

- Follow the App Router structure already present in the frontend.
- Prefer Server Components; use Client Components only where browser APIs, local interaction state, effects, or event handlers require them.
- Keep client boundaries small and use Next.js navigation conventions.
- Use explicit, accurate TypeScript props and API data types. Do not invent backend routes, response shapes, or product behavior.

### Tailwind CSS and DaisyUI

- Use Tailwind utilities and DaisyUI components that match the existing implementation.
- Prefer DaisyUI semantic theme tokens for shared colors and component states. Customize the project's DaisyUI theme so it reflects the product and approved design direction; do not accept a generic default theme merely because it is available.
- Keep hierarchy, spacing, responsive behavior, and focus states intentional. Avoid stacking conflicting utilities or broad CSS selectors that make spacing and component styles unpredictable.
- Do not add a styling or component library when Tailwind CSS and DaisyUI can meet the requirement.

### Axios, Zod, and React Hook Form

- Keep Axios calls in the existing shared client or API layer; do not duplicate client configuration or invent API endpoints.
- Use React Hook Form and Zod in the existing form pattern. Use the already-configured Zod resolver if present; do not add packages solely to follow an example.
- Show field-level validation and server-side request errors distinctly. Client validation improves usability but does not replace backend validation or authorization.
- Represent relevant request outcomes as loading, success, empty, or error UI. Do not silently hide failures or present success before the operation succeeds.

### pnpm and Dependencies

- Use pnpm and the scripts defined by the relevant frontend package.
- Do not introduce npm or yarn commands.
- Avoid new dependencies unless the requirement cannot be met with the existing stack and the addition is justified.

## Accessibility and Responsive Quality

- Use semantic HTML and accessible names for interactive controls.
- Support keyboard operation and provide visible focus indicators.
- Associate labels and help/error text with form controls.
- Ensure readable contrast; do not communicate status with color alone.
- Make dialogs, menus, and other interactive patterns keyboard accessible.
- Respect `prefers-reduced-motion`; do not rely on animation to communicate essential information.
- Test the layout at desktop and mobile widths, including long content and validation messages.

## Interface Writing

Use clear, conversational, sentence-case language that matches the product and audience. Name actions by their result (for example, “Save changes”), and keep the same action name throughout its flow. Explain errors clearly and offer a practical recovery step. Make empty states guide the user toward a relevant action. Avoid copy that is clever at the expense of clarity.
