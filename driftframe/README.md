# Driftframe

A phone app (installable web app) that turns words or a photo into a short cinematic video. It is an original design and is not affiliated with any company.

## Two engines

- **AI video (free):** if you give no photo, the open model FLUX.1 schnell draws the first frame from your words ([Space](https://huggingface.co/spaces/black-forest-labs/FLUX.1-schnell)). Alibaba's open Wan 2.2 image-to-video model then animates it, following the camera move you picked ([main Space](https://huggingface.co/spaces/zerogpu-aoti/wan2-2-fp8da-aoti-faster), [backup Space](https://huggingface.co/spaces/r3gm/wan2-2-fp8da-aoti-preview)). Both run on free Hugging Face servers through the official `@gradio/client`. Clips are at most 5 seconds.
- **Quick (offline):** moves a virtual camera over your photo or a drawn scene, on the phone itself. No AI, no limits.

## Free limits

Hugging Face sets these. Its [ZeroGPU docs](https://huggingface.co/docs/hub/spaces-zerogpu) list 2 GPU-minutes a day without an account and 5 with a free account. The servers also reply "You have exceeded your ZeroGPU runs limit" when an internet connection has used its free runs. A free key (in the app's **Key** screen) raises the limit. When the limit is reached, the app offers a quick video instead.

## Install on a phone

The app has to be served over HTTPS, for example with GitHub Pages. Open its address on the phone, then:

- **iPhone (Safari):** tap Share, then Add to Home Screen.
- **Android (Chrome):** tap Install app, or use the menu's Add to Home screen.

## Files

`index.html` (layout), `app.js` (logic), `manifest.webmanifest` and `sw.js` (installable app and offline support), `icons/`.
