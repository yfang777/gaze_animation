# RK-900 rendering and motion

## Reproduce the video lighting

- **Reference film.** Use `course_graphics/final_projects/06_conner/rk900_inspection.mp4`. Its native `movie.cpp` calls `Portrait::draw` in `portrait.cpp`. This site uses a stationary, closer camera for pointer interaction.
- **Surface shading.** The browser compiles the film’s `portrait.frag` with the original PA5 `blinn_phong.glsl`. Together they implement the warm key, cool fill, rim lighting, eye highlights, normal and gloss maps, highlight compression, and final gamma conversion. Both sources are in [src/shaders](src/shaders/).
- **Studio and shadows.** Draw the film’s procedural glass-wall backdrop and render the rig into a 1536 × 1536 light-space depth map. The film shader filters nine depth samples for each shaded point. Blend brows, lashes, and other translucent surfaces after the opaque geometry, with the hair last. Sort their skinned triangles back to front as the pose changes. The WebGL passes are in [film.js](src/film.js).
- **Character assets.** Keep the source PNGs at their original resolution, including their alpha channels. Preserve vertex colors, joint weights, and corrected lid pivots when exporting the XPS rig. The [converter](tools/convert.py) packages the model and maps into one GLB.
- **Check a rendering change.** Compare a frontal, open-eye browser frame to the native render with the same camera, settled gaze and aspect ratio. The bundled [opening still](assets/portrait.jpg) is a 1280 × 720 native render at the desktop camera settings in [portrait.js](src/portrait.js).

## Animate gaze and eyelids

- Capture pointer movement across the entire viewport, starting during asset loading. Intersect the camera ray with the target plane in front of the eyes. Aim each eye at the same point after applying the damped spine and neck rotations.
- Use the course blink curve. The upper lids descend over 87 ms, stay closed for 21 ms, and reopen over 152 ms. The lower lids rise slightly to meet them. Each eye uses ten upper and six lower weighted controls so the rims and lashes follow the curved eyeball. Between blinks, the lids follow vertical gaze.
- Keep the blink clock running when the pointer is still. Check the open face, full closure, and the reopened face at one fixed gaze direction. Timing is in [dynamics.mjs](src/dynamics.mjs), and the bone weights are in [portrait.js](src/portrait.js).
