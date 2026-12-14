# Emerald Banner Studio

A standalone, dependency-free image and banner editor. It does not connect to or modify WordPress. Image files are decoded and rendered locally in the visitor's browser; there are no image-upload endpoints, trackers, external fonts, or AI transformations.

## Open locally

With Apache running in XAMPP, open:

http://localhost/e-maydolong/sample/emerald-banner-studio/dist/

All assets are relative and bundled. Serve the `dist` folder over HTTP using XAMPP or another static server; opening files through `file://` can restrict canvas exports in some browsers.

## Use

1. Click **Upload image**, or drag a JPG, PNG, WebP, or AVIF onto the workspace.
2. In **Canvas**, choose a preset or enter width and height in pixels. Enable **Keep current proportions** to resize proportionally.
3. In **Image**, choose Fill, Fit, or Stretch. Adjust zoom and position, or drag the photo on the canvas while the Image tab is selected.
4. In **Text**, edit the words, typeface, color, and size. Add or duplicate text layers as needed. Drag text on the canvas, enter position percentages, or use a position preset. When the canvas is focused, arrow keys move selected text 1 px; Shift moves it 10 px.
5. Click **Export image**. Choose PNG for transparency or crisp text, or JPG for smaller website photos. The download has the exact canvas dimensions and no selection handles.

The Layers panel lists text in front-to-back order. Double-click a text layer to bring it to the front. Undo/redo supports edits and image replacement; Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z work outside text inputs. Editing state lives in the current browser tab and is not saved across reloads.

## Notes

- Canvas dimensions: 32–8192 px per side, at most 32 megapixels.
- Uploads: up to 40 MB and 80 megapixels. Format decoding depends on browser support.
- A transparent canvas exposes empty space. Removing an uploaded photo's background or moving text baked into an image is outside this editor's scope.
- Fill mode crops image edges; Fit preserves the whole image; Stretch changes its proportions. No color filters are applied. JPG compression can change colors slightly; use PNG when pixel color preservation matters.
- Built-in fonts use the fonts available on the visitor's computer, so font appearance can vary across devices.
- The bundled sample panorama was copied from the local reference installation, without modifying its original. Your uploaded images are never written to the project directory.

## Verification

The browser workflow was tested in headless Chrome at desktop and mobile widths, including 320 px. Eleven checks passed: initial render, exact 1120 × 140 PNG export, proportional resizing and dimension limits, image upload with exact RGB preservation in PNG, framing controls, transparent PNG and opaque JPG export, pointer dragging, keyboard positioning and history, exported text, responsive layout, and absence of JavaScript exceptions. Screenshots and a verification report are in the local ignored `test-results` folder.

`test-browser.mjs` uses Node 22 or later and an installed Chrome browser with no third-party test packages. Run it from this project folder while Apache is running. Set `STUDIO_URL` or `CHROME_PATH` to override its defaults. It uses temporary browser profiles and synthetic images; it does not access the WordPress Dashboard.
