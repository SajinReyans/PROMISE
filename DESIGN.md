# PROMISE design system

Source: `docs/reference.html` (the owner's prototype). This file is the locked system for the app.

## Character
A quiet personal operating system. Dark, square, typographic. One accent (rose) on near-black, hairline rules instead of shadows. Every number on screen comes from the store.

## Tokens (`src/theme.ts`)
| Token | Value | Use |
|---|---|---|
| void | #09090D | app background |
| charcoal | #17151D | cards, sheets, toast |
| plum | #281322 | selected chip, avatar fill |
| rose | #E83E85 | accent text, rings, active tab, progress |
| magenta | #B81760 | filled buttons, checked boxes |
| silver | #E8E5EC | primary text |
| muted | #96909F | labels, secondary text |
| aura | #FF75B5 | focus and highlight |
| statusGreen | #5A7365 | saved dot only (3.5:1, never text) |
| statusAmber | #9E7448 | warning dot or large text |
| hairline | rgba(232,229,236,0.09) | all borders and dividers |

Accessibility change from the reference: the reference puts silver text on a rose button (3.1:1). Filled buttons use magenta instead (5.1:1). Rose stays the accent for text and strokes (4.7:1 on charcoal).

## Type
Bebas Neue for everything, as the reference specifies. Caps only, tabular numbers. Scale: micro 12, caption 14, body 17, bodyLg 20, title 24, h1 36, hero 60. Always render text through `T`.

## Shape and space
Square corners everywhere (radius 0). Only status dots are round. 1px hairline borders, no shadows. Spacing 4/8/12/16/20/24/32. Touch targets 44pt minimum.

## Motion
One idea: the ambient contour field drifts slowly behind every screen (opacity at most 8%) and calms to static with reduced motion. Everything else is immediate: press feedback is opacity 0.85 plus scale 0.98.

## Navigation
Bottom bar holds five items: Home, Tasks, Habits, Insights, Profile. Fitness, Expenses, Books, Water and Sleep are routes reached from Home cards and the Life Modules list. Quick Log (top right of every screen) opens one sheet for task, expense, water and workout set entry. Every change shows a toast with Undo where the reference had one.
