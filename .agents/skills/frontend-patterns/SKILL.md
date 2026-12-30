---
name: frontend-patterns
description: Frontend development patterns for FixFlow using React, Next.js App Router, TypeScript, Tailwind CSS, DaisyUI, Axios, Zod, and React Hook Form. Use when building, reviewing, or refactoring frontend components, pages, forms, API integration, state, accessibility, or performance.
license: MIT
---

# FixFlow Frontend Patterns

Practical frontend development patterns for the FixFlow application.

## Technology Stack

Use the following project stack:

- Next.js with App Router
- React with TypeScript
- Tailwind CSS
- DaisyUI for UI components and styling
- Axios for HTTP requests
- Zod for schema validation
- React Hook Form for form state and submission
- pnpm for package management

Do not introduce alternative libraries or replace these choices without a clear requirement.

## When to Activate

- Building React components or Next.js pages
- Designing reusable UI components
- Managing client and server state
- Integrating frontend pages with the FixFlow backend
- Creating forms and validation
- Implementing loading, error, and empty states
- Improving performance and accessibility
- Reviewing or refactoring frontend code

## Next.js App Router

- Follow the App Router file conventions.
- Use Server Components by default.
- Add `"use client"` only when browser APIs, state, effects, or event handlers are required.
- Keep Client Components as small as practical.
- Use layouts for shared page structures.
- Use `loading.tsx`, `error.tsx`, and `not-found.tsx` where appropriate.
- Use Next.js navigation APIs instead of directly manipulating browser history.
- Do not use Pages Router conventions in new code.
- Do not expose secrets through `NEXT_PUBLIC_` environment variables.

## Component Patterns

### Composition Over Inheritance

Prefer small, reusable components with clear responsibilities.

```tsx
interface CardProps {
  title: string
  children: React.ReactNode
}

export function Card({ title, children }: CardProps) {
  return (
    <div className="card bg-base-100 shadow-sm">
      <div className="card-body">
        <h2 className="card-title">{title}</h2>
        {children}
      </div>
    </div>
  )
}
```

Avoid creating abstractions for components that are only used once unless they improve clarity.

### Component Responsibilities

- Keep page components focused on page composition.
- Move reusable UI into components.
- Keep API communication outside presentation components when practical.
- Use explicit TypeScript props.
- Avoid excessively large components.
- Avoid defining components inside other components.

## Styling: Tailwind CSS and DaisyUI

- Use Tailwind CSS utilities for layout, spacing, responsiveness, and custom styling.
- Use DaisyUI components for common UI patterns.
- Prefer DaisyUI semantic theme classes such as `bg-base-100`, `text-base-content`, and `btn-primary`.
- Avoid hardcoding colors when a semantic theme token is available.
- Keep responsive layouts mobile-first.
- Avoid unnecessary custom CSS.
- Do not introduce shadcn/ui unless explicitly requested.
- Do not install another component library just to solve a small styling problem.

## API Integration: Axios

- Use a shared Axios instance for backend communication.
- Configure the API base URL through environment variables.
- Keep API functions separate from UI components.
- Define TypeScript types for API request and response data.
- Handle HTTP errors explicitly.
- Avoid duplicating Axios configuration.
- Do not put secrets or private credentials in frontend code.
- Do not log access tokens, passwords, or sensitive user information.
- Do not assume frontend validation replaces backend validation.

Example:

```ts
import axios from "axios"

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  headers: {
    "Content-Type": "application/json",
  },
})
```

Use the actual configured backend API URL. Do not invent endpoint paths or response shapes.

## Forms: React Hook Form and Zod

- Use React Hook Form for form state and submission.
- Use Zod for input validation.
- Use the Zod resolver to connect schemas to React Hook Form.
- Keep schemas reusable when multiple forms share validation rules.
- Display field-level validation messages.
- Display server-side errors separately from client-side validation errors.
- Disable submission while a request is being processed.
- Do not trust client-side validation for security.

## State Management

- Prefer local component state for local UI interactions.
- Use React Context when multiple components genuinely need shared state.
- Use `useReducer` when state transitions become complex.
- Avoid unnecessary global state.
- Derive values from existing state instead of duplicating them.
- Do not use effects to calculate values that can be calculated during rendering.
- Keep server data and UI state conceptually separate.

Do not introduce Zustand, Redux, React Query, or SWR without a demonstrated project requirement.

## Data Fetching

- Use Server Components for suitable server-side data fetching.
- Use Axios for frontend API communication.
- Avoid fetching the same data repeatedly.
- Use parallel requests when operations are independent.
- Handle loading, error, empty, and success states.
- Avoid unnecessary request waterfalls.
- Do not expose backend secrets or privileged credentials to the browser.

## Error Handling

- Handle expected API errors near the relevant operation.
- Provide understandable messages to users.
- Avoid exposing stack traces, database errors, or internal backend details.
- Use Next.js error boundaries where appropriate.
- Provide retry options only when retrying is safe.
- Avoid silently swallowing errors.

## Performance

- Use the `vercel-react-best-practices` skill for detailed React and Next.js performance guidance.
- Avoid unnecessary Client Components.
- Avoid unnecessary re-renders.
- Use dynamic imports for genuinely heavy client-side components.
- Optimize images with Next.js image capabilities where appropriate.
- Avoid premature memoization.
- Use virtualization only when list size justifies it.
- Avoid unnecessary dependencies.

## Accessibility and Responsive Design

- Use semantic HTML elements.
- Associate form labels with their inputs.
- Provide accessible names for interactive controls.
- Support keyboard navigation.
- Ensure visible focus states.
- Maintain sufficient color contrast.
- Do not communicate status through color alone.
- Make dialogs and menus keyboard accessible.
- Test layouts at mobile, tablet, and desktop widths.

## Privacy and Security

- Never hardcode secrets, API keys, passwords, or tokens.
- Do not store sensitive credentials in localStorage without an explicitly reviewed security design.
- Avoid logging personal data or authentication information.
- Validate all untrusted input.
- Treat backend authorization as authoritative.
- Never assume hiding a UI element provides authorization.
- Do not add analytics or third-party tracking without approval.

## FixFlow Integration

- Follow the existing backend API contract.
- Use actual routes, DTOs, response structures, and status codes from the backend.
- Do not invent backend capabilities.
- Keep frontend models aligned with backend response types.
- Follow the project's existing authentication and authorization design.
- Preserve existing backend behavior when implementing frontend integration.

## Development Rules

- Use pnpm for frontend package management.
- Avoid unnecessary dependencies.
- Prefer simple, maintainable implementations.
- Do not refactor unrelated code.
- Preserve existing project conventions.
- Verify changes with the available lint, build, and test scripts.
- Update relevant documentation when frontend behavior or setup changes.

**Remember:** Build accessible, maintainable interfaces using the project's chosen stack. Prefer the simplest solution that meets the requirement.