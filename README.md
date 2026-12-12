# Huss Huss Detector

A playful, browser-only hand-motion detector built with React, TypeScript,
Vite, and MediaPipe Hand Landmarker. Camera video is processed locally and
is never recorded, uploaded, or stored. The hand-tracking WASM runtime and
model are fetched by the browser when the camera starts.

## Run locally

```sh
npm install
npm run dev
```

Open the localhost URL printed by Vite and choose **Start camera**. Camera
access requires HTTPS in production; localhost is allowed during development.
Use **Test sound** to check audio, and turn sound effects off to mute gesture
triggers.

## Build

```sh
npm run build
npm run preview
```

Gesture sensitivity is tuned in `src/gesture.ts` with the named movement,
window, and cooldown constants. Detection is approximate and may need
adjustment for different hands, cameras, and movement styles.

---

The original Vite template setup notes follow.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
