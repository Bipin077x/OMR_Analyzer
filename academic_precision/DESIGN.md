---
name: Academic Precision
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#464555'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#777587'
  outline-variant: '#c7c4d8'
  surface-tint: '#4d44e3'
  primary: '#3525cd'
  on-primary: '#ffffff'
  primary-container: '#4f46e5'
  on-primary-container: '#dad7ff'
  inverse-primary: '#c3c0ff'
  secondary: '#006c4a'
  on-secondary: '#ffffff'
  secondary-container: '#82f5c1'
  on-secondary-container: '#00714e'
  tertiary: '#684000'
  on-tertiary: '#ffffff'
  tertiary-container: '#885500'
  on-tertiary-container: '#ffd4a4'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#e2dfff'
  primary-fixed-dim: '#c3c0ff'
  on-primary-fixed: '#0f0069'
  on-primary-fixed-variant: '#3323cc'
  secondary-fixed: '#85f8c4'
  secondary-fixed-dim: '#68dba9'
  on-secondary-fixed: '#002114'
  on-secondary-fixed-variant: '#005137'
  tertiary-fixed: '#ffddb8'
  tertiary-fixed-dim: '#ffb95f'
  on-tertiary-fixed: '#2a1700'
  on-tertiary-fixed-variant: '#653e00'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  display-lg:
    fontFamily: Hanken Grotesk
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Hanken Grotesk
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  headline-sm:
    fontFamily: Hanken Grotesk
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  body-lg:
    fontFamily: Hanken Grotesk
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Hanken Grotesk
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  label-md:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-sm:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  display-lg-mobile:
    fontFamily: Hanken Grotesk
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  container-margin: 20px
  touch-target-min: 48px
---

## Brand & Style

The design system is built on the principles of **Academic Utility and Modern Professionalism**. It balances the rigor of educational assessment with the efficiency of modern mobile tools. The aesthetic is a refined **Corporate/Modern** style that prioritizes clarity, trust, and error-reduction.

The interface leverages a clean, structured layout with a "data-first" philosophy. It uses whitespace to separate complex information sets, ensuring that educators can process grading results without cognitive overload. The emotional response is one of reliability and calm authority—essential for high-stakes grading environments.

## Colors

The palette is anchored by **Indigo 600**, symbolizing logic and academic institutionalism. This is used for primary actions and navigational cues. **Emerald 600** is strictly reserved for "Success" states, such as correct answers or completed scans, providing immediate positive reinforcement.

**Slate 50** serves as the foundation for the background to reduce screen glare during long grading sessions, while pure **White** is used for surface containers (cards and inputs) to create clear visual separation. **Slate 900** ensures high-contrast readability for headings, while **Slate 600** maintains a soft but legible weight for supporting data and body text.

## Typography

This design system uses **Hanken Grotesk** for all primary UI elements. Its contemporary, sharp grotesque qualities ensure that student names and score percentages are readable at a glance.

For data-specific contexts—such as question numbers, raw scores, or student IDs—**JetBrains Mono** is introduced. This monospaced font prevents character jumping during scanning animations and provides a "technical" feel appropriate for OMR processing. All labels should use this monospaced alternative for precision.

## Layout & Spacing

The layout utilizes a **Fluid Grid** model optimized for handheld mobile devices. A standard **4px baseline grid** governs all vertical rhythm.

- **Margins:** A consistent 20px horizontal margin is applied to the main viewport.
- **Touch Targets:** All interactive elements (buttons, checkboxes, list items) must maintain a minimum height of 48px to accommodate one-handed thumb use during the scanning process.
- **Gutters:** Use 16px (md) spacing between card elements in a list.
- **Contextual Reflow:** In landscape mode (scanning), UI overlays should retract to the edges to maximize the camera viewfinder area.

## Elevation & Depth

Visual hierarchy is established through **Tonal Layers** supplemented by **Ambient Shadows**.

- **Level 0 (Background):** Slate 50. Flat. Used for the app canvas.
- **Level 1 (Cards/Surface):** White. Small, diffused shadow (Blur: 4px, Y: 2px, Opacity: 0.05). Used for individual student records or quiz summaries.
- **Level 2 (Active/Floating):** White. Medium shadow (Blur: 12px, Y: 4px, Opacity: 0.1). Used for Bottom Sheets and Floating Action Buttons (FAB).
- **In-Scan State:** During OMR scanning, the viewfinder uses a semi-transparent Indigo 900 overlay (40% opacity) to focus the user's attention on the capture zone.

## Shapes

The design system employs a **Rounded (8px)** corner language. This radius is soft enough to feel modern and friendly, yet structured enough to align with the "box-heavy" nature of OMR forms and grids.

- **Buttons & Cards:** 0.5rem (8px).
- **Input Fields:** 0.5rem (8px).
- **Selection Indicators (OMR bubbles):** Use full circle (999px) to mimic the physical paper forms.
- **Progress Bars:** Fully rounded ends to denote fluidity and movement.

## Components

### Buttons
- **Primary:** Solid Indigo 600 with white text. High emphasis.
- **Secondary:** Indigo 50 background with Indigo 600 text.
- **Destructive:** Rose 600 text for clear warning.

### Grading Cards
Cards should feature a vertical status bar on the left edge: Emerald 600 for "Passed/Correct," Slate 300 for "Unscanned," and Rose 600 for "Error/Review Required."

### OMR Input Fields
Inputs used for manual score correction should include large "+" and "-" steppers to ensure easy adjustment without precision typing.

### Scanning Viewfinder
A dynamic framing component with Indigo 600 corner brackets. When a sheet is successfully detected, the brackets should animate and turn Emerald 600 with a haptic pulse.

### Chips
Used for class categories or tags (e.g., "Math 101"). Use Slate 100 background with Slate 600 text.

### Progress Indicators
A prominent "Grade Meter" at the top of the review screen using a circular progress ring to show the percentage of completed exams in a batch.