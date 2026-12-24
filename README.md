# Oathborn

A cinematic one-page site for **Oathborn**, a fantasy MMORPG that does not exist. The world, the interface and every scroll-driven scene were made for this portfolio project.

**[Live demo](https://oathborn.dzlabs.workers.dev/)**

[![Oathborn: the first screen of the site](public/og-cover.jpg)](https://oathborn.dzlabs.workers.dev/)

![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-WebGL-000000?logo=threedotjs&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-ScrollTrigger-0ae448?logo=gsap&logoColor=black)
![Licence](https://img.shields.io/badge/licence-all%20rights%20reserved-8a8f98)

## Contents

- [About](#about)
- [Scenes](#scenes)
- [Trailer](#trailer)
- [Tech stack](#tech-stack)
- [How it is built](#how-it-is-built)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Accessibility and performance](#accessibility-and-performance)
- [Licence](#licence)

## About

The site tells one story from top to bottom: the crown of a kingdom breaks, the Veil between worlds tears, and the visitor is invited to take the oath. Each chapter is a scene of its own, and the light of the whole page moves with the story, from the warm gold of the capital to the violet of the Hollow.

Two rules shaped the work:

- **It should feel like a game, not a template.** Buttons, frames, dividers, the cursor and the navigation are drawn as one set of fantasy ornaments in SVG and CSS. There are no stock components and no UI library.
- **Atmosphere is code.** Embers, ash, fog, snow, lightning and glow are shaders and particles, so they react to scrolling and to the pointer.

## Scenes

| | |
|---|---|
| ![The Crown breaking into shards](.github/media/crown.jpg) | ![Class selector with the Knight](.github/media/classes.jpg) |
| **The Sundered Crown.** The crown shatters into flying shards, and a rift opens where it was. | **Classes.** Eight heroes on a wheel, each with a role, a weapon and three skills. |
| ![The city of Sunspire](.github/media/world.jpg) | ![The Hollow King](.github/media/king.jpg) |
| **Aurelis.** Six regions burn into one another as the page scrolls, with weather and a live map. | **The Hollow King.** The antagonist and the Titans who come through the rift. |
| ![Features of the game](.github/media/features.jpg) | ![Gallery](.github/media/gallery.jpg) |
| **Features.** Six systems of the game in a pinned scene. | **Gallery.** Draggable shots that bend with speed and open in a full-screen viewer. |

The page also has a loader that draws the logo while the first screen arrives, banners of the Great Houses that move like cloth, a pre-registration form and a 404 page in the same style.

Tablets and phones, upright and on their side, get layouts of their own:

![The site on a phone](.github/media/phone.jpg)

## Trailer

**Watch the reveal** on the first screen opens a 63-second trailer in a custom player. On a phone, the full-screen button turns the film to landscape.

The video, sound, pictures and voice-over were generated with several neural networks. **Claude**, Anthropic's AI assistant, put the material together and did the editing: the cut, the camera moves, the titles and the sync with the music.

The edit itself is code. [`src/trailer`](src/trailer) describes every shot on the bars of the music, moves the camera inside the pictures using depth maps, and adds the particles, titles and colour. The film is rendered frame by frame in the browser and encoded with FFmpeg.

## Tech stack

| Area | Tools |
|---|---|
| Languages | TypeScript, GLSL, CSS, HTML, JavaScript (asset scripts) |
| Build | Vite, strict TypeScript, no UI framework |
| Animation | GSAP with ScrollTrigger, SplitText, Draggable and Inertia; Lenis for smooth scrolling |
| Graphics | three.js and custom shaders on one shared WebGL canvas, SVG |
| Styles | Plain CSS with custom properties, `oklch` colours and relative colours |
| Sound | Web Audio API: a seamless music loop and interface sounds synthesised in code |
| Assets | sharp for AVIF and WebP, FFmpeg for video and audio |
| Fonts | Marcellus, Marcellus SC, EB Garamond and Noto Sans Runic, self-hosted through Fontsource |

## How it is built

**One canvas, many scenes.** All WebGL effects are layers of a single fixed canvas ([`src/gl/stage.ts`](src/gl/stage.ts)). Each layer says whether it is on screen, and those that are not are never drawn. HTML pictures lie behind the canvas and the interface in front of it.

**Sticky scenes instead of pinning.** Long scenes use `position: sticky`. A pinned element becomes `fixed` and gets a stacking context of its own, which would lift the art above the canvas.

**One parameter of light.** A single value from 0 (light) to 1 (the Void) drives the accent colour of the interface and the colours in the shaders, so a scene changes mood as a whole.

**Work is spread out.** Only the first screen loads at the start. Textures, shaders and icons of later chapters are prepared in idle moments, one at a time ([`src/core/prepare.ts`](src/core/prepare.ts)).

**Ornaments from a pen.** Decorative lines are generated as strokes that swell and taper like calligraphy ([`src/ui/ornaments.ts`](src/ui/ornaments.ts)). Frames are drawn to the size of each element ([`src/ui/frame.ts`](src/ui/frame.ts)). The markup stays clean, and the decoration is hidden from screen readers.

## Getting started

Requires [Node.js](https://nodejs.org) 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

The site opens at `http://localhost:5173`. In development, `/kit.html` shows the interface kit.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Checks types and builds the site into `dist/` |
| `npm run preview` | Serves the finished build |
| `npm run typecheck` | Checks types only |

`dist/` is a static site and can be placed on any hosting, in the root or in a subfolder. To publish it at another address, change `SITE_URL` in [`vite.config.ts`](vite.config.ts): link previews need the full address of the cover picture. Settings for Cloudflare are in [`wrangler.jsonc`](wrangler.jsonc); it takes files up to 25 MB.

<details>
<summary>Asset scripts</summary>

Everything the site needs is already in `public/`. These commands make those files from raw sources, which are not part of the repository. FFmpeg is taken from `FFMPEG_PATH` or the system path, Chrome from `CHROME_PATH` or its usual folder.

| Command | What it makes |
|---|---|
| `npm run images` | AVIF and WebP pictures in several sizes, and their manifest |
| `npm run icons` | Icon masks cut from sheets |
| `npm run video` | The hero's looping video with transparency |
| `npm run audio` | The seamless music loop |
| `npm run trailer` | The trailer in 1080p and 720p |
| `npm run brand` | The link preview cover and the site icons |

</details>

## Project structure

```text
├── index.html          the page
├── 404.html            the error page
├── kit.html            interface kit (development only)
├── cover.html          source of the link preview (development only)
├── trailer.html        the trailer as a page (development only)
├── public/             pictures, video, audio and icons
├── scripts/            asset processing
└── src/
    ├── main.ts         entry: loader, scenes, intro
    ├── core/           scrolling, images, light, environment, preparation
    ├── gl/             WebGL stage and its layers
    ├── sections/       scenes of the page and their data
    ├── ui/             ornaments, controls, cursor, navigation, player
    ├── audio/          music and synthesised interface sounds
    ├── trailer/        the trailer: shots, camera, titles, effects
    ├── not-found/      the 404 page
    ├── kit/            the interface kit
    ├── generated/      manifests written by the scripts
    └── styles/         design tokens and styles of each scene
```

## Accessibility and performance

- With `prefers-reduced-motion`, the scenes become calm and readable without scroll-driven movement.
- Dialogs, the menu and the player work from the keyboard, keep focus inside and give it back on closing.
- Without WebGL, the scenes fall back to pictures.
- Sound is off by default, and nothing is downloaded for it until it is turned on.
- Pictures are served as AVIF or WebP in the size the screen needs. Small screens get the lighter trailer.
- WebGL layers and CSS animations outside the screen are paused.

## Fictional project

Oathborn is not a real game. The dates, numbers and platforms on the site are made up. The pre-registration form does not send or store any data.

## Licence

**All rights reserved.** The repository is open for viewing as part of a portfolio. The code, texts, design, artwork, music and video may not be copied, reused or distributed without written permission. See [LICENSE](LICENSE).

Third-party packages and fonts remain under their own licences.
