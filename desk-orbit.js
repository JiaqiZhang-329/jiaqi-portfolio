import * as T from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { buildDesk } from './desk-models.js?v=card-2';

const stage = document.querySelector('.desk-scene');

function createOrbit(host) {
  const fallback = host.querySelector('.desk-world');
  const handleButton = document.getElementById('open-drawer');
  const coverButtons = Array.from(host.querySelectorAll('[data-sleeve]'));
  const studio = host.closest('.studio');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = .97;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.setClearColor(0xfaf9f5, 0);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(33, 1, .1, 100);
  const environment = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(environment, .028);
  scene.environment = reflection.texture;
  scene.environmentIntensity = .64;
  environment.dispose();
  pmrem.dispose();

  const sky = new T.HemisphereLight('#fffaf0', '#e4dcd1', .63);
  scene.add(sky);
  const key = new T.DirectionalLight('#fffaf4', 1.14);
  key.position.set(-3.7, 8.5, 5.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -6.5;
  key.shadow.camera.right = 6.5;
  key.shadow.camera.top = 6.5;
  key.shadow.camera.bottom = -6;
  key.shadow.camera.near = .1;
  key.shadow.camera.far = 22;
  key.shadow.normalBias = .017;
  key.shadow.bias = -.0002;
  key.shadow.radius = 5.4;
  key.shadow.blurSamples = 10;
  scene.add(key);
  const bounce = new T.DirectionalLight('#f4f6ff', .37);
  bounce.position.set(3.5, 5, -3);
  scene.add(bounce);

  const ground = new T.Mesh(
    new T.PlaneGeometry(150, 150),
    new T.ShadowMaterial({ opacity: .031 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  let width = 0;
  let height = 0;
  let frame = 0;
  let open = studio.classList.contains('drawer-open');
  let pose = open ? 1 : 0;
  let poseChange;
  let azimuth = .12;
  let tilt = 0;
  let gesture;
  let disposed = false;
  const { drawer, handle, albums } = buildDesk(scene, requestDraw);
  const records = coverButtons.map(button => {
    const id = button.dataset.sleeve;
    const { sleeve, anchor } = albums[id];
    return {
      id, button, sleeve, anchor,
      height: sleeve.position.y,
      depth: sleeve.position.z,
      tilt: sleeve.rotation.x,
      lift: Number(host.dataset.raised === id),
      motion: undefined,
    };
  });
  const target = new T.Vector3();
  const point = new T.Vector3();
  const world = new T.Vector3();
  const corner = new T.Vector3();

  const canvas = renderer.domElement;
  canvas.className = 'desk-orbit-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'region');
  canvas.setAttribute('aria-label', 'Rotatable desk');
  canvas.setAttribute('aria-describedby', 'desk-orbit-help');

  const controls = host.querySelector('.desk-orbit-controls');
  const reset = controls.querySelector('button');
  const handleHome = handleButton.parentElement;
  host.prepend(canvas);
  host.append(handleButton);
  controls.hidden = false;
  host.dataset.orbit = 'true';

  function requestDraw() {
    if (!frame && !disposed && !studio.hidden) frame = requestAnimationFrame(draw);
  }

  // Each hit target follows the corresponding three-dimensional surface.
  function placeButton(button, anchor, halfWidth, halfHeight, visible) {
    button.style.visibility = visible ? 'visible' : 'hidden';
    if (!visible) return;

    anchor.getWorldPosition(world);
    point.copy(world).project(camera);
    const x = (point.x + 1) * width / 2;
    const y = (1 - point.y) * height / 2;
    corner.set(halfWidth, halfHeight, 0).applyMatrix4(anchor.matrixWorld).project(camera);
    const buttonWidth = Math.max(48, Math.abs(corner.x - point.x) * width);
    const buttonHeight = Math.max(44, Math.abs(corner.y - point.y) * height);
    button.style.left = x + 'px';
    button.style.top = y + 'px';
    button.style.width = buttonWidth + 'px';
    button.style.height = buttonHeight + 'px';
  }

  function draw(now) {
    frame = 0;
    if (!width || !height || studio.hidden || disposed) return;

    if (poseChange) {
      const t = Math.min(1, (now - poseChange.start) / 1020);
      const eased = 1 - Math.pow(1 - t, 3);
      pose = T.MathUtils.lerp(poseChange.from, poseChange.to, eased);
      if (t >= 1) poseChange = undefined;
    }
    for (const record of records) {
      if (record.motion) {
        const { start, from, to } = record.motion;
        const t = Math.min(1, (now - start) / 510);
        record.lift = T.MathUtils.lerp(from, to, 1 - Math.pow(1 - t, 3));
        if (t >= 1) record.motion = undefined;
      }
      const { id, sleeve, height, depth, tilt: sleeveTilt, lift } = record;
      const visible = host.dataset.sleeveOut !== id;
      const sleeveHeight = height + .77 * lift;
      if (sleeve.position.y !== sleeveHeight || sleeve.visible !== visible) {
        sleeve.position.y = sleeveHeight;
        sleeve.position.z = depth + .07 * lift;
        sleeve.rotation.x = sleeveTilt + .32 * lift;
        sleeve.visible = visible;
        renderer.shadowMap.needsUpdate = true;
      }
    }
    const drawerDepth = 2.41 * pose;
    if (drawer.position.z !== drawerDepth) {
      drawer.position.z = drawerDepth;
      renderer.shadowMap.needsUpdate = true;
    }
    const elevation = T.MathUtils.clamp(.395 + .485 * pose + tilt, .19, 1.27);
    const distance = Math.max(12.25, (8.72 + .58 * pose) / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
    target.set(0, 1.57 + .25 * pose, -.035 + 1.12 * pose);
    camera.position.set(
      target.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
      target.y + Math.sin(elevation) * distance,
      target.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
    const facingFront = Math.cos(azimuth) > .3;
    placeButton(handleButton, handle, .56, .24, facingFront);
    for (const { button, anchor, sleeve } of records) {
      placeButton(button, anchor, .51, .34, open && pose > .62 && facingFront && elevation > .48 && sleeve.visible);
    }
    renderer.render(scene, camera);
    if (poseChange || records.some(record => record.motion)) requestDraw();
  }

  const sizing = new ResizeObserver(([entry]) => {
    const nextWidth = Math.round(entry.contentRect.width);
    const nextHeight = Math.round(entry.contentRect.height);
    if (!nextWidth || !nextHeight) return;
    width = nextWidth;
    height = nextHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65));
    renderer.setSize(width, height, false);
    requestDraw();
  });
  sizing.observe(host);

  function onView() {
    open = studio.classList.contains('drawer-open');
    if (open && Math.cos(azimuth) <= .3) resetView();
    if (reduceMotion.matches) {
      pose = Number(open);
      poseChange = undefined;
    } else if (pose !== Number(open)) {
      poseChange = { start: performance.now(), from: pose, to: Number(open) };
    } else {
      poseChange = undefined;
    }
    requestDraw();
  }

  function onSelection() {
    for (const record of records) {
      const desiredLift = Number(host.dataset.raised === record.id);
      if (reduceMotion.matches || host.dataset.sleeveOut === record.id) {
        record.lift = desiredLift;
        record.motion = undefined;
      } else if (record.motion?.to !== desiredLift) {
        record.motion = desiredLift === record.lift
          ? undefined
          : { start: performance.now(), from: record.lift, to: desiredLift };
      }
    }
    requestDraw();
  }

  function rotate(horizontal, vertical) {
    azimuth = T.MathUtils.euclideanModulo(azimuth + horizontal + Math.PI, Math.PI * 2) - Math.PI;
    tilt = T.MathUtils.clamp(tilt + vertical, .19 - (.395 + .485 * pose), 1.27 - (.395 + .485 * pose));
    requestDraw();
  }

  canvas.addEventListener('pointerdown', event => {
    if (gesture || event.button !== 0) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    canvas.dataset.dragging = 'true';
  });
  canvas.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return;
    const scale = 3.05 / Math.min(780, width);
    rotate((gesture.x - event.clientX) * scale, (event.clientY - gesture.y) * scale * .77);
    gesture.x = event.clientX;
    gesture.y = event.clientY;
  });
  function endDrag(event) {
    if (gesture?.id !== event.pointerId) return;
    gesture = undefined;
    delete canvas.dataset.dragging;
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, endDrag);

  function resetView() {
    azimuth = .12;
    tilt = 0;
    requestDraw();
  }

  canvas.addEventListener('keydown', event => {
    const arrows = { ArrowLeft: [.14, 0], ArrowRight: [-.14, 0], ArrowUp: [0, .11], ArrowDown: [0, -.11] };
    if (event.key === 'Home') resetView();
    else if (Object.hasOwn(arrows, event.key)) rotate(...arrows[event.key]);
    else return;
    event.preventDefault();
  });
  reset.addEventListener('click', resetView);
  host.addEventListener('desk-view', onView);
  host.addEventListener('desk-selection', onSelection);

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    disposed = true;
    cancelAnimationFrame(frame);
    sizing.disconnect();
    host.removeEventListener('desk-view', onView);
    host.removeEventListener('desk-selection', onSelection);
    fallback.querySelector('.drawer-fascia').append(handleButton);
    for (const button of [handleButton, ...coverButtons]) button.removeAttribute('style');
    canvas.remove();
    controls.hidden = true;
    delete host.dataset.orbit;
    renderer.dispose();
    reflection.dispose();
    host.dispatchEvent(new Event('desk-fallback'));
  }, { once: true });

  requestDraw();
}

try {
  createOrbit(stage);
} catch (error) {
  console.warn('The interactive desk is unavailable. Showing the static desk.', error);
}
