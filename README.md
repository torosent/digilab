# DigiLab

**[Try the live demo](https://digicam.tomer.dev/)** · [Desktop screenshot](docs/screenshots/desktop.jpg) · [Mobile screenshot](docs/screenshots/mobile.jpg)

Give a photo the look of a pocket digital camera, a disposable camera or a roll of film. DigiLab runs in your browser, so your photos never need to leave your device.

[![DigiLab on desktop with a coastal photo and a contact sheet of filter previews](docs/screenshots/desktop.jpg)](https://digicam.tomer.dev/)

## Edit a photo

<img align="right" width="245" src="docs/screenshots/mobile.jpg" alt="Mobile effects panel with flash, light leak, bloom, vignette and an orange date stamp">

1. Open the demo and try the sample, or choose a **JPEG, PNG, WebP or HEIC/HEIF** photo up to 25 MB and 25 megapixels.
2. Pick one of **21 looks** from the contact sheet. Start with **Original** if you only want grain, lighting or a date stamp.
3. Adjust **Strength** and **Grain**. Open **Effects** for flash, light leak, bloom, vignette and a customizable date stamp.
4. Pinch to zoom or use the zoom buttons. Drag the zoomed photo to pan, and choose **Fit** to see the full frame.
5. Choose **Compare** to split the preview down the middle, with the original on the left and your edit on the right. Drag the divider or use the arrow keys. **Home** shows just the edit and **End** shows just the original. Select **Show edit** to close the divider.
6. Download the edit as a full-resolution PNG. Zoom, pan and comparison never change the exported frame.

Edited photos use 8-bit sRGB and omit the source metadata. An unedited download returns the original file, including any location metadata. Reloading clears the session.

### Calibrate a look

Use **Calibrate a look** to adjust a preset's colors with paired originals and reference edits. Provide at least one pair for training and a different scene for comparison. If the correction improves the comparison, apply it in the current tab or download a `.cube` file for use after the full-strength preset.

<br clear="right">

## Run locally

Use Node.js 22.19 or later and npm.

```sh
git clone https://github.com/torosent/digilab.git
cd digilab
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No API keys, database or image server are required.

| Command | Purpose |
| --- | --- |
| `npm test` | Check the filter recipes, calibration, zoom and comparison behavior. |
| `npm run build` | Generate the static site in `out/`. |
| `npm run deploy -- --project-name YOUR_PROJECT` | Publish `out/` to an existing Cloudflare Pages project after authenticating. |

## License

DigiLab's source code is licensed under the [MIT License](LICENSE). The sample photograph, font and third-party libraries retain their [respective licenses](public/credits.txt).
