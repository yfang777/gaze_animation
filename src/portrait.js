import * as T from 'three';
import { GLTFLoader } from '../vendor/loaders/GLTFLoader.js';
import { clamp } from './dynamics.mjs';

const rad = Math.PI / 180;
const upper = [
  [
    '45440b57',
    'dc4d5aed',
    'ab4a6a7b',
    '352effd8',
    '4229cf4e',
    '263de3b7',
    'bf34b20d',
    'c833829b',
    '56571738',
    '215027ae',
  ],
  [
    '2c75284e',
    'b57c79f4',
    'c27b4962',
    '5c1fdcc1',
    '2b18ec57',
    'a102ce2b',
    '380b9f91',
    '4f0caf07',
    'd1683aa4',
    'a66f0a32',
  ],
];
const lower = [
  ['a65f080f', '3f5659b5', '48516923', 'd635fc80', 'a132cc16', '1b99c29c'],
  ['c25d91ec', '5b54c056', '2c53f0c0', 'b2376563', 'c53055f5', '7f9b5b7f'],
];
const upperWeights = [0.57, 0.99, 1, 0.91, 0.67, 0.45, 0.78, 0.75, 0.51, 0.18];
const lowerWeights = [0.54, 0.95, 1, 0.9, 0.55, 0.2];

export async function createPortrait(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor(0x000000, 0);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(17, 1, 0.1, 12);
  camera.position.set(-0.003, 2.574, 1.77);
  camera.lookAt(-0.003, 2.512, -0.38);
  camera.updateMatrixWorld();
  const asset = await new GLTFLoader().loadAsync(
    new URL('../assets/rk900.glb', import.meta.url).href,
  );
  const model = asset.scene;
  model.traverse((object) => {
    if (!object.isMesh) return;
    const material = object.material;
    if (material.alphaTest > 0) material.alphaToCoverage = true;
    if (material.normalMap) material.normalScale.y *= -1;
    if (material.name === 'hairCutout2.png') material.color.multiplyScalar(0.65);
  });
  scene.add(model);
  scene.add(new T.HemisphereLight(0xf5f4ff, 0x92857e, 1.45));
  function light(color, intensity, x, y, z) {
    const lamp = new T.DirectionalLight(color, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }
  light(0xffede0, 2.8, -2.5, 3.5, 4.5);
  light(0xaec6ff, 1.05, 3, 1.4, 2);
  light(0xb5ccff, 2.25, 2, 2, -2);

  // GLTFLoader normalizes node names for animation bindings.
  const bone = (name) => {
    const joint = model.getObjectByName(T.PropertyBinding.sanitizeNodeName(name));
    if (!joint) throw new Error('Missing portrait joint ' + name);
    return joint;
  };
  const neck = [
    [bone('Spine2'), 0.055],
    [bone('Spine3'), 0.085],
    [bone('head neck lower'), 0.36],
    [bone('head neck upper'), 0.5],
  ];
  const eyes = ['right', 'left'].map((side, index) => ({
    joint: bone('head eyeball ' + side),
    upper: upper[index].map(bone),
    lower: lower[index].map(bone),
  }));
  for (const [joint] of neck) joint.quaternion.identity();
  model.updateMatrixWorld(true);
  const center = eyes[0].joint
    .getWorldPosition(new T.Vector3())
    .lerp(eyes[1].joint.getWorldPosition(new T.Vector3()), 0.5);
  const normal = camera.getWorldDirection(new T.Vector3()).negate();
  const plane = new T.Plane().setFromNormalAndCoplanarPoint(
    normal,
    center.clone().addScaledVector(normal, 0.56),
  );
  const raycaster = new T.Raycaster();
  const direction = new T.Vector3(),
    target = new T.Vector3(),
    fix = new T.Vector3(),
    local = new T.Vector3();
  const screen = new T.Vector2(),
    angles = new T.Euler(0, 0, 0, 'YXZ'),
    rotation = new T.Quaternion();
  const meanRay = new T.Vector3(),
    eyeRotation = new T.Quaternion();

  const lookYaw = (v) => Math.atan2(v.x, v.z) / rad;
  const lookPitch = (v) => -Math.atan2(v.y, Math.hypot(v.x, v.z)) / rad;

  function targetFromPointer(x, y) {
    screen.set(2 * x - 1, 1 - 2 * y);
    raycaster.setFromCamera(screen, camera);
    raycaster.ray.intersectPlane(plane, target);
    direction.subVectors(target, center);
    return { yaw: lookYaw(direction), pitch: lookPitch(direction), distance: direction.length() };
  }
  function cameraTarget() {
    direction.subVectors(camera.position, center);
    return { yaw: lookYaw(direction), pitch: lookPitch(direction), distance: direction.length() };
  }
  function targetFromAngles(yaw, pitch) {
    const tilt = pitch * rad,
      turn = yaw * rad;
    direction.set(
      Math.sin(turn) * Math.cos(tilt),
      -Math.sin(tilt),
      Math.cos(turn) * Math.cos(tilt),
    );
    const distance = 0.56 / direction.dot(normal);
    return { yaw, pitch, distance };
  }
  function targetOnScreen(input) {
    angles.set(input.pitch * rad, input.yaw * rad, 0);
    target.set(0, 0, input.distance).applyEuler(angles).add(center).project(camera);
    return [(target.x + 1) / 2, (1 - target.y) / 2];
  }

  function pose(motion) {
    angles.set(motion.head[1] * rad, motion.head[0] * rad, 0);
    rotation.setFromEuler(angles);
    for (const [joint, share] of neck) joint.quaternion.identity().slerp(rotation, share);
    angles.set(motion.fixation[1] * rad, motion.fixation[0] * rad, 0);
    fix
      .set(0, 0, 1 / motion.inverseDistance)
      .applyEuler(angles)
      .add(center);
    meanRay.set(0, 0, 0);
    for (const eye of eyes) {
      eye.joint.parent.worldToLocal(local.copy(fix)).sub(eye.joint.position);
      const yaw = clamp(lookYaw(local), -27, 27);
      const pitch = clamp(lookPitch(local), -19, 23);
      eye.joint.rotation.set(pitch * rad, yaw * rad, 0, 'YXZ');
      const follow = clamp(pitch * 0.43, -6, 8);
      const open = 1 - motion.closure;
      const top = open * follow + motion.closure * 28;
      const bottom = open * 0.15 * follow - motion.closure * 6.5;
      eye.upper.forEach((joint, i) => {
        joint.rotation.x = top * upperWeights[i] * rad;
      });
      eye.lower.forEach((joint, i) => {
        joint.rotation.x = bottom * lowerWeights[i] * rad;
      });
      eye.joint.getWorldQuaternion(eyeRotation);
      meanRay.add(direction.set(0, 0, 1).applyQuaternion(eyeRotation));
    }
    return lookYaw(meanRay);
  }

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  resize();
  return {
    pose,
    resize,
    cameraTarget,
    targetFromPointer,
    targetFromAngles,
    targetOnScreen,
    render: () => renderer.render(scene, camera),
  };
}
