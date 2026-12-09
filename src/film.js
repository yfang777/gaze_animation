// WebGL adapter for the two GLSL sources used by rk900_inspection.mp4.
import * as T from 'three';

async function readShader(name) {
  const response = await fetch(new URL('./shaders/' + name, import.meta.url));
  if (!response.ok) throw new Error('Could not load ' + name);
  return response.text();
}

const outputs = `
out vec2 filmUV;
out vec3 P, N;
out vec4 vertexColor, shadeCoord;
`;

const skinVertex = `
#include <skinning_pars_vertex>
uniform mat4 lightCamera;
${outputs}
void main() {
  vec3 transformed = position;
  vec3 objectNormal = normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 world = modelMatrix * vec4(transformed, 1.);
  P = world.xyz;
  N = normalize(mat3(modelMatrix) * objectNormal);
  filmUV = uv;
  vertexColor = color;
  shadeCoord = lightCamera * world;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const backgroundVertex = `
${outputs}
void main() {
  filmUV = position.xy * .5 + .5;
  P = N = vec3(0.);
  vertexColor = shadeCoord = vec4(1.);
  gl_Position = vec4(position.xy, 0., 1.);
}`;

const kinds = {
  'face.png': 1, 'hands.png': 1, 'eye.png': 2, 'hairCutout2.png': 3,
  'O_missing.png': 4, 'badge_n.png': 5,
};

// Sort translucent triangles by their current skinned depth, as in portrait.cpp.
// The immutable source indices keep ties deterministic between frames.
function alphaSorter(mesh, forward) {
  const geometry = mesh.geometry;
  const draws = geometry.index;
  const source = draws.array.slice();
  const vertexDepth = new Float32Array(geometry.attributes.position.count);
  const triangleDepth = new Float32Array(source.length / 3);
  const order = new Uint32Array(triangleDepth.length);
  const point = new T.Vector3();
  draws.setUsage(T.DynamicDrawUsage);
  return () => {
    for (let i = 0; i < vertexDepth.length; ++i) {
      mesh.getVertexPosition(i, point);
      vertexDepth[i] = forward.dot(point.applyMatrix4(mesh.matrixWorld));
    }
    for (let t = 0; t < order.length; ++t) {
      const i = 3 * t;
      triangleDepth[t] = vertexDepth[source[i]] + vertexDepth[source[i + 1]] + vertexDepth[source[i + 2]];
      order[t] = t;
    }
    order.sort((a, b) => triangleDepth[b] - triangleDepth[a] || b - a);
    for (let t = 0; t < order.length; ++t) {
      const i = 3 * t, j = 3 * order[t];
      draws.array[i] = source[j];
      draws.array[i + 1] = source[j + 1];
      draws.array[i + 2] = source[j + 2];
    }
    draws.needsUpdate = true;
  };
}

export async function createFilmRenderer(canvas, camera, asset) {
  const [lighting, surface] = await Promise.all([readShader('blinn_phong.glsl'), readShader('portrait.frag')]);
  // Three declares uv as a vertex attribute. Give the film's interpolator its own name.
  const fragmentShader = '#define uv filmUV\n' + lighting + '\n' + surface;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;

  const key = new T.Vector3(-.72, .94, 1.23).normalize();
  const focus = new T.Vector3(0, 1.95, -.32);
  const light = new T.OrthographicCamera(-1/.72, 1/.72, 1/.65, -1/.65, .1, 8.1);
  light.position.copy(focus).addScaledVector(key, 4);
  light.lookAt(focus);
  light.updateMatrixWorld();
  const lightCamera = new T.Matrix4().multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
  const size = 1536;
  const depth = new T.WebGLRenderTarget(size, size);
  depth.depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType);

  const shared = {
    pass: { value: 2 }, shadow: { value: null }, key: { value: key }, eye: { value: camera.position },
    lightCamera: { value: lightCamera }, moment: { value: 0 }, anchorStudio: { value: 0 },
  };
  const scene = asset.scene;
  const modelMeshes = [];
  scene.traverse(object => { if (object.isSkinnedMesh) modelMeshes.push(object); });
  const forward = camera.getWorldDirection(new T.Vector3());
  const sortTriangles = [];
  await Promise.all(modelMeshes.map(async (mesh, index) => {
    const original = mesh.material;
    const type = kinds[original.name] ?? 0;
    const alpha = original.alphaTest > 0;
    const glossId = original.userData.filmGlossTexture;
    const gloss = glossId === undefined ? null : await asset.parser.getDependency('texture', glossId);
    // The film shader performs its own transfer to and from linear light.
    original.map.colorSpace = T.NoColorSpace;
    original.map.needsUpdate = true;
    mesh.material = new T.ShaderMaterial({
      glslVersion: T.GLSL3, vertexShader: skinVertex, fragmentShader,
      uniforms: {
        ...shared, material: { value: type }, transparent: { value: Number(alpha) },
        albedo: { value: original.map }, detail: { value: original.normalMap }, gloss: { value: gloss },
        hasNormal: { value: Number(Boolean(original.normalMap)) }, hasGloss: { value: Number(Boolean(gloss)) },
      },
      side: T.DoubleSide, vertexColors: true, transparent: alpha, depthWrite: !alpha,
      forceSinglePass: true, toneMapped: false,
    });
    mesh.frustumCulled = false;
    mesh.renderOrder = (type === 3 ? 200 : alpha ? 100 : 0) + index;
    if (alpha) sortTriangles.push(alphaSorter(mesh, forward));
    original.dispose();
  }));

  const studio = new T.Scene();
  const background = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    glslVersion: T.GLSL3, vertexShader: backgroundVertex, fragmentShader,
    uniforms: { ...shared, pass: { value: 0 } },
    depthTest: false, depthWrite: false, toneMapped: false,
  }));
  background.frustumCulled = false;
  studio.add(background);

  function render() {
    scene.updateMatrixWorld(true);
    for (const sort of sortTriangles) sort();

    shared.pass.value = 1;
    shared.shadow.value = null;
    for (const mesh of modelMeshes) mesh.material.depthWrite = true;
    renderer.setRenderTarget(depth);
    renderer.clear();
    renderer.render(scene, light);

    shared.pass.value = 2;
    shared.shadow.value = depth.depthTexture;
    for (const mesh of modelMeshes) mesh.material.depthWrite = !mesh.material.transparent;
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(studio, camera);
    renderer.render(scene, camera);
  }
  return {
    render,
    resize(width, height) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(width, height, false);
    },
  };
}
