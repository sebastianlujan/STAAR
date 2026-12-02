# ADR-0013: A live product hero instead of a 3D scene

**Status:** Accepted · **Date:** 2026-12-02 · **Deciders:** project maintainer

## Context

[ADR 0009](0009-web-frontend.md) chose plain three.js with a Blender-authored GLB and a poster fallback for the landing hero. The 3D scene is cancelled: it added a Blender build step and a bundle the landing did not need, and a picture of a scene says nothing about what STARR does. The hero now shows the product itself.

## Decision

This supersedes only the three.js, Blender GLB and poster part of the **Stack** line in ADR 0009; the rest of 0009 stands, including GSAP for motion.

- **The hero shows a live product card** built from the existing atoms and molecules: grade ring, grade fee, basket constellation, NAV with change, an index line and leg orbs, all labelled DEMO DATA.
- **The card is a server-rendered snapshot** of the seeded demo engine, read through a use case, so it adds no client JavaScript and no layout shift.
- **No 3D assets.** There is no three.js, no GLB and no poster image on the landing.
- **The CSP drops `blob:`** from `connect-src` and `img-src`. It only existed for the GLB's embedded textures.

## Options Considered

| Dimension | Poster image (0009) | Live product card (chosen) |
|---|---|---|
| Shows the product | No | Yes |
| Landing weight | An image | None beyond markup |
| Numbers | None | Seeded engine and domain, never hard-coded |

- **Keep the poster.** Pros: no work. Cons: it keeps an asset pipeline for a picture that explains nothing.
- **Client-only live card.** Pros: it could tick continuously. Cons: it needs the demo adapters on the landing path and risks layout shift; a small lazy island can add ticking later.

## Consequences

- Easier: the hero reuses the app's components, so the landing and the app cannot drift apart.
- Harder: the card is a snapshot, so it does not move until an island is added.
- Revisit: a small client island that loads the demo adapters after first paint to tick the NAV, respecting reduced motion.

## Action Items

1. [x] Remove the poster and the hero backdrop.
2. [x] Drop `blob:` from the CSP.
