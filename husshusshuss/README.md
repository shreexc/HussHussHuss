# Huss Huss Detector

A playful, browser-only hand-motion detector built with React, TypeScript,
Vite, and MediaPipe Hand Landmarker. It tracks up to two palms and plays
`public/husshusshuss.mp3` after one confirmed palm movement. Small movements
are supported, with a short cooldown to prevent repeated playback.

## Run locally

```sh
npm install
npm run dev
```

Open the localhost URL printed by Vite and choose **Start camera**. Camera
access requires HTTPS in production; localhost is allowed during development.
Use **Test sound** to check audio, and turn sound effects off to mute
gesture-triggered playback. The **Test sound** button plays the same MP3.

## Build and preview

```sh
npm run build
npm run preview
```

Hand-tracking WASM and the model are fetched by the browser when the camera
starts. Camera frames remain on-device: they are not recorded, uploaded, or
stored. Detection is approximate and can be tuned in `src/gesture.ts` using
the named movement threshold, detection window, and cooldown constants.
