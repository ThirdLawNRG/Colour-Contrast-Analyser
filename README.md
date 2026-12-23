<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/logo-for-dark.svg">
    <img src="brand/logo-for-light.svg" alt="Colour contrast analyser" width="420">
  </picture>
</p>

<p align="center">
  A colour palette workbench for graphic designers.<br>
  Generate a palette, check its contrast, proof it for print and export it to your design apps.
</p>

![The start screen, with five ways to generate a palette](docs/screenshot.png)

It runs entirely in your browser as **one HTML file**. There is no account, no server and nothing is uploaded.

## Get started

**Just want to use it?** Download [`docs/index.html`](docs/index.html) and double-click it. It works offline. Chrome or Edge gives you every feature.

**Want to change the code?** See [Development](#development).

## What it does

### Five ways to start

| Start | What you get |
| --- | --- |
| Random Palette | A new set by mood: bright, pastel, muted, dark, earthy or anything |
| Image | Colours pulled from a picture, plus an exact pixel picker |
| Colour Picker | A palette built around one colour and a harmony |
| Colour Contrast | Colours that all meet a contrast target on your background |
| Sliders | A palette from a colour you mix in RGB or CMYK |

Lock any colour to keep it while you generate the rest.

### Check

- **Contrast matrix:** every pairing tested against WCAG 2.1 for body text, large text, and icons and buttons, with suggested fixes. Copy it into a document or spreadsheet with colour samples.
- **Colour blindness:** four simulations, with a warning when two colours become hard to tell apart.
- **Print:** CMYK conversion through a real ICC profile, a print proof, total ink limits and rich black. Coated FOGRA39 is built in, or load the profile from your printer.
- **Mock-ups:** your palette on a poster, business cards, packaging, an app screen and a colour guide.

### Build

- Harmonies, tints and shades, blends and gradients
- Custom colour names that carry through to exports and shared links
- Your own CMYK values for brand colours
- Undo and redo, and saved palettes

![The contrast matrix and pairing tester](docs/screenshot-contrast.png)

## File support

| Format | Open | Save |
| --- | :---: | :---: |
| Adobe Swatch Exchange (`.ase`) | Yes | Yes, with RGB and CMYK folders |
| Photoshop swatches (`.aco`) | Yes | Yes |
| Procreate (`.swatches`) | Yes | Yes |
| GIMP, Inkscape, Krita (`.gpl`) | Yes | Yes |
| CSS and SCSS | Yes | Yes |
| Design tokens (`.json`) | Yes | Yes |
| Tailwind config | Paste it in | Yes |
| Swatch sheet (`.svg`, `.png`) | As an image or text | Yes |
| Excel or Google Sheets | Paste it in | Copy as a table |
| Printing profiles (`.icc`, `.icm`) | Yes | No |

You can also paste HEX, RGB, CMYK, HSL, LAB, LCH and OKLCH values, colour names such as `navy`, and Coolors links.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl or Cmd + Z | Undo |
| Shift + Ctrl or Cmd + Z | Redo |
| Alt or Option + G | Generate a random palette |
| Ctrl or Cmd + V | Paste colours or a screenshot |

## Good to know

- **Browser support:** picking a colour straight from the screen needs Chrome or Edge on a computer. In other browsers, paste a screenshot or open an image instead.
- **Saved palettes stay in one browser.** Clearing its data removes them, so export anything you need to keep.
- **The print proof is a guide.** Your screen limits what it can show, so ask for a printed proof before a critical job.
- **Pantone matching is not included.**

## Development

You need [Node.js](https://nodejs.org) 20.19 or later.

```bash
npm install
npm run dev
```

Open the address it prints. To build the single-file app:

```bash
npm run build
```

The result is `dist/index.html`, with the fonts, colour engine and printing profile all inside it.

### Publish with GitHub Pages

The site is served from the `docs` folder.

1. Build the app and copy it across:

   ```bash
   npm run build
   cp dist/index.html docs/index.html
   ```

2. Commit and push.
3. In the repository, go to **Settings > Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then your main branch and the `/docs` folder.

Repeat steps 1 and 2 each time you want to update the site.

### Project layout

| Path | What it holds |
| --- | --- |
| `src/components/` | The interface, one file per section |
| `src/utils/color.ts` | Parsing, conversions, WCAG, generators, colour vision |
| `src/utils/icc.ts` | ICC conversion |
| `src/utils/import.ts` | Reading palette files |
| `src/utils/files.ts` | Writing palette files |
| `src/utils/matrix.ts` | The copyable contrast table |
| `src/store.ts` | Palette state, undo, links and saved palettes |
| `src/print.ts` | The active printing profile |
| `brand/` | Logo files |
| `docs/` | The published site and screenshots |

To redraw the logo files, run `pip install fonttools brotli`, then `python3 brand/build.py`.

### Shared links

On a website, a palette link looks like this:

```text
?colors=3B82F6,10B981&names=Sky|Leaf&cmyk=|80-0-60-0
```

Only `colors` is needed. A local file keeps the same details after a `#` instead.

## Built with

React, TypeScript, Vite, Tailwind CSS, Motion, dnd-kit, chroma-js, color-namer and Lucide icons.

CMYK conversion uses [Little CMS](https://www.littlecms.com) through [lcms-wasm](https://github.com/mattdesl/lcms-wasm). Colour names come from the [Name that Color](http://chir.ag/projects/ntc/) list. The fonts are Inter, JetBrains Mono and Gelasio, all under the SIL Open Font License. Notices for the bundled colour engine and printing profile are in [`src/vendor/NOTICE.md`](src/vendor/NOTICE.md).

## Licence

No licence has been chosen yet, so all rights are reserved.
