# Client photo rendering · December 4, 2026

## Current method

The measured Studio scene remains the source of truth for deck, roof, walls, openings, screen, stairs, rails, fixtures and site geometry. A calibrated camera and the owner's locally stored photograph align that 3D scene to the original building view. Day and evening PNGs render the same saved design from that camera. The source photo, inferred depth and exported images stay in the browser; the app does not upload them to an image model. The time slider changes the scene's sun direction, height, intensity, ambient light and shadow maps. Its evening preset turns on the already selected fixture emitters and grades the photographic background toward dusk.

This is a **photo-aligned visualization**, not a photograph of the finished construction. The photo's original shadows and hidden building faces cannot be changed or observed from one image. The illustrative sun arc is not a measured solar study because the photo exposure time, surveyed north, and building orientation are not consistently available. An accurate client-facing image must retain these limits and allow comparison with the measured drawings and selected material schedule.

The existing WebGL scene uses Three.js `MeshStandardMaterial`, sRGB material textures, ACES tone mapping and shadows; these follow [Three.js color management](https://threejs.org/manual/pages/color-management.html) and [WebGLRenderer shadow-map documentation](https://threejs.org/docs/pages/WebGLRenderer). No new renderer or dependency was introduced to the live Studio.

## Model research and deployment decision

The [FLUX.2 Klein 4B official model](https://github.com/black-forest-labs/flux2/blob/main/README.md) supports image editing, has Apache 2.0 weights and fits roughly 8 GB of GPU memory, but its official serving examples target CUDA GPUs. The [Qwen-Image-Edit family](https://github.com/QwenLM/Qwen-Image) is Apache 2.0 and its reference pipeline also targets CUDA. An unconstrained edit can change board spacing, member counts, window geometry, fixture placement and other priced or safety-relevant details, so neither image model is a verified replacement for the measured renderer. [FLUX.1 Kontext dev](https://github.com/black-forest-labs/flux/blob/main/model_cards/FLUX.1-kontext-dev.md) and FLUX.2 dev/9B weights are noncommercial and were not adopted.

The [three-gpu-pathtracer project](https://github.com/gkjohnson/three-gpu-pathtracer/blob/main/README.md) can render physically based scenes, but its current WebGPU path requires WebGPU, uses unstable APIs, and recent releases require a newer Three.js than this project. A path tracer would also have to preserve the photo-aligned background and feature completeness, and would require device-level browser performance validation. It was not silently added to the production bundle.

If a later appearance-enhancement service is selected, first establish the authorized provider, customer-photo handling and cost, then use a render/depth/segmentation conditioned workflow with measured masks and reject outputs that change specified geometry or products. Until such a pipeline passes visual and dimensional acceptance, the deterministic local image is the deliverable.
