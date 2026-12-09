# Gaze dynamics

An interactive browser port of the RK-900 gaze portrait from the COMS W4160 graphics course. The original skinned character tracks a target with both eyes, recruits the head for larger turns, and blinks. A synchronized chart shows target yaw, the average direction of the two eyes in world space, and head yaw.

## Run locally

From this directory, start a static server.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [Gaze dynamics](http://127.0.0.1:8000/). The model, textures, fonts, and Three.js runtime are included. A WebGL-capable browser with ES module and import map support is required.

## Use the visualization

- **Step test** runs an eight-second sequence from center to right, center, left, and back to center. At 4° the head stays still. At 30° the original controller assigns 17.52° to the head once it settles.
- **Free aim** follows the mouse over the portrait. Click or touch the portrait or target pad to enter this mode directly. Drag on a touchscreen, or focus either area and use the arrow keys. Positive yaw moves right on screen and positive pitch moves down.
- **Pause** freezes the portrait, clock, and traces together. **Replay** starts a fresh step test. **Reset** returns free aim to center and clears its eight-second rolling history. The initial test starts paused when the browser requests reduced motion.

The simulated target lies on a plane in front of the face. As the neck turns, the eyes move in space and converge on the target from different positions. The plotted gaze angle can therefore differ slightly from the target angle measured at the original eye midpoint.

## Source and assets

The source project is `course_graphics/final_projects/06_conner`. The browser ports the response limits, damped neck motion, per-eye aiming and weighted eyelid rotations from `gaze.cpp` and the pointer projection from `live.cpp` and `portrait.cpp`. The browser camera is framed more tightly around the eyes. The 4° and 30° experiments and live trace are additions for this visualization.

The bundled `assets/rk900.glb` includes the rig, relaxed arm pose, and resized textures. To regenerate it on Linux with the original course checkout, Eigen 3, a C++17 compiler, 7-Zip, NumPy and Pillow, run the converter from this repo.

```sh
python3 tools/convert.py /path/to/course_graphics
```

RK-900 is a character from *Detroit: Become Human* by Quantic Dream. The rig and textures come from XXMAUROXX’s XPS model supplied with the course project. Three.js r160 is bundled under the MIT license in `vendor/`. DM Sans and IBM Plex Mono are bundled with their Open Font Licenses in `assets/`.

Run `node tests/dynamics.mjs` to check the head-turn thresholds, angular speed limit and blink timing.
