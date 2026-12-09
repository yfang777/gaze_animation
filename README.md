# RK-900 gaze portrait

RK-900 fills the browser window and follows the mouse as soon as it moves. The eyes lead the head and blink periodically. Touch or drag on a phone, or use the arrow keys to steer.

## Run locally

From this directory, start the static server.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the portrait](http://127.0.0.1:8000/). The interactive scene requires WebGL 2. A native render of the same portrait appears during loading and serves as the fallback.

## Rendering and assets

See [skills.md](skills.md) for the film reference, lighting, shadow passes, textures, and eyelid animation.

The GLB, shaders, and Three.js runtime are bundled. To rebuild the GLB on Linux with the course checkout, Eigen 3, a C++17 compiler, 7-Zip, and NumPy, run the converter from this directory.

```sh
python3 tools/convert.py /path/to/course_graphics
```

Run `node tests/dynamics.mjs` to check head-turn thresholds, eye speed, and blink timing.

RK-900 is a character from *Detroit: Become Human* by Quantic Dream. The rig and textures come from XXMAUROXX’s XPS model supplied with the COMS W4160 course project. Three.js r160 is bundled under the MIT license in [vendor](vendor/LICENSE-three.txt).
