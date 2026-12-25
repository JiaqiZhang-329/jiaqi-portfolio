import { sleeveArt } from './sleeves.js?v=card-2';
import * as T from './vendor/three.module.min.js';
import { projects } from './projects.js?v=card-2';

const { PI } = Math;
const textureLoader = new T.TextureLoader();

function textureURL(file) {
  if (typeof LOCAL_TEXTURES !== 'undefined') return LOCAL_TEXTURES[file];
  return './assets/' + file;
}

function texture(file, onChange) {
  const image = textureLoader.load(textureURL(file), onChange);
  image.colorSpace = T.SRGBColorSpace;
  image.anisotropy = 4;
  return image;
}

function material(color, roughness = .6, metalness = 0, options = {}) {
  return new T.MeshStandardMaterial({ color, roughness, metalness, ...options });
}

function group(parent, x = 0, y = 0, z = 0) {
  const object = new T.Group();
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function mesh(parent, geometry, surface, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, surface);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function roundedShape(width, height, radius) {
  const x = width / 2;
  const y = height / 2;
  const r = Math.min(radius, x, y);
  const shape = new T.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r);
  shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r);
  shape.quadraticCurveTo(-x, -y, -x + r, -y);
  return shape;
}

function solid(shape, depth, bevel) {
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: Math.max(.001, depth - 2 * bevel),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geometry.translate(0, 0, bevel - depth / 2);
  return geometry;
}

function block(parent, surface, w, h, d, x, y, z, corner = 0) {
  const bevel = Math.min(corner * .3, h * .24, d * .24);
  const geometry = corner
    ? solid(roundedShape(w - 2 * bevel, h - 2 * bevel, corner), d, bevel)
    : new T.BoxGeometry(w, h, d);
  return mesh(parent, geometry, surface, x, y, z);
}

function trayShape(parent, surface, w, h, d, x, y, z, corner = .04) {
  const bevel = Math.min(corner * .2, h * .24);
  const geometry = solid(roundedShape(w - 2 * bevel, d - 2 * bevel, corner), h, bevel);
  geometry.rotateX(-PI / 2);
  return mesh(parent, geometry, surface, x, y, z);
}

function cylinder(parent, surface, radius, height, x, y, z, alongZ = false) {
  const object = mesh(parent, new T.CylinderGeometry(radius, radius, height, 32), surface, x, y, z);
  if (alongZ) object.rotation.x = PI / 2;
  return object;
}

function ring(parent, surface, radius, width, x, y, z) {
  return mesh(parent, new T.TorusGeometry(radius, width, 9, 42), surface, x, y, z);
}

function cord(parent, surface, radius, points, segments = 42, closed = false) {
  const path = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)), closed);
  return mesh(parent, new T.TubeGeometry(path, segments, radius, 8, closed), surface);
}

function decal(parent, image, w, h, x, y, z, horizontal = false, originalColor = false) {
  const textureOptions = { map: image, polygonOffset: true, polygonOffsetFactor: -1 };
  const surface = originalColor
    ? new T.MeshBasicMaterial({ ...textureOptions, toneMapped: false })
    : material('#ffffff', .82, 0, textureOptions);
  const plane = mesh(parent, new T.PlaneGeometry(w, h), surface, x, y, z);
  plane.castShadow = false;
  if (horizontal) plane.rotation.x = -PI / 2;
  return plane;
}

function drawTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const image = new T.CanvasTexture(canvas);
  image.colorSpace = T.SRGBColorSpace;
  image.anisotropy = 4;
  return image;
}

let contactTexture;
function groundContact(parent, width, depth, y, opacity, z = 0) {
  contactTexture ??= drawTexture(128, 128, context => {
    const falloff = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    falloff.addColorStop(0, 'rgba(55,44,35,.44)');
    falloff.addColorStop(.50, 'rgba(55,44,35,.20)');
    falloff.addColorStop(1, 'rgba(55,44,35,0)');
    context.fillStyle = falloff;
    context.fillRect(0, 0, 128, 128);
  });
  const surface = new T.MeshBasicMaterial({ map: contactTexture, opacity, transparent: true, depthWrite: false });
  const contact = new T.Mesh(new T.PlaneGeometry(width, depth), surface);
  contact.rotation.x = -PI / 2;
  contact.position.set(0, y, z);
  parent.add(contact);
}

function woodFinish(onChange) {
  const wood = new T.MeshPhysicalMaterial({
    color: '#fffdfa', roughness: .65, clearcoat: .23, clearcoatRoughness: .48,
  });
  const grain = texture('ivory-painted-ash.jpg', () => {
    const pores = drawTexture(1024, 683, context => {
      context.filter = 'grayscale(1) contrast(1.6)';
      context.drawImage(grain.image, 0, 0, 1024, 683);
    });
    pores.colorSpace = T.NoColorSpace;
    wood.bumpMap = pores;
    wood.bumpScale = .026;
    wood.needsUpdate = true;
    onChange();
  });
  wood.map = grain;
  return wood;
}

function alignWoodGrain(object) {
  const { geometry } = object;
  geometry.computeBoundingBox();
  const min = geometry.boundingBox.min.toArray();
  const size = geometry.boundingBox.getSize(new T.Vector3()).toArray();
  const positions = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  const point = new T.Vector3();
  const normal = new T.Vector3();

  for (let index = 0; index < positions.count; index++) {
    point.fromBufferAttribute(positions, index);
    normal.fromBufferAttribute(normals, index);
    const axes = [0, 1, 2].sort((a, b) => Math.abs(normal.getComponent(a)) - Math.abs(normal.getComponent(b)));
    const [along, across] = axes.slice(0, 2).sort((a, b) => size[b] - size[a]);
    const span = Math.min(1, size[along] / 7);
    const width = Math.min(1, size[across] / 2.8);
    uv.setXY(index,
      .33 * (1 - span) + (point.getComponent(along) - min[along]) / size[along] * span,
      .58 * (1 - width) + (point.getComponent(across) - min[across]) / size[across] * width,
    );
  }
}

function buildDrawer(desk, paint) {
  const drawer = group(desk, 0, 0, 0);
  const inside = material('#e4dac8', .86);
  const rim = paint;
  trayShape(drawer, inside, 6.53, .1, 2.5, 0, 1.76, .04);
  block(drawer, rim, 6.53, .58, .12, 0, 2.06, -1.16, .015);
  block(drawer, paint, 6.58, .68, .14, 0, 2.1, 1.32, .035);
  for (const x of [-3.22, 3.22]) block(drawer, rim, .12, .58, 2.46, x, 2.06, .03, .016);
  block(drawer, rim, 6.39, .48, .09, 0, 2.02, .045, .016);
  for (const x of [-1.065, 1.065]) block(drawer, rim, .09, .5, 2.4, x, 2.03, .04, .016);

  const nickel = material('#a29b8c', .28, .83);
  const mountRim = material('#777269', .33, .82);
  for (const x of [-.33, .33]) {
    cylinder(drawer, nickel, .095, .044, x, 2.16, 1.41, true);
    ring(drawer, mountRim, .073, .0035, x, 2.16, 1.435);
    cylinder(drawer, nickel, .043, .086, x, 2.16, 1.451, true);
  }
  cord(drawer, nickel, .035, [
    [-.33, 2.16, 1.47], [-.29, 2.025, 1.49], [-.15, 1.99, 1.50],
    [.15, 1.99, 1.50], [.29, 2.025, 1.49], [.33, 2.16, 1.47],
  ]);
  const handle = group(drawer, 0, 2.06, 1.52);
  const projectSlots = ['healing', 'scentsory', 'oak', 'trailence', 'insync', 'careflow'];
  const albums = {};
  projectSlots.forEach((id, index) => {
    const project = projects[id];
    const sleeve = group(drawer, (index % 3 - 1) * 2.14, 2.09, index < 3 ? -.60 : .66);
    sleeve.rotation.x = -.99;
    sleeve.rotation.y = [-.034, .02, -.008, .027, -.018, .016][index];
    const spine = new T.MeshPhysicalMaterial({
      color: project.spine, roughness: .38, clearcoat: .75, clearcoatRoughness: .24,
    });
    const rim = material(project.rim, .37, .28);
    block(sleeve, spine, 1.32, 1.32, .107, 0, 0, 0, .026);
    block(sleeve, rim, 1.29, 1.29, .011, 0, 0, .052, .017);
    block(sleeve, material(project.color, .76), 1.264, 1.264, .018, 0, 0, .057, .012);
    const image = new T.CanvasTexture(sleeveArt(id));
    image.colorSpace = T.SRGBColorSpace;
    image.anisotropy = 4;
    decal(sleeve, image, 1.246, 1.246, 0, 0, .067, false, true);
    albums[id] = { sleeve, anchor: group(sleeve, 0, .11, .069) };
  });
  return { drawer, handle, albums };
}

function cameraProp(desk, onChange) {
  const camera = group(desk, -2.38, 2.66, -.63);
  camera.rotation.y = -.15;
  camera.scale.setScalar(.91);
  groundContact(camera, 1.27, 1.01, .004, .77);
  const plastic = new T.MeshPhysicalMaterial({
    color: '#eae9e1', roughness: .47, clearcoat: .27, clearcoatRoughness: .42,
  });
  const seam = material('#d3d2c8', .62);
  const dark = material('#222427', .34);

  const outline = new T.Shape();
  outline.moveTo(-.338, .022);
  outline.quadraticCurveTo(-.426, .023, -.433, .107);
  outline.quadraticCurveTo(-.44, .181, -.434, .251);
  outline.lineTo(-.425, .727);
  outline.quadraticCurveTo(-.419, .847, -.326, .848);
  outline.lineTo(.333, .848);
  outline.quadraticCurveTo(.422, .848, .426, .736);
  outline.lineTo(.434, .252);
  outline.quadraticCurveTo(.444, .171, .43, .107);
  outline.quadraticCurveTo(.414, .022, .337, .022);
  outline.closePath();

  const lowerHousing = solid(outline, .631, .019);
  lowerHousing.scale(1, .82, 1);
  mesh(camera, lowerHousing, plastic, 0, 0, .004);

  // The top is level. The right shoulder is extended along the depth axis.
  const topPlan = new T.Shape();
  topPlan.moveTo(-.342, -.302);
  topPlan.lineTo(.35, -.302);
  topPlan.quadraticCurveTo(.419, -.302, .423, -.226);
  topPlan.lineTo(.418, .423);
  topPlan.quadraticCurveTo(.416, .525, .352, .543);
  topPlan.lineTo(.241, .543);
  topPlan.quadraticCurveTo(.192, .541, .177, .491);
  topPlan.lineTo(.135, .35);
  topPlan.quadraticCurveTo(.123, .314, .079, .314);
  topPlan.lineTo(-.34, .314);
  topPlan.quadraticCurveTo(-.418, .313, -.418, .238);
  topPlan.lineTo(-.418, -.227);
  topPlan.quadraticCurveTo(-.417, -.302, -.342, -.302);
  topPlan.closePath();
  mesh(camera, solid(topPlan, .208, .017).rotateX(-PI / 2), plastic, 0, .761, 0);

  const photograph = texture('polaroid-now-face.png', onChange);
  const face = new T.ShapeGeometry(outline, 18);
  const facePositions = face.attributes.position;
  const faceUV = face.attributes.uv;
  for (let index = 0; index < facePositions.count; index++) {
    faceUV.setXY(index, .5 + facePositions.getX(index) / .884, facePositions.getY(index) / .873);
  }
  const faceMaterial = material('#ffffff', .54, 0, { map: photograph, alphaTest: .48 });
  const print = mesh(camera, face, faceMaterial, 0, 0, .325);
  print.castShadow = false;

  const lensX = .021;
  const lensY = .601;
  ring(camera, plastic, .176, .008, lensX, lensY, .335);
  const lensShape = new T.SphereGeometry(1, 28, 18).scale(.089, .089, .023);
  const lensPoints = lensShape.attributes.position;
  const lensUV = lensShape.attributes.uv;
  for (let index = 0; index < lensPoints.count; index++) {
    lensUV.setXY(index, .5 + (lensPoints.getX(index) + lensX) / .884, (lensPoints.getY(index) + lensY) / .873);
  }
  const lensGlass = new T.MeshPhysicalMaterial({
    map: photograph, roughness: .32, clearcoat: .72, clearcoatRoughness: .18,
  });
  mesh(camera, lensShape, lensGlass, lensX, lensY, .33);

  block(camera, plastic, .77, .185, .666, 0, .136, -.025, .054);
  block(camera, seam, .69, .013, .645, 0, .214, -.027, .013);
  block(camera, plastic, .656, .57, .018, 0, .515, -.337, .055);
  block(camera, seam, .65, .014, .009, 0, .256, -.348, .009);
  block(camera, dark, .102, .049, .012, -.185, .658, -.35, .011);
  for (const y of [.246, .268]) {
    block(camera, seam, .007, .01, .39, -.448, y, -.006, .004);
    block(camera, seam, .007, .01, .39, .448, y, -.006, .004);
  }
}

function perfumeProp(desk) {
  const bottle = group(desk, 2.53, 2.66, -.78);
  bottle.rotation.y = -.08;
  groundContact(bottle, .74, .72, .003, .70);
  const glass = new T.MeshPhysicalMaterial({
    color: '#fffbf2', roughness: .16, metalness: 0, clearcoat: .88,
    transmission: .79, thickness: .088, ior: 1.46,
    attenuationColor: '#f7e6c6', attenuationDistance: .42,
  });
  const honey = material('#ece1bc', .26, .09);
  const fluting = material('#f1e9d5', .20, .22);
  const brass = material('#c1a477', .24, .79);
  const cap = material('#ece4d6', .82);
  cylinder(bottle, glass, .233, .69, 0, .35, 0);
  cylinder(bottle, honey, .218, .54, 0, .31, 0);
  cylinder(bottle, glass, .24, .065, 0, .069, 0);
  for (let index = 0; index < 32; index++) {
    const angle = index * 2 * PI / 32;
    cylinder(bottle, fluting, .0105, .63, Math.cos(angle) * .226, .36, Math.sin(angle) * .226);
  }
  cylinder(bottle, brass, .133, .074, 0, .729, 0);
  cylinder(bottle, cap, .133, .248, 0, .879, 0);
  const capRim = ring(bottle, brass, .131, .0065, 0, 1.009, 0);
  capRim.rotation.x = PI / 2;
  const label = drawTexture(276, 380, context => {
    const paper = context.createLinearGradient(0, 0, 276, 0);
    paper.addColorStop(0, '#e7ddc9');
    paper.addColorStop(.52, '#f3eadd');
    paper.addColorStop(1, '#e9decb');
    context.fillStyle = paper;
    context.fillRect(0, 0, 276, 380);
    context.strokeStyle = '#d5c8b5';
    context.strokeRect(7, 8, 262, 360);
    context.textAlign = 'center';
    context.fillStyle = '#8d6c3e';
    context.font = '27px Georgia';
    context.fillText('ATELIER', 138, 94);
    context.fillText('DES FLEURS', 138, 124);
    context.fillStyle = '#302b22';
    context.font = '20px sans-serif';
    context.fillText('CEDRUS', 138, 212);
  });
  const curvedLabel = new T.CylinderGeometry(.245, .245, .43, 24, 1, true, -.74, 1.48);
  const labelMesh = mesh(bottle, curvedLabel, material('#ffffff', .77, 0, { map: label }), 0, .405, 0);
  labelMesh.castShadow = false;
}

function listeningProp(desk, onChange) {
  const pod = group(desk, -1.87, 2.67, .66);
  pod.rotation.y = -.21;
  groundContact(pod, .71, 1.00, .004, .63);
  const aluminum = material('#c3c8cb', .24, .74);
  const face = material('#c9cbca', .36, .38);
  const white = material('#eeeae1', .55);
  trayShape(pod, aluminum, .45, .118, .72, 0, .06, 0, .084);
  trayShape(pod, face, .426, .035, .69, 0, .123, 0, .076);
  trayShape(pod, material('#192226', .32), .361, .012, .269, 0, .149, -.165, .02);
  decal(pod, texture('ipod-display.jpg', onChange), .331, .23, 0, .159, -.165, true);
  cylinder(pod, white, .139, .012, 0, .153, .155);
  const wheel = drawTexture(128, 128, context => {
    context.fillStyle = '#e9e7e0';
    context.fillRect(0, 0, 128, 128);
    context.fillStyle = '#656763';
    context.textAlign = 'center';
    context.font = 'bold 11px sans-serif';
    context.fillText('MENU', 64, 18);
    context.font = '11px sans-serif';
    context.fillText('◀◀', 20, 67);
    context.fillText('▶▶', 108, 67);
    context.fillText('▶Ⅱ', 64, 114);
  });
  const wheelFace = mesh(pod, new T.CircleGeometry(.136, 36), material('#ffffff', .54, 0, { map: wheel }), 0, .160, .155);
  wheelFace.rotation.x = -PI / 2;
  wheelFace.castShadow = false;
  cylinder(pod, aluminum, .048, .013, 0, .161, .155);
  cylinder(pod, white, .03, .114, .095, .067, -.363, true);
  cord(pod, white, .011, [
    [.095,.077,-.415], [.032,.04,-.57], [-.38,.027,-.64], [-.59,.026,-.49],
    [-.42,.026,-.24], [-.13,.029,-.31], [-.31,.028,-.44], [-.64,.026,-.19],
    [-.71,.027,.17], [-.44,.028,.32], [-.17,.026,.3], [-.1,.028,.49],
  ], 68);
  cord(pod, white, .0095, [[-.44,.028,.32],[-.55,.028,.49],[-.42,.028,.58],[-.32,.035,.55]]);
  for (const [x, z, turn] of [[-.10,.49,-.45],[-.32,.55,.48]]) {
    const bud = group(pod, x, .042, z);
    bud.rotation.y = turn;
    trayShape(bud, white, .058, .035, .139, 0, .012, 0, .025);
    const ear = mesh(bud, new T.SphereGeometry(.043, 16, 10), white, 0, .029, .065);
    ear.scale.set(1, .8, 1.12);
    const grille = mesh(bud, new T.SphereGeometry(.019, 12, 8), material('#343332', .66), 0, .034, .10);
    grille.scale.set(1, .72, .38);
  }
}

function bookProp(desk) {
  const book = group(desk, .17, 2.664, .43);
  book.rotation.y = .105;
  groundContact(book, 2.43, 1.65, .006, .63);
  const binding = new T.MeshPhysicalMaterial({
    color: '#5d2631', roughness: .67, sheen: .4, sheenColor: '#6e3941',
  });
  const spine = material('#4a1926', .59);
  const pageEdge = material('#e6dbc8', .95);
  const gold = material('#a68c58', .30, .82);
  const edgeTexture = drawTexture(256, 96, context => {
    context.fillStyle = '#e8dfce';
    context.fillRect(0, 0, 256, 96);
    for (let row = 0; row < 36; row++) {
      const shade = .11 + .1 * (Math.sin(row * 2.5) + 1);
      context.fillStyle = 'rgba(110,90,63,' + shade + ')';
      context.fillRect(0, row * 2.7, 256, row % 4 === 0 ? 1.0 : .4);
    }
  });
  for (const side of [-1, 1]) {
    const leaf = group(book, .52 * side, .037, 0);
    leaf.rotation.z = -.019 * side;
    trayShape(leaf, binding, 1.045, .048, 1.21, 0, .024, 0, .067);
    trayShape(leaf, pageEdge, .952, .086, 1.107, -.01 * side, .086, 0, .046);
    decal(leaf, edgeTexture, .896, .070, -.01 * side, .089, .555);
    const sheetMap = drawTexture(256, 300, context => {
      const light = context.createLinearGradient(side < 0 ? 256 : 0, 0, side < 0 ? 0 : 256, 0);
      light.addColorStop(0, '#d5cbbb');
      light.addColorStop(.10, '#eee7d8');
      light.addColorStop(.28, '#fbf6ea');
      light.addColorStop(1, '#f7f0e3');
      context.fillStyle = light;
      context.fillRect(0, 0, 256, 300);
      for (let i = 0; i < 1650; i++) {
        const x = (i * 117.17) % 256;
        const y = (i * 79.24) % 300;
        context.fillStyle = i % 3 ? '#8270520c' : '#ffffff4c';
        context.fillRect(x, y, 1 + i % 3, .4);
      }
    });
    const sheet = new T.PlaneGeometry(.948, 1.106, 20, 8).rotateX(-PI / 2);
    const positions = sheet.attributes.position;
    for (let index = 0; index < positions.count; index++) {
      const x = positions.getX(index);
      const inward = .5 - x * side / .948;
      positions.setY(index, .041 * Math.pow(inward, 4) + .004 * Math.sin(x * 7 * side));
    }
    sheet.computeVertexNormals();
    mesh(leaf, sheet, material('#ffffff', .94, 0, { map: sheetMap, side: T.DoubleSide }), -.01 * side, .137, 0);
    const clip = group(leaf, .470 * side, .153, -.19 * side);
    block(clip, gold, .136, .072, .167, 0, .004, 0, .017);
    for (const lift of [0, .022]) {
      cord(clip, gold, .0085, [
        [.02*side,.04+lift,-.072],[.103*side,.042+lift,-.049],
        [.178*side,.045+lift,-.077],[.199*side,.039+lift,0],
        [.178*side,.045+lift,.077],[.103*side,.042+lift,.049],[.02*side,.04+lift,.072],
      ], 28);
    }
  }
  trayShape(book, spine, .076, .05, 1.193, 0, .054, 0, .022);
  const ribbon = trayShape(book, material('#928169', .94), .051, .009, .184, -.025, .078, .615, .01);
  ribbon.rotation.y = -.21;
}

function penProps(desk) {
  const gelPen = group(desk, 1.49, 2.658, .43);
  gelPen.rotation.y = -.05;
  groundContact(gelPen, .17, 1.35, .003, .5);

  const frosted = new T.MeshPhysicalMaterial({
    color: '#dfded4', transmission: .56, thickness: .02, roughness: .32, ior: 1.43,
  });
  const translucentCap = new T.MeshPhysicalMaterial({
    color: '#c6c8bd', transmission: .38, thickness: .025, roughness: .33,
  });
  const refill = material('#333a3d', .44);
  cylinder(gelPen, frosted, .039, 1.08, 0, .046, .015, true);
  cylinder(gelPen, refill, .019, .69, 0, .046, -.035, true);
  cylinder(gelPen, refill, .026, .19, 0, .048, -.466, true);
  cylinder(gelPen, translucentCap, .046, .32, 0, .05, -.44, true);
  cylinder(gelPen, translucentCap, .043, .057, 0, .05, .547, true);
  cord(gelPen, translucentCap, .009, [
    [0, .091, -.565], [0, .111, -.509], [0, .11, -.376], [0, .094, -.337],
  ], 18);

  const gelPenLabel = drawTexture(150, 30, context => {
    context.fillStyle = '#ded7c3';
    context.fillRect(0, 0, 150, 30);
    context.fillStyle = '#3d3c37';
    context.font = '12px sans-serif';
    context.fillText('MUJI   GEL INK   0.5', 6, 20);
  });
  decal(gelPen, gelPenLabel, .29, .048, 0, .087, .19, true).rotation.z = PI / 2;

  const mildliner = group(desk, 1.72, 2.658, .40);
  mildliner.rotation.y = .09;
  groundContact(mildliner, .19, 1.39, .003, .54);
  const ivory = material('#e9e8e0', .54);
  const gray = material('#929795', .49);
  cylinder(mildliner, ivory, .051, .91, 0, .058, .02, true);
  cylinder(mildliner, ivory, .056, .29, 0, .058, -.44, true);
  cylinder(mildliner, gray, .054, .054, 0, .058, -.571, true);
  cylinder(mildliner, ivory, .054, .19, 0, .058, .492, true);
  cylinder(mildliner, gray, .05, .042, 0, .058, .587, true);
  cylinder(mildliner, gray, .054, .014, 0, .058, .369, true);
  cord(mildliner, gray, .012, [
    [0, .097, -.572], [0, .123, -.526], [0, .124, -.391], [0, .105, -.326],
  ], 22);
  const printing = drawTexture(240, 42, context => {
    context.fillStyle = '#e9e8e0';
    context.fillRect(0, 0, 240, 42);
    context.fillStyle = '#363c3d';
    context.font = '17px sans-serif';
    context.fillText('M I L D L I N E R', 21, 21);
    context.font = '8px sans-serif';
    context.fillText('ZEBRA   ·   DOUBLE ENDED', 22, 34);
  });
  decal(mildliner, printing, .48, .073, 0, .11, .014, true).rotation.z = PI / 2;
}

function watercolorProp(desk, onChange) {
  const paintbox = group(desk, 2.67, 2.667, .76);
  paintbox.rotation.y = -.13;
  groundContact(paintbox, 1.51, .89, .005, .74);
  const porcelain = material('#e8e4d7', .53, .09);
  trayShape(paintbox, material('#aeb0a7', .36, .72), 1.27, .075, .64, 0, .04, 0, .047);
  trayShape(paintbox, porcelain, 1.23, .034, .604, 0, .088, 0, .041);
  const accents = ['#333234','#454653','#37324a','#501e25','#723525','#815727',
    '#3e382c','#24342a','#2e3750','#57272a','#b94917','#d48316',
    '#4d483c','#357052','#343c38','#9b3225','#bb5f25','#a5a126',
    '#58574f','#312e4a','#3c222a','#7b4230','#735443','#9ab2a9'];
  accents.forEach((color, i) => {
    const x = ((i % 6) - 2.5) * .199;
    const z = (Math.floor(i / 6) - 1.5) * .142;
    trayShape(paintbox, porcelain, .187, .026, .133, x, .107, z, .018);
    trayShape(paintbox, material(color, .54), .145, .013, .101, x, .126, z, .017);
  });
  const source = new Image();
  source.onload = () => {
    for (let index = 0; index < accents.length; index++) {
      const column = index % 6;
      const row = Math.floor(index / 6);
      const pigment = drawTexture(64, 48, context => {
        context.drawImage(source, 20 + column * 130, 16 + row * 91, 86, 55, 0, 0, 64, 48);
      });
      decal(paintbox, pigment, .142, .099, (column - 2.5) * .199, .135, (row - 1.5) * .142, true);
    }
    onChange();
  };
  source.src = textureURL('paint-pans.jpg');
}

function sunglassesProp(desk) {
  const glasses = group(desk, -.93, 2.66, -.73);
  glasses.rotation.y = .27;
  groundContact(glasses, 1.06, .99, .004, .54, -.16);
  const acetate = new T.MeshPhysicalMaterial({
    color: '#171619', roughness: .27, clearcoat: .76, clearcoatRoughness: .12,
  });
  const lenses = new T.MeshPhysicalMaterial({
    color: '#272c2f', metalness: .17, roughness: .17, clearcoat: .85, clearcoatRoughness: .18,
  });
  const hardware = material('#b9b6aa', .27, .82);
  for (const side of [-1, 1]) {
    const lens = group(glasses, side * .222, .161, .11);
    lens.rotation.z = -.10 * side;
    lens.rotation.x = -.16;
    const boundary = [];
    for (let i = 0; i < 19; i++) {
      const a = i / 19 * 2 * PI;
      boundary.push([.21 * Math.cos(a), .112 * Math.sin(a) + .016 * Math.cos(a) * side, 0]);
    }
    cord(lens, acetate, .027, boundary, 44, true);
    const sunglassLens = mesh(lens, new T.SphereGeometry(1, 24, 16), lenses);
    sunglassLens.scale.set(.21, .112, .018);
    for (const [offset, y] of [[-.009, .02], [.009, .037], [-.005, .054]]) {
      cylinder(lens, hardware, .0072, .009, (.19 + offset) * side, y, .023, true);
    }
    cord(glasses, acetate, .025, [
      [.415*side,.204,.097],[.449*side,.202,-.018],[.44*side,.183,-.39],
      [.42*side,.141,-.52],[.405*side,.046,-.58],[.39*side,.034,-.61],
    ]);
    for (const y of [.196, .217]) {
      block(glasses, hardware, .009, .008, .075, .473 * side, y, -.052, .003);
    }
  }
  cord(glasses, acetate, .024, [[-.061,.194,.12],[-.024,.223,.113],[.025,.223,.113],[.061,.194,.12]], 16);
}

export function buildDesk(scene, onChange) {
  const desk = group(scene);
  const paint = woodFinish(onChange);
  trayShape(desk, paint, 7, .135, 2.76, 0, 2.59, -.027, .045);
  for (const x of [-3.32, 3.32]) {
    for (const z of [-1.21, 1.16]) {
      const post = block(desk, paint, .225, 2.5, .23, x, 1.255, z, .027);
      post.rotation.z = Math.sign(x) * .012;
    }
    block(desk, paint, .13, .65, 2.32, x, 2.21, -.03, .024);
  }
  block(desk, paint, 6.60, .65, .14, 0, 2.21, -1.23, .017);
  block(desk, paint, 6.57, .094, .115, 0, 2.47, 1.222, .012);
  for (const x of [-3.32, 3.32]) {
    for (const z of [-1.21, 1.16]) {
      const legFoot = group(desk, x, 0, z);
      groundContact(legFoot, .68, .59, .002, .53);
    }
  }
  const interaction = buildDrawer(desk, paint);
  desk.traverse(object => {
    if (object.isMesh && object.material === paint) alignWoodGrain(object);
  });
  cameraProp(desk, onChange);
  perfumeProp(desk);
  listeningProp(desk, onChange);
  bookProp(desk);
  penProps(desk);
  watercolorProp(desk, onChange);
  sunglassesProp(desk);
  return interaction;
}
