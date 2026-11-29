import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { VESSELS, DEFAULT_VESSEL_INDEX } from '../data/vessels.js';
import { SuikaAudio } from './sound.js?v=studio-controls';
import { FRUIT_TIERS, RARE_VARIANTS, SuikaPhysicsWorld, FireworkSystem } from './suika.js?v=studio-controls';
import { PublicationsMuseum } from './museum.js?v=painting-palettes';
import { AboutNewspaper } from './about.js?v=3099f7b';
import { photograph } from './snapshot.js?v=portrait-crop';

// ============================================================================
// DOM REFERENCES
// ============================================================================
const glCanvas = document.getElementById('gl-canvas');
const navButtons = Array.from(document.querySelectorAll('.nav-btn'));
const vesselBarEl = document.getElementById('vessel-bar');
const brandMarkEl = document.getElementById('brand-mark');
const achToastEl = document.getElementById('achievement-toast');
const achIconEl = document.getElementById('ach-icon');
const achTitleEl = document.getElementById('ach-title');
const achDescEl = document.getElementById('ach-desc');

const contactEmail = document.getElementById('contact-email').textContent.trim();
const copyNotice = document.getElementById('copy-notice');
let copyTimer;
async function copyEmail() {
  let copied = false;
  try {
    await navigator.clipboard.writeText(contactEmail);
    copied = true;
  } catch {
    const previousFocus = document.activeElement;
    const input = document.createElement('textarea');
    input.value = contactEmail;
    input.readOnly = true;
    input.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(input);
    try {
      input.select();
      copied = document.execCommand('copy');
    } catch {
      copied = false;
    } finally {
      input.remove();
      previousFocus?.focus({ preventScroll: true });
    }
  }
  clearTimeout(copyTimer);
  copyNotice.textContent = copied ? 'Email address copied' : 'Copy manually: ' + contactEmail;
  copyTimer = setTimeout(() => { copyNotice.textContent = ''; }, copied ? 2000 : 5000);
}
document.querySelectorAll('[data-copy-email]').forEach(button => button.addEventListener('click', copyEmail));

function savePreference(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}

let muted = false;
try { muted = localStorage.getItem('portfolio-sound') === 'off'; } catch {}
const audio = new SuikaAudio(muted);
const soundButton = document.getElementById('sound-toggle');
function updateSoundButton() {
  soundButton.setAttribute('aria-pressed', String(!audio.muted));
  soundButton.title = audio.muted ? 'Enable sound' : 'Mute sound';
}
updateSoundButton();
soundButton.addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  savePreference('portfolio-sound', audio.muted ? 'off' : 'on');
  updateSoundButton();
});
const physics = new SuikaPhysicsWorld();

let activeSection = 'home';

function setActiveNavButton(section) {
  activeSection = section;
  syncHomeLoop();
  navButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.section === section);
  });
}

const museum = new PublicationsMuseum({
  getHomePhoto: () => captureHomeSnapshot().catch(() => lastHomePhoto),
  onExitToHome: () => {
    document.body.classList.remove('is-museum');
    setActiveNavButton('home');
  },
});

const about = new AboutNewspaper({
  onExitToHome: () => {
    document.body.classList.remove('is-about');
    setActiveNavButton('home');
  },
});

let preparingPage = false;
let lastHomePhoto = '';
let lastGalleryPhoto = '';
const paintingTitles = {
  home: [
    { title: 'The Last Fruit Supper', reference: 'The Last Supper · Leonardo da Vinci', palette: 'last-supper' },
    { title: 'The Birth of Watermelon', reference: 'The Birth of Venus · Sandro Botticelli', palette: 'birth-of-venus' },
    { title: 'The Persistence of Gravity', reference: 'The Persistence of Memory · Salvador Dalí', palette: 'persistence-of-memory' },
    { title: 'The Glass of Apples', reference: 'The Basket of Apples · Paul Cézanne', palette: 'basket-of-apples' },
    { title: 'The Fruit Gleaners', reference: 'The Gleaners · Jean-François Millet', palette: 'gleaners' },
    { title: 'The Creation of a Melon', reference: 'The Creation of Adam · Michelangelo', palette: 'creation-of-adam' },
    { title: 'The Weeping Watermelon', reference: 'Weeping Woman · Pablo Picasso', palette: 'weeping-woman' },
    { title: 'Girl with a Pear Earring', reference: 'Girl with a Pearl Earring · Johannes Vermeer', palette: 'pearl-earring' },
  ],
  paper: [
    { title: 'The Persistence of Newsprint', reference: 'The Persistence of Memory · Salvador Dalí', palette: 'persistence-of-memory' },
    { title: 'Impression, Morning Edition', reference: 'Impression, soleil levant · Claude Monet', palette: 'impression-sunrise' },
    { title: 'The Starry Byline', reference: 'The Starry Night · Vincent van Gogh', palette: 'starry-night' },
    { title: 'A Sunday Afternoon at the Newsstand', reference: 'A Sunday on La Grande Jatte · Georges Seurat', palette: 'grande-jatte' },
    { title: 'The Song of the Typewriter', reference: 'At the Café-Concert: The Song of the Dog · Edgar Degas', palette: 'song-of-the-dog' },
    { title: 'Late Edition at the Moulin de la Galette', reference: 'Bal du moulin de la Galette · Pierre-Auguste Renoir', palette: 'moulin-de-la-galette' },
    { title: 'The Night Watch at the Copy Desk', reference: 'The Night Watch · Rembrandt van Rijn', palette: 'night-watch' },
    { title: 'The Deadline Scream', reference: 'The Scream · Edvard Munch', palette: 'scream' },
  ],
};
const previousTitle = {};
function nextPaintingTitle(source) {
  const options = paintingTitles[source].filter(title => title !== previousTitle[source]);
  previousTitle[source] = options[Math.floor(Math.random() * options.length)];
  return previousTitle[source];
}

function captureHomeSnapshot() {
  renderer.render(scene, camera);
  return photograph('home', { studioFrame: glCanvas.toDataURL('image/png') });
}

async function openPublicationsMuseum() {
  if (preparingPage || museum.active || museum.transitioning || about.transitioning) return;
  preparingPage = true;
  syncHomeLoop();
  try {
    const fromPaper = about.active;
    const vesselName = VESSELS[state.activeVessel].vesselName;
    const snapshot = fromPaper ? await photograph('about') : await captureHomeSnapshot();
    if (about.transitioning || fromPaper !== about.active) return;
    if (!fromPaper) lastHomePhoto = snapshot;
    museum.prevImgEl.src = snapshot;
    await museum.prevImgEl.decode();
    if (about.transitioning || fromPaper !== about.active) return;
    museum.enter(snapshot, {
      ...nextPaintingTitle(fromPaper ? 'paper' : 'home'),
      fromPaper,
      medium: fromPaper ? 'typewriter on paper' : 'Fruit in ' + vesselName.toLowerCase().replace(/^klein\b/, 'Klein'),
    });
    if (fromPaper) about.closeImmediate();
    document.body.classList.remove('is-about');
    document.body.classList.add('is-museum');
    setActiveNavButton('publications');
  } finally {
    preparingPage = false;
    syncHomeLoop();
  }
}

async function prepareNewspaperPhotos(fromGallery) {
  const homePhoto = fromGallery && lastHomePhoto ? lastHomePhoto : await captureHomeSnapshot();
  const galleryPhoto = fromGallery ? await photograph('publications')
    : lastGalleryPhoto || await photograph('publications', { firstExhibit: true });
  lastHomePhoto = homePhoto;
  lastGalleryPhoto = galleryPhoto;
  about.homeImgEl.src = homePhoto;
  about.pubImgEl.src = galleryPhoto;
  await Promise.all([about.homeImgEl.decode(), about.pubImgEl.decode()]);
}

about.readingLayout.addEventListener('change', ({ matches }) => {
  if (!matches && about.active) {
    prepareNewspaperPhotos(false).catch(error => console.warn('Could not refresh newspaper photos', error));
  }
});

async function openAboutNewspaper() {
  if (preparingPage || about.active || about.transitioning || museum.transitioning) return;
  preparingPage = true;
  syncHomeLoop();
  try {
    const fromGallery = museum.active;
    if (!about.readingLayout.matches) await prepareNewspaperPhotos(fromGallery);
    if (museum.transitioning || fromGallery !== museum.active) return;
    about.enter({
      source: fromGallery ? 'publications' : 'home',
      vesselName: VESSELS[state.activeVessel].vesselName,
      onFirstFrame() {
        if (fromGallery) museum.closeImmediate();
        document.body.classList.remove('is-museum');
        document.body.classList.add('is-about');
        setActiveNavButton('about');
      },
    });
  } finally {
    preparingPage = false;
    syncHomeLoop();
  }
}

// ============================================================================
// THREE.JS PHOTOREALISTIC PURE-WHITE STUDIO STAGE
// ============================================================================
const BG_COLOR = 0xf9fafb;
const renderer = new THREE.WebGLRenderer({
  canvas: glCanvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.setClearColor(BG_COLOR, 1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(BG_COLOR);
scene.fog = new THREE.Fog(BG_COLOR, 12, 26);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.85;

const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 60);
const BASE_CAM_LOOK = new THREE.Vector3(0.0, 1.04, 0.0);

const hemi = new THREE.HemisphereLight(0xffffff, 0xeef1f5, 0.98);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
keyLight.position.set(3.8, 7.8, 5.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 1.5;
keyLight.shadow.camera.far = 18;
const sLim = 4.8;
keyLight.shadow.camera.left = -sLim;
keyLight.shadow.camera.right = sLim;
keyLight.shadow.camera.top = sLim;
keyLight.shadow.camera.bottom = -sLim;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.radius = 3.2;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xf3f7ff, 0.72);
fillLight.position.set(-4.8, 3.8, 3.2);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffffff, 0.90);
rimLight.position.set(-1.2, 4.4, -5.6);
scene.add(rimLight);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.ShadowMaterial({ color: 0x161a20, opacity: 0.14 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = 0.0;
floor.receiveShadow = true;
scene.add(floor);

const themeButton = document.getElementById('theme-toggle');
function applyTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-pressed', String(dark));
  themeButton.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  scene.background.setHex(dark ? 0x171b20 : BG_COLOR);
  scene.fog.color.copy(scene.background);
  renderer.setClearColor(scene.background);
  hemi.intensity = dark ? 0.68 : 0.98;
  fillLight.color.setHex(dark ? 0xb5caff : 0xf3f7ff);
  rimLight.intensity = dark ? 1.45 : 0.90;
  floor.material.opacity = dark ? 0.42 : 0.14;
}
applyTheme(document.documentElement.dataset.theme === 'dark');
themeButton.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme !== 'dark');
  savePreference('portfolio-theme', document.documentElement.dataset.theme);
  lastHomePhoto = '';
  lastGalleryPhoto = '';
});

const fireworks = new FireworkSystem(scene);

// ============================================================================
// APP STATE
// ============================================================================
const state = {
  activeVessel: DEFAULT_VESSEL_INDEX,
  outgoingVessel: -1,
  slideProgress: 1,
  slideDir: 1,
  wobbleTimer: 99,
  lastSpawnAt: 0,
  spawnCooldownMs: 760,
  // Click-and-drag 360° orbit camera
  dragging: false,
  dragLastX: 0,
  dragLastY: 0,
  orbitYaw: 0,
  targetYaw: 0,
  orbitPitch: 0.24,
  targetPitch: 0.24,
  orbitDist: 7.25,
  targetDist: 7.25,
};

const loader = new GLTFLoader();
const vesselMeshes = new Array(VESSELS.length).fill(null);
const vesselModels = new Array(VESSELS.length).fill(null);
const fruitTemplates = new Array(FRUIT_TIERS.length).fill(null);
const rareTemplates = {};

// Boot Rapier3D WASM and register any already-loaded vessels & fruit hulls!
physics.init().then(() => {
  for (let i = 0; i < VESSELS.length; i++) {
    if (vesselModels[i]) {
      physics.registerVessel(i, vesselModels[i], VESSELS[i].materialSound, i === state.activeVessel, VESSELS[i].cavity);
    }
  }
  for (let t = 0; t < FRUIT_TIERS.length; t++) {
    if (fruitTemplates[t]) physics.registerFruitHull(t, fruitTemplates[t]);
  }
  for (const [key, cfg] of Object.entries(RARE_VARIANTS)) {
    if (rareTemplates[key]) physics.registerVariantHull(key, cfg.tier, rareTemplates[key]);
  }
});

// Load all 4 fruit GLBs & extract their true 3D ConvexHull colliders
FRUIT_TIERS.forEach((tier, idx) => {
  loader.load(
    tier.modelUrl,
    (gltf) => {
      fruitTemplates[idx] = gltf.scene;
      if (physics.ready) physics.registerFruitHull(idx, gltf.scene);
    },
    undefined,
    (err) => console.error('Failed to load fruit:', tier.modelUrl, err)
  );
});

// Load the alternate fruit models.
for (const [key, cfg] of Object.entries(RARE_VARIANTS)) {
  loader.load(
    cfg.modelUrl,
    (gltf) => {
      rareTemplates[key] = gltf.scene;
      if (physics.ready) physics.registerVariantHull(key, cfg.tier, gltf.scene);
    },
    undefined,
    (err) => console.error('Failed to load rare fruit:', cfg.modelUrl, err)
  );
}

// Load all 4 vessels & build their exact 3D Trimesh colliders in Rapier3D!
function loadVessel(idx) {
  const cfg = VESSELS[idx];
  loader.load(
    cfg.modelUrl,
    (gltf) => {
      const pivot = new THREE.Group();
      const model = gltf.scene;

      model.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.castShadow = !cfg.isGlass;
        obj.receiveShadow = true;

        if (cfg.isGlass && cfg.glassStyle === 'klein') {
          // Pure sign-invariant borosilicate glass ShaderMaterial for non-orientable Klein Bottle:
          // Uses |dot(N, V)| and |dot(N, H)| so +N and -N render identically (ZERO seam crack!)
          // and avoids RoomEnvironment's dark horizon band on the overhanging top arch!
          const kleinMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            vertexShader: `
              varying vec3 vWorldNormal;
              varying vec3 vWorldPos;
              varying vec3 vLocalPos;
              void main() {
                vLocalPos = position;
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vWorldPos = wp.xyz;
                vWorldNormal = normalize(mat3(modelMatrix) * normal);
                gl_Position = projectionMatrix * viewMatrix * wp;
              }
            `,
            fragmentShader: `
              varying vec3 vWorldNormal;
              varying vec3 vWorldPos;
              varying vec3 vLocalPos;
              void main() {
                vec3 N = normalize(vWorldNormal);
                vec3 V = normalize(cameraPosition - vWorldPos);
                // Sign-invariant orientation so non-orientable front/back sides match 100%!
                if (dot(N, V) < 0.0) N = -N;
                float ndv = clamp(dot(N, V), 0.0, 1.0);

                // Crisp borosilicate Fresnel contour (bright cool crystal edge on white studio!)
                float fres = pow(1.0 - ndv, 2.45);
                float sharpRim = pow(1.0 - ndv, 5.2);
                float baseRing = smoothstep(0.11, 0.0, vLocalPos.y) * (0.20 + 0.55 * fres);

                // Clean studio key + fill specular highlights (invariant to +N/-N, zero dark ceiling band!)
                vec3 L1 = normalize(vec3(3.8, 7.8, 5.2));
                vec3 L2 = normalize(vec3(-4.5, 4.2, 3.0));
                vec3 H1 = normalize(L1 + V);
                vec3 H2 = normalize(L2 + V);
                float spec1 = pow(abs(dot(N, H1)), 84.0) * 0.85;
                float spec2 = pow(abs(dot(N, H2)), 48.0) * 0.35;

                // Bright luminous studio-glass color palette (no muddy/dark areas anywhere)
                vec3 bodyCol = vec3(0.95, 0.98, 1.00);
                vec3 edgeCol = vec3(0.46, 0.57, 0.65);
                vec3 col = mix(bodyCol, edgeCol, clamp(fres * 0.78 + baseRing * 0.35, 0.0, 0.82));
                col += vec3(1.0, 1.0, 1.0) * (spec1 + spec2 + sharpRim * 0.22);

                float alpha = clamp(0.022 + fres * 0.56 + baseRing * 0.24 + (spec1 + spec2) * 0.62, 0.0, 0.82);
                gl_FragColor = vec4(col, alpha);
              }
            `,
          });
          obj.material = kleinMat;
          obj.renderOrder = 4;
        } else if (cfg.isGlass) {
          const glassMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            opacity: 0.04,
            transparent: true,
            roughness: 0.015,
            metalness: 0.04,
            ior: 1.52,
            reflectivity: 1.0,
            clearcoat: 1.0,
            clearcoatRoughness: 0.01,
            envMapIntensity: 2.9,
            depthWrite: false,
            side: THREE.FrontSide,
          });
          glassMat.onBeforeCompile = (shader) => {
            shader.vertexShader = shader.vertexShader
              .replace('#include <common>', '#include <common>\nvarying vec3 vGlassLocalPos;')
              .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlassLocalPos = position;');
            shader.fragmentShader = shader.fragmentShader
              .replace('#include <common>', '#include <common>\nvarying vec3 vGlassLocalPos;')
              .replace(
                '#include <dithering_fragment>',
                `#include <dithering_fragment>
                 vec3 vDir = normalize(vViewPosition);
                 float ndv = abs(dot(normalize(vNormal), vDir));
                 float fres = pow(1.0 - ndv, 3.2);
                 float baseRing = smoothstep(0.28, 0.01, vGlassLocalPos.y) * (0.28 + 0.72 * fres);
                 float baseLine = exp(-pow((vGlassLocalPos.y - 0.27) / 0.032, 2.0)) * (0.24 + 0.65 * fres);
                 float rimLip = smoothstep(1.97, 2.045, vGlassLocalPos.y);
                 vec3 darkEdge = vec3(0.24, 0.30, 0.34);
                 float edgeStrength = clamp(fres * 0.72 + baseRing * 0.38 + baseLine * 0.34 + rimLip * 0.42, 0.0, 0.90);
                 gl_FragColor.rgb = mix(gl_FragColor.rgb, darkEdge, edgeStrength * 0.62);
                 gl_FragColor.rgb += vec3(pow(1.0 - ndv, 6.0) * 0.55);
                 gl_FragColor.a = clamp(0.015 + fres * 0.62 + baseRing * 0.28 + baseLine * 0.24 + rimLip * 0.34, 0.0, 0.84);`
              );
          };
          obj.material = glassMat;
          obj.renderOrder = 4;
        } else if (obj.material) {
          obj.material.envMapIntensity = 1.15;
        }
      });

      pivot.add(model);
      pivot.visible = idx === state.activeVessel;
      scene.add(pivot);
      vesselMeshes[idx] = pivot;
      vesselModels[idx] = model;

      if (physics.ready) {
        physics.registerVessel(idx, model, cfg.materialSound, idx === state.activeVessel, cfg.cavity);
      }
    },
    undefined,
    (err) => console.error('Failed to load vessel:', cfg.modelUrl, err)
  );
}

// Build bottom-center 5-tier difficulty vessel selector bar (noob .. pro, default = easy/Glass)
VESSELS.forEach((v, i) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'vessel-btn' + (i === DEFAULT_VESSEL_INDEX ? ' is-active' : '');
  btn.textContent = v.label;
  btn.title = v.vesselName;
  btn.setAttribute('role', 'tab');
  btn.setAttribute('aria-selected', String(i === DEFAULT_VESSEL_INDEX));
  btn.dataset.vesselId = v.id;
  btn.addEventListener('click', () => selectVessel(i));
  vesselBarEl.appendChild(btn);
  loadVessel(i);
});

function selectVessel(nextIdx) {
  if (activeSection !== 'home' || preparingPage || nextIdx === state.activeVessel) return;
  const dir = nextIdx > state.activeVessel ? 1 : -1;

  if (state.outgoingVessel >= 0 && vesselMeshes[state.outgoingVessel]) {
    vesselMeshes[state.outgoingVessel].visible = false;
  }

  state.outgoingVessel = state.activeVessel;
  state.activeVessel = nextIdx;
  state.slideDir = dir;
  state.slideProgress = 0;
  state.wobbleTimer = 0;
  audio.playSlide();

  physics.setActiveVessel(nextIdx);
  physics.sweepAllFruits(dir);
  resetAchievements();

  Array.from(vesselBarEl.children).forEach((el, i) => {
    el.classList.toggle('is-active', i === nextIdx);
    el.setAttribute('aria-selected', String(i === nextIdx));
  });
}

// ============================================================================
// STEAM-STYLE EASTER EGG ACHIEVEMENT TOAST
// ============================================================================
const ACHIEVEMENT_ICONS = {
  green_apple: `<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M18 9C18 6.5 19.6 4.5 22 4" stroke="#9e7b56" stroke-width="2" stroke-linecap="round"/>
    <path d="M19.5 8.5C22.5 5.5 26 6 26.5 8.5C24 10 21.2 9.8 19.5 8.5Z" fill="#7be042"/>
    <path d="M18 11C13.8 9.2 8.5 11.8 8.5 18.2C8.5 24.5 12.6 31 16.2 31C17.2 31 17.6 30.3 18 30.3C18.4 30.3 18.8 31 19.8 31C23.4 31 27.5 24.5 27.5 18.2C27.5 11.8 22.2 9.2 18 11Z" fill="#63cc2e"/>
    <ellipse cx="13.5" cy="16.5" rx="2.2" ry="3.8" transform="rotate(-15 13.5 16.5)" fill="#b7f57a" fill-opacity="0.65"/>
  </svg>`,
  western_pear: `<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M18 8.5C18 6 19.4 4.2 21.2 3.8" stroke="#9e7b56" stroke-width="2" stroke-linecap="round"/>
    <path d="M18 9C15.2 9 13.8 12.2 13.3 15.5C12.7 19.2 9.5 21 9.5 25.2C9.5 29.2 13.2 31.8 18 31.8C22.8 31.8 26.5 29.2 26.5 25.2C26.5 21 23.3 19.2 22.7 15.5C22.2 12.2 20.8 9 18 9Z" fill="#b4c838"/>
    <path d="M23.6 21.8C25.2 23.2 25.6 26.6 23.5 28.8C22.2 30.1 20.2 30.6 19.2 30.2C21.6 28.6 23.4 25.2 23.6 21.8Z" fill="#d97742" fill-opacity="0.55"/>
    <ellipse cx="14.5" cy="23.5" rx="1.8" ry="3.4" transform="rotate(-14 14.5 23.5)" fill="#e8f294" fill-opacity="0.65"/>
  </svg>`,
  chamoe: `<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M18 7.5C18 5.6 19.2 4.3 20.8 4" stroke="#6f8732" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="18" cy="19.5" rx="9.2" ry="12" fill="#f5c618"/>
    <path d="M13.2 9.2C11.4 13.8 11.4 25.2 13.2 29.8" stroke="#fff9de" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M18 7.8V31.2" stroke="#fff9de" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M22.8 9.2C24.6 13.8 24.6 25.2 22.8 29.8" stroke="#fff9de" stroke-width="1.8" stroke-linecap="round"/>
    <ellipse cx="15.2" cy="15.5" rx="1.5" ry="3.2" transform="rotate(-12 15.2 15.5)" fill="#fff6b8" fill-opacity="0.55"/>
  </svg>`,
  cube_watermelon: `<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M18 8.2C18 6.2 19.4 4.8 21.4 4.6" stroke="#4d782b" stroke-width="2" stroke-linecap="round"/>
    <polygon points="18,8 29,13.5 18,19 7,13.5" fill="#5da83c"/>
    <polygon points="7,13.5 18,19 18,31.5 7,26" fill="#3a8528"/>
    <polygon points="29,13.5 18,19 18,31.5 29,26" fill="#25631c"/>
    <path d="M10.5 15.3V27.6M14.3 17.2V29.5" stroke="#123d13" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M21.7 17.2V29.5M25.5 15.3V27.6" stroke="#0d2e0e" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M12.5 10.8L23.5 16.2M12.5 16.2L23.5 10.8" stroke="#1b4d18" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
  </svg>`,
};

const unlockedAchievements = new Set();
const achQueue = [];
let achBusy = false;
let achHideTimer = null;
let achNextTimer = null;

function resetAchievements() {
  unlockedAchievements.clear();
  achQueue.length = 0;
  achBusy = false;
  if (achHideTimer) {
    clearTimeout(achHideTimer);
    achHideTimer = null;
  }
  if (achNextTimer) {
    clearTimeout(achNextTimer);
    achNextTimer = null;
  }
  achToastEl.classList.remove('is-visible');
  achToastEl.setAttribute('aria-hidden', 'true');
}

function queueAchievement(variantKey) {
  const cfg = RARE_VARIANTS[variantKey];
  if (!cfg || unlockedAchievements.has(variantKey)) return;
  unlockedAchievements.add(variantKey);
  achQueue.push({ key: variantKey, title: cfg.achievementTitle, desc: cfg.achievementDesc });
  if (!achBusy) showNextAchievement();
}

function showNextAchievement() {
  if (achQueue.length === 0) {
    achBusy = false;
    return;
  }
  achBusy = true;
  const item = achQueue.shift();
  achIconEl.innerHTML = ACHIEVEMENT_ICONS[item.key] || '';
  achTitleEl.textContent = item.title;
  achDescEl.textContent = item.desc;
  achToastEl.querySelector('.ach-rarity').textContent = (RARE_VARIANTS[item.key].chance * 100).toFixed(1) + '%';
  achToastEl.setAttribute('aria-hidden', 'false');
  achToastEl.classList.add('is-visible');
  audio.playAchievement();

  achHideTimer = setTimeout(() => {
    achHideTimer = null;
    achToastEl.classList.remove('is-visible');
    achToastEl.setAttribute('aria-hidden', 'true');
    achNextTimer = setTimeout(() => {
      achNextTimer = null;
      showNextAchievement();
    }, 560);
  }, 4200);
}

// ============================================================================
// FRUIT DROPPING & INTERACTIONS
// ============================================================================
const MAX_FRUITS = 26;
const alwaysRare = new URLSearchParams(window.location.search).has('alwaysrare');
const rareByTier = Object.fromEntries(Object.entries(RARE_VARIANTS).map(([key, variant]) => [variant.tier, key]));

function rollVariant(tier) {
  const key = rareByTier[tier];
  if (!rareTemplates[key] || (!alwaysRare && Math.random() >= RARE_VARIANTS[key].chance)) return null;
  queueAchievement(key);
  return key;
}

function dropFruit(tier, posOverride = null, velOverride = null, variantKey = null, fromMerge = false) {
  const tmpl = (variantKey && rareTemplates[variantKey]) || fruitTemplates[tier];
  if (!physics.ready || !tmpl) return null;

  let spawnPos;
  if (posOverride) {
    spawnPos = posOverride.clone();
  } else {
    const cfg = VESSELS[state.activeVessel];
    const spread = cfg.dropSpread || 0.36;
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.pow(Math.random(), 0.72) * spread;
    spawnPos = new THREE.Vector3(
      Math.cos(angle) * rad,
      cfg.dropY + Math.random() * 0.30,
      Math.sin(angle) * rad * 0.78
    );
  }

  const fruit = physics.spawnFruit(tier, tmpl, spawnPos, velOverride, scene, variantKey, fromMerge);
  const active = physics.fruits.filter((f) => !f.removing && !f.merged);
  if (active.length > MAX_FRUITS) active[0].removing = true;
  return fruit;
}

function handleNavHoverDrop(btn) {
  if (preparingPage || activeSection !== 'home' || museum.active || museum.transitioning || about.active || about.transitioning) return;
  const now = performance.now();
  if (now - state.lastSpawnAt < state.spawnCooldownMs) return;
  if (!physics.ready || !fruitTemplates[0] || !fruitTemplates[1]) return;
  state.lastSpawnAt = now;

  const tier = Math.random() < 0.62 ? 0 : 1; // Random Apple or Asian Pear!
  const variantKey = rollVariant(tier);
  dropFruit(tier, null, null, variantKey);
  audio.playDrop(tier);

  btn.classList.add('is-dropping');
  setTimeout(() => btn.classList.remove('is-dropping'), 150);
}

navButtons.forEach((btn) => {
  btn.addEventListener('pointerenter', () => handleNavHoverDrop(btn));
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const sec = btn.dataset.section;
    if (sec === 'about') {
      if (!about.active) openAboutNewspaper();
      return;
    }
    if (sec === 'publications') {
      if (museum.active) {
        if (museum.currentIndex === 0) museum.goTo(museum.entryIndex);
      } else {
        openPublicationsMuseum();
      }
      return;
    }
  });
});

brandMarkEl.addEventListener('click', (e) => {
  e.preventDefault();
  if (about.active || about.transitioning) {
    about.exitToHome();
    return;
  }
  if (museum.active || museum.transitioning) {
    museum.exitToHome();
    return;
  }
  physics.clearAllFruits();
  resetAchievements();
});

// Click-and-drag 360° orbital rotation & wheel zoom
glCanvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  state.dragging = true;
  state.dragLastX = e.clientX;
  state.dragLastY = e.clientY;
  glCanvas.classList.add('is-dragging');
  glCanvas.setPointerCapture(e.pointerId);
});

glCanvas.addEventListener('pointermove', (e) => {
  if (!state.dragging) return;
  const dx = e.clientX - state.dragLastX;
  const dy = e.clientY - state.dragLastY;
  state.dragLastX = e.clientX;
  state.dragLastY = e.clientY;
  state.targetYaw -= dx * 0.0085;
  state.targetPitch = Math.max(0.06, Math.min(1.18, state.targetPitch + dy * 0.0065));
});

function endDrag(e) {
  if (!state.dragging) return;
  state.dragging = false;
  glCanvas.classList.remove('is-dragging');
  if (e && glCanvas.hasPointerCapture(e.pointerId)) {
    glCanvas.releasePointerCapture(e.pointerId);
  }
}
glCanvas.addEventListener('pointerup', endDrag);
glCanvas.addEventListener('pointercancel', endDrag);

glCanvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.targetDist = Math.max(4.6, Math.min(11.5, state.targetDist + e.deltaY * 0.004));
}, { passive: false });

function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', handleResize);
handleResize();

// ============================================================================
// MAIN 60FPS RAPIER3D SUIKA + VESSEL INERTIA + FIREWORKS LOOP
// ============================================================================
function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

let lastTime;
let homeFrame = null;

function syncHomeLoop() {
  const shouldRun = activeSection === 'home' && !preparingPage && !about.active && !museum.active && !document.hidden;
  if (shouldRun && homeFrame === null) {
    lastTime = performance.now();
    homeFrame = requestAnimationFrame(animate);
  } else if (!shouldRun && homeFrame !== null) {
    cancelAnimationFrame(homeFrame);
    homeFrame = null;
  }
}

function animate(now) {
  homeFrame = requestAnimationFrame(animate);
  const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) * 0.001));
  lastTime = now;

  // 1. Orbital camera damping
  const camSmooth = 1 - Math.exp(-dt * 9.5);
  state.orbitYaw += (state.targetYaw - state.orbitYaw) * camSmooth;
  state.orbitPitch += (state.targetPitch - state.orbitPitch) * camSmooth;
  state.orbitDist += (state.targetDist - state.orbitDist) * camSmooth;

  const cosP = Math.cos(state.orbitPitch);
  camera.position.set(
    BASE_CAM_LOOK.x + Math.sin(state.orbitYaw) * cosP * state.orbitDist,
    BASE_CAM_LOOK.y + Math.sin(state.orbitPitch) * state.orbitDist,
    BASE_CAM_LOOK.z + Math.cos(state.orbitYaw) * cosP * state.orbitDist
  );
  camera.lookAt(BASE_CAM_LOOK);

  // 2. Vessel Sideways Slide + Damped Left-Right Inertia Wobble (synced 1:1 with Rapier Kinematic Trimesh!)
  const slideDist = 6.8;
  let activeX = 0;
  let activeY = 0;
  let activeTilt = 0;

  if (state.slideProgress < 1) {
    state.slideProgress = Math.min(1, state.slideProgress + dt * 2.15);
    const e = easeOutCubic(state.slideProgress);
    activeX = state.slideDir * (1 - e) * slideDist;
    const outX = -state.slideDir * e * slideDist;

    const outgoing = state.outgoingVessel >= 0 ? vesselMeshes[state.outgoingVessel] : null;
    if (outgoing) {
      outgoing.visible = state.slideProgress < 0.98;
      outgoing.position.x = outX;
      outgoing.rotation.z = state.slideDir * Math.sin(state.slideProgress * Math.PI) * 0.09;
    }
    if (state.slideProgress >= 1 && outgoing) {
      outgoing.visible = false;
      outgoing.rotation.z = 0;
      state.outgoingVessel = -1;
    }
  }

  const activeObj = vesselMeshes[state.activeVessel];
  if (activeObj) {
    activeObj.visible = true;
    state.wobbleTimer += dt;
    if (state.wobbleTimer < 2.4) {
      const t = state.wobbleTimer;
      activeTilt = state.slideDir * 0.135 * Math.exp(-t * 3.1) * Math.sin(t * 13.5);
      activeY = Math.abs(activeTilt) * 0.14;
    }
    activeObj.position.set(activeX, activeY, 0);
    activeObj.rotation.z = activeTilt;
    physics.updateVesselTransform(state.activeVessel, activeX, activeY, activeTilt, state.slideProgress < 0.98);
  }

  // 3. Step Rapier3D 120Hz Physics & Process Merges + Floor Splat Pops!
  const splats = [];
  const merges = physics.step(dt, {
    onFruitHit: (fruit, speed) => {
      if (now < fruit.soundMuteUntil) return;
      if (now - fruit.lastSoundAt > 190) {
        fruit.lastSoundAt = now;
        audio.playImpact('fruit', speed);
      }
    },
    onEnvHit: (fruit, surface, speed) => {
      if (surface === 'floor') return; // floor hit triggers splat sound instead
      if (now < fruit.soundMuteUntil) return;
      if (now - fruit.lastSoundAt > 190) {
        fruit.lastSoundAt = now;
        audio.playImpact(surface, speed);
      }
    },
    onFloorSplat: (fruit) => {
      splats.push(fruit);
    },
  });

  // Pop & remove any fruit that touched the studio floor!
  for (const f of splats) {
    if (f.merged) continue;
    const pos = f.getWorldPos();
    fireworks.burstSplat(pos, f.splatColor, f.radius);
    audio.playSplat(f.tier);
    physics.removeFruit(f, scene);
  }

  for (const m of merges) {
    if (m.a.splatted || m.b.splatted) continue;
    const posA = m.a.getWorldPos();
    const posB = m.b.getWorldPos();
    const mid = posA.add(posB).multiplyScalar(0.5);

    // Remove the two merged bodies BEFORE spawning the larger fruit so there's zero overlap impulse!
    physics.removeFruit(m.a, scene);
    physics.removeFruit(m.b, scene);

    if (m.tier < FRUIT_TIERS.length - 1) {
      const nextTier = m.tier + 1;
      const safePos = physics.findSafeMergePosition(mid, FRUIT_TIERS[nextTier].radius, state.activeVessel);
      const rareVariant = rollVariant(nextTier);
      dropFruit(
        nextTier,
        safePos,
        { x: (Math.random() - 0.5) * 0.22, y: 0.72, z: (Math.random() - 0.5) * 0.22 },
        rareVariant,
        true
      );
      const mergeColor = rareVariant ? RARE_VARIANTS[rareVariant].color : FRUIT_TIERS[nextTier].color;
      fireworks.burstMerge(safePos, mergeColor);
      audio.playMerge(nextTier);
    } else {
      // WATERMELON + WATERMELON -> DISAPPEAR + 3D FIREWORKS + STEREO APPLAUSE!!
      fireworks.launchWatermelonFireworks(mid);
      audio.playFireworkApplause();
    }
  }

  // Sync visual meshes from Rapier3D rigid bodies & prune fading fruits
  for (let i = physics.fruits.length - 1; i >= 0; i--) {
    const f = physics.fruits[i];
    if (f.removing) {
      f.fade -= dt * 3.0;
      if (f.fade <= 0) {
        physics.removeFruit(f, scene);
        continue;
      }
    }
    f.syncFromPhysics(dt);
  }

  fireworks.update(dt);
  renderer.render(scene, camera);
}

document.addEventListener('visibilitychange', syncHomeLoop);
syncHomeLoop();
