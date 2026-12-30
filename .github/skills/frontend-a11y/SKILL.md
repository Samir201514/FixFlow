---
name: frontend-a11y
description: Build and review accessible FixFlow web interfaces with React and Next.js App Router. Use for forms, interactive components, keyboard and screen-reader support, or WCAG 2.2 accessibility reviews.
license: MIT
metadata:
  origin: ECC
---

# FixFlow Frontend Accessibility

> **Adaptation notice:** Adapted for FixFlow from ECC's `frontend-a11y` skill (identified there as community-origin) and ECC's general `accessibility` skill. The original community frontend-a11y source is credited in the source attribution below. The accompanying `LICENSE` is ECC's MIT license, copied unchanged.

> **Source attribution:** ECC `frontend-a11y` (community-origin) and ECC `accessibility` (WCAG 2.2 guidance), adapted for FixFlow's planned web frontend.

Use this guidance with FixFlow's planned Next.js App Router, React, TypeScript, Tailwind CSS, DaisyUI, Axios, Zod, React Hook Form, and pnpm stack. The frontend application does not exist yet: treat these as reusable conventions, inspect actual project files when they become available, and do not invent routes, components, or installed dependencies.

## When to Use

- Building or reviewing pages, forms, or reusable UI components.
- Adding ARIA attributes or custom keyboard behavior.
- Implementing dialogs, dropdowns, tabs, accordions, tooltips, or route transitions.
- Addressing accessibility feedback or checking a change against WCAG 2.2.

## WCAG 2.2 and POUR

Aim to meet all applicable **WCAG 2.2 Level A and AA success criteria**. WCAG is the conformance target; this checklist and automated tools do not establish or guarantee conformance. Test the actual interface with keyboard, assistive technology, zoom, and human review.

- **Perceivable:** provide text alternatives, meaningful structure, sufficient contrast, and content that reflows.
- **Operable:** make functionality keyboard-accessible, focus visible and unobscured, and controls usable without relying on pointer precision.
- **Understandable:** use consistent interaction and navigation, clear instructions, and actionable identification and suggestions for errors.
- **Robust:** use valid semantic HTML and only necessary, correctly applied ARIA so browsers and assistive technologies can interpret name, role, value, and state.

WCAG 2.2 includes criteria for focus visibility and obstruction, reflow, non-text contrast, target size, dragging alternatives, authentication, and avoiding redundant entry where applicable. Distinguish requirements from design goals: WCAG 2.2 SC 2.5.8 sets a 24 by 24 CSS-pixel minimum target size with exceptions; 44 by 44 CSS pixels is a useful touch-target goal, not that AA requirement. Focus Appearance (2.4.13) is Level AAA, not AA.

## Semantic HTML and ARIA

- Prefer native HTML elements and browser behavior: `<button>` for actions, `<a href>` for navigation, `<label>` with its control, and native form controls for input and selection.
- Do not use a clickable `<div>` or `<span>` as a substitute for a native button. `role="button"` alone does not provide native keyboard behavior, focus handling, or browser semantics.
- Use headings and landmarks according to the content structure. Do not select an element only for its default appearance.
- Add ARIA only when native HTML cannot express the needed role, name, state, or relationship. ARIA does not add behavior; implement and test the required interaction whenever a custom widget is genuinely necessary.
- Give icon-only buttons an accessible name. Hide decorative icons from assistive technology; do not hide an element that remains focusable.
- For images, provide concise, purpose-based alternative text for informative images and `alt=""` for decorative images. Avoid redundant “image of” phrasing.

## Forms: React Hook Form and Zod

Use the project's React Hook Form and Zod pattern. Associate every control with a visible label; use help text for instructions and link it with `aria-describedby`. Keep client validation helpful, but do not treat it as a replacement for server validation.

```tsx
const schema = z.object({
  email: z.string().email("Enter a valid email address."),
});

type FormValues = z.infer<typeof schema>;

const emailId = useId();
const {
  register,
  handleSubmit,
  formState: { errors },
} = useForm<FormValues>({
  resolver: zodResolver(schema), // Use the project's configured Zod resolver.
});

const emailError = errors.email;

return (
  <form noValidate onSubmit={handleSubmit(onSubmit)}>
    <label htmlFor={emailId}>Email</label>
    <p id={`${emailId}-hint`}>Use the address associated with your account.</p>
    <input
      id={emailId}
      type="email"
      autoComplete="email"
      required
      {...register("email")}
      aria-invalid={emailError ? true : undefined}
      aria-describedby={
        emailError
          ? `${emailId}-hint ${emailId}-error`
          : `${emailId}-hint`
      }
    />
    {emailError && (
      <p id={`${emailId}-error`}>{emailError.message}</p>
    )}
    <button type="submit">Continue</button>
  </form>
);
```

The snippet assumes React's `useId`, `z`, `useForm`, and the project's configured `zodResolver` are available; do not add a dependency just to copy it. Use native `required` where the field is required; do not add redundant `aria-required`. Set `aria-invalid` when validation has actually failed, and ensure every ID referenced by `aria-describedby` exists while referenced.

For failed submission, show a concise error summary with links to invalid fields. Move focus to the summary or first invalid field so keyboard and screen-reader users discover it; avoid announcing the same errors repeatedly. Keep field-level messages adjacent to their controls and associated through `aria-describedby`. On submission, expose pending state and prevent accidental duplicate submission; announce success only after success is confirmed.

## Keyboard, Focus, and Interactive Components

- All actions must work with a keyboard. Preserve a logical Tab order; avoid positive `tabIndex`. Provide visible focus styles and ensure sticky headers or overlays do not fully obscure focused controls.
- Prefer native controls and disclosure behavior. Use `<select>` for ordinary option selection and `<details><summary>` for a simple disclosure when they fit the interaction.
- **Dialogs:** Prefer native `<dialog>` opened with `showModal()` or a maintained accessible component that supports the project's React/Next.js setup. A modal must have an accessible name, move focus inside on opening, keep modal keyboard focus within its active content, make background content unavailable while modal, and return focus to the opener (or a logical fallback) on close. Provide a visible close/cancel action. Escape should normally close a modal; suppress it only for a clear user-centered reason and provide an equally clear way out. Never leave keyboard users trapped. Do not build an incomplete focus trap. Non-modal popovers should not trap focus.
- **Dropdowns and menus:** Use native select controls for choosing values. For action menus or custom listboxes, follow the relevant WAI-ARIA Authoring Practices interaction pattern, including its keyboard model and focus behavior, or use a maintained accessible implementation. Do not treat a hand-built clickable list as an accessible dropdown.
- **Tabs:** Use tabs only when switching between related panels, not as a substitute for navigation. Follow the APG tab pattern for roles, selected state, arrow-key movement, and panel relationships; prefer links for route navigation. A maintained accessible implementation is safer than an incomplete custom widget.
- **Accordions:** A button can control a panel using `aria-expanded` and a matching `aria-controls` relationship. Keep collapsed content out of the interaction order. A native `<details>` disclosure is also suitable when its behavior matches the design.
- **Tooltips:** Do not put essential instructions or interactive controls only in a tooltip. Make supplementary text available on keyboard focus as well as pointer hover, allow dismissal with Escape, and expose its relationship (commonly `aria-describedby`). If the content is interactive, use a suitable popover or dialog pattern instead.
- **Focus restoration:** Return focus to the invoking control when a transient dialog or menu closes if that control still exists. If it does not, move focus to a sensible nearby destination. Do not steal focus for ordinary content updates.

## Screen-Reader Announcements

- Keep status text visible when practical. Use a persistent `role="status"` region for non-urgent updates such as a completed save; it has an implicit polite live behavior.
- Use `role="alert"` only for urgent information that needs immediate announcement. Do not make every inline validation message assertive.
- Use live regions for dynamic changes that otherwise would not be announced, not as a substitute for correct focus management. Avoid duplicating announcements with both focus changes and live regions.

## Next.js App Router

- Use the App Router and React/TypeScript conventions in the frontend package; do not introduce Pages Router patterns.
- Set the document language on the root `<html>` element in the root layout.
- Provide meaningful page titles and descriptions using the App Router's `metadata` or `generateMetadata` conventions, and use a descriptive page heading.
- Client-side navigation does not behave exactly like a full document load. Use Next.js navigation components, then verify route-change announcements and focus context with assistive technology for the installed Next.js version. Do not add a competing route announcer or move focus on every navigation without testing the resulting behavior.
- Keep server/client boundaries intact. Add client-side behavior only where interaction or browser APIs require it, and do not place secrets in browser-visible code.

## Tailwind CSS and DaisyUI

- Use Tailwind CSS utilities and DaisyUI components as styling tools, while preserving semantic HTML and native keyboard behavior. Styling classes do not make a non-semantic element accessible.
- Customize DaisyUI themes using the project's supported DaisyUI version and theme configuration. Check text, control, border, selected, disabled, error, and focus colors in every shipped theme; do not rely on a generic default theme or color alone to convey state.
- Preserve visible focus indicators when customizing component styles. Test actual rendered contrast rather than judging color tokens in isolation.

## Visual and Responsive Checks

- WCAG AA text contrast is generally at least 4.5:1 for normal text and 3:1 for large text; applicable non-text UI components and graphical information generally need 3:1 contrast against adjacent colors. Check exceptions and the exact criterion rather than applying these ratios indiscriminately.
- Support reflow at a 320 CSS-pixel viewport width (the typical 400% zoom test from a 1280 CSS-pixel-wide viewport) without loss of content or functionality, except for content that requires two-dimensional layout.
- Ensure controls meet WCAG target-size requirements or an applicable exception. Consider 44 by 44 CSS pixels for touch comfort as a best practice.
- Do not communicate status, errors, or selection by color alone. Support text resizing and spacing without clipped or overlapping content.
- Respect `prefers-reduced-motion`; remove or reduce nonessential movement without hiding information or functionality.

## Practical Review Checklist

- [ ] Page has a meaningful title, language, headings, and landmarks.
- [ ] Controls use native elements where possible; names, roles, values, and states are exposed correctly.
- [ ] Every form field has a connected label, useful instructions, and correctly associated validation feedback.
- [ ] Invalid fields expose `aria-invalid`; `aria-describedby` references valid help/error IDs; required fields use native `required` without redundant `aria-required`.
- [ ] Failed submissions provide an actionable summary and a logical focus destination; success and pending states are communicated.
- [ ] All controls work by keyboard with logical order, visible focus, and no keyboard trap.
- [ ] Dialogs, menus, tabs, disclosures, and tooltips follow their complete native or APG interaction pattern; focus is restored appropriately.
- [ ] Dynamic status changes are announced without excessive or duplicated live-region announcements.
- [ ] Informative images have useful alternatives; decorative images are ignored; icon-only buttons have accessible names.
- [ ] Contrast, focus visibility, target size, 320 CSS-pixel reflow, zoom, and reduced-motion behavior are checked.
- [ ] DaisyUI themes preserve contrast, state cues, and focus styles.
- [ ] Automated checks are supplemented by keyboard and assistive-technology review.

Automated scanners and linters help find issues but cannot prove WCAG conformance. Review applicable WCAG 2.2 criteria and test with real browsers, keyboard-only operation, and representative screen readers.

## References

- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [WAI-ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/)
