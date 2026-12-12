import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MindARThree } from 'mind-ar/dist/mindar-image-three.prod.js';
import { CARDS_CONFIG } from './cardsConfig.js';
import { attachProceduralIdle } from './proceduralIdle.js';
import { createSpecimenCard3D } from './specimenCard3d.js';

const container = document.getElementById('ar-container');
const hotspotLayer = document.getElementById('hotspot-layer');
const startOverlay = document.getElementById('start-overlay');
const startBtn = document.getElementById('start-btn');
const errorNote = document.getElementById('error-note');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const scanFrame = document.getElementById('scan-frame');
const cardBadge = document.getElementById('card-badge');
const cardKingdomEl = document.getElementById('card-kingdom');
const cardNameEl = document.getElementById('card-name');
const toggle3DBtn = document.getElementById('toggle-3d-btn');
const readSheetBtn = document.getElementById('read-sheet-btn');
const hintText = document.getElementById('hint-text');

const detailOverlay = document.getElementById('detail-overlay');
const detailRule = document.getElementById('detail-rule');
const detailKingdom = document.getElementById('detail-kingdom');
const detailTitle = document.getElementById('detail-title');
const detailScientific = document.getElementById('detail-scientific');
const detailEra = document.getElementById('detail-era');
const detailDiet = document.getElementById('detail-diet');
const detailHabitat = document.getElementById('detail-habitat');
const detailDescription = document.getElementById('detail-description');
const closeDetailBtn = document.getElementById('close-detail-btn');

const infoOverlay = document.getElementById('info-overlay');
const cardListEl = document.getElementById('card-list');
const toggleCatalogBtn = document.getElementById('toggle-catalog-btn');
const closeInfoBtn = document.getElementById('close-info-btn');

for (const card of CARDS_CONFIG) {
  const li = document.createElement('li');
  const strong = document.createElement('strong');
  strong.textContent = card.name;
  const span = document.createElement('span');
  span.textContent = `${card.kingdom} — ${card.diet.split(' ')[0]}`;
  li.append(strong, span);
  cardListEl.appendChild(li);
}

toggleCatalogBtn.addEventListener('click', () => infoOverlay.classList.remove('hidden'));
closeInfoBtn.addEventListener('click', () => infoOverlay.classList.add('hidden'));
closeDetailBtn.addEventListener('click', () => detailOverlay.classList.add('hidden'));

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    detailOverlay.classList.add('hidden');
    infoOverlay.classList.add('hidden');
  }
});

const gltfLoader = new GLTFLoader();
const entries = new Map();
const activeTargets = new Set();
const raycastTargets = [];

function getPrimaryActiveEntry() {
  const firstIdx = activeTargets.values().next().value;
  return firstIdx !== undefined ? entries.get(firstIdx) : null;
}

function openDetailSheet(card) {
  const isFlora = card.kingdom === 'Flora';
  detailRule.classList.toggle('is-flora', isFlora);
  detailKingdom.classList.toggle('is-flora', isFlora);
  detailKingdom.textContent = `${card.kingdom} Dunia Nyata`;
  detailTitle.textContent = card.name;
  detailScientific.textContent = card.scientificName;
  detailEra.textContent = card.era;
  detailDiet.textContent = card.diet;
  detailHabitat.textContent = card.habitat;
  detailDescription.textContent = card.description;
  detailOverlay.classList.remove('hidden');
}

function updateHud() {
  const primary = getPrimaryActiveEntry();
  if (primary) {
    const { card, card3d } = primary;
    const isFlora = card.kingdom === 'Flora';
    statusDot.className = 'status-dot tracking';
    statusText.textContent = 'Spesimen Aktif';
    scanFrame.classList.add('hidden');
    cardBadge.classList.remove('hidden');
    cardKingdomEl.classList.toggle('is-flora', isFlora);
    cardKingdomEl.textContent = card.kingdom;
    cardNameEl.textContent = card.name;
    toggle3DBtn.textContent = card3d.isOpen() ? 'Tutup Kartu 3D' : 'Buka Kartu 3D';
    hintText.textContent = card3d.isOpen()
      ? 'Kartu 3D terbuka — ketuk ulang untuk menutup'
      : 'Ketuk titik pada model untuk membuka info 3D';
  } else {
    statusDot.className = 'status-dot ready';
    statusText.textContent = 'Kamera Aktif';
    scanFrame.classList.remove('hidden');
    cardBadge.classList.add('hidden');
    hintText.textContent = 'Arahkan kamera ke kartu spesimen';
  }
}

toggle3DBtn.addEventListener('click', () => {
  const primary = getPrimaryActiveEntry();
  if (!primary) return;
  const open = primary.card3d.toggle();
  primary.pinBtn.classList.toggle('is-open', open);
  primary.pinLabel.textContent = open ? 'Tutup Info' : 'Lihat Info';
  updateHud();
});

readSheetBtn.addEventListener('click', () => {
  const primary = getPrimaryActiveEntry();
  if (primary) openDetailSheet(primary.card);
});

function fitModelOnCard(modelRoot, targetSize) {
  modelRoot.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(modelRoot);
  const size = new THREE.Vector3();
  initialBox.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const uniformScale = targetSize / maxDim;

  modelRoot.scale.multiplyScalar(uniformScale);
  modelRoot.updateMatrixWorld(true);

  const fittedBox = new THREE.Box3().setFromObject(modelRoot);
  const center = new THREE.Vector3();
  fittedBox.getCenter(center);

  modelRoot.position.x -= center.x;
  modelRoot.position.y -= center.y;
  modelRoot.position.z -= fittedBox.min.z;
}

function createHotspotPin(card, onToggle) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hotspot-pin';
  btn.style.display = 'none';
  btn.dataset.kingdom = card.kingdom;
  btn.setAttribute('aria-label', `Lihat informasi ${card.name}`);

  const dot = document.createElement('span');
  dot.className = 'hotspot-dot';
  dot.setAttribute('aria-hidden', 'true');

  const label = document.createElement('span');
  label.textContent = 'Lihat Info';

  btn.append(dot, label);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onToggle();
  });
  hotspotLayer.appendChild(btn);
  return { pinBtn: btn, pinLabel: label };
}

async function loadCardEntry(card, anchor, renderer) {
  const gltf = await gltfLoader.loadAsync(card.modelUrl);
  const holder = new THREE.Group();
  const model = gltf.scene;

  model.rotation.set(card.rotation[0], card.rotation[1], card.rotation[2]);
  holder.add(model);
  fitModelOnCard(holder, card.scale);

  holder.position.x += card.position[0];
  holder.position.y += card.position[1];
  holder.position.z += card.position[2];
  holder.visible = false;
  anchor.group.add(holder);

  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.userData.cardIndex = card.targetIndex;
      raycastTargets.push(obj);
    }
  });

  const idleController = attachProceduralIdle(card.id, holder, model);
  const card3d = createSpecimenCard3D(card, anchor.group, renderer);
  raycastTargets.push(card3d.getFaceMesh());

  const hotspotAnchor = new THREE.Object3D();
  hotspotAnchor.position.set(card.hotspotLocal[0], card.hotspotLocal[1], card.hotspotLocal[2]);
  anchor.group.add(hotspotAnchor);

  const toggleCard = () => {
    const open = card3d.toggle();
    pinBtn.classList.toggle('is-open', open);
    pinLabel.textContent = open ? 'Tutup Info' : 'Lihat Info';
    updateHud();
  };

  const { pinBtn, pinLabel } = createHotspotPin(card, toggleCard);

  return {
    card,
    anchor,
    holder,
    idleController,
    card3d,
    hotspotAnchor,
    pinBtn,
    pinLabel,
    toggleCard,
  };
}

async function startAR() {
  startBtn.disabled = true;
  startBtn.textContent = 'Menyiapkan Kamera & Model...';
  errorNote.textContent = '';

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Browser memblokir kamera. Pastikan mengakses lewat HTTPS.');
    }

    // Wait briefly for web fonts so 3D specimen card canvas renders crisp Lora/Plus Jakarta Sans
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);

    const mindarThree = new MindARThree({
      container,
      imageTargetSrc: './targets/cards.mind',
      maxTrack: 2,
      uiLoading: 'no',
      uiScanning: 'no',
    });

    const { renderer, scene, camera } = mindarThree;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;

    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute(
      'aria-label',
      'Tampilan kamera AR interaktif Flora dan Fauna. Ketuk model atau titik info untuk membaca deskripsi 3D.',
    );

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.1);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.6);
    scene.add(hemiLight);

    const pointLight = new THREE.PointLight(0xfff7ed, 2.8, 0, 0);
    pointLight.position.set(0, 1.2, 2.5);
    scene.add(pointLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(2, 4, 3);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 1.2);
    fillLight.position.set(-2, -1, 2);
    scene.add(fillLight);

    await Promise.all(
      CARDS_CONFIG.map(async (card) => {
        const anchor = mindarThree.addAnchor(card.targetIndex);
        const entry = await loadCardEntry(card, anchor, renderer);
        entries.set(card.targetIndex, entry);

        anchor.onTargetFound = () => {
          entry.holder.visible = true;
          entry.idleController.resetPhase();
          activeTargets.add(card.targetIndex);
          updateHud();
        };

        anchor.onTargetLost = () => {
          entry.holder.visible = false;
          entry.pinBtn.style.display = 'none';
          activeTargets.delete(card.targetIndex);
          updateHud();
        };
      }),
    );

    // Raycaster for direct tap/click on 3D creature or 3D card + desktop hover cursor
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    function isObjectVisible(obj) {
      let cur = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    }

    function getHitEntry(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const visibleTargets = raycastTargets.filter((obj) => {
        const idx = obj.userData.cardIndex;
        return activeTargets.has(idx) && isObjectVisible(obj);
      });
      const hits = raycaster.intersectObjects(visibleTargets, false);
      if (hits.length === 0) return null;
      return entries.get(hits[0].object.userData.cardIndex) || null;
    }

    container.addEventListener('pointerdown', (e) => {
      const hit = getHitEntry(e.clientX, e.clientY);
      if (hit) hit.toggleCard();
    });

    container.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const hit = getHitEntry(e.clientX, e.clientY);
      document.body.style.cursor = hit ? 'pointer' : 'auto';
    });

    await mindarThree.start();
    startOverlay.classList.add('hidden');
    updateHud();

    const clock = new THREE.Clock();
    const projectedPos = new THREE.Vector3();

    renderer.setAnimationLoop(() => {
      const delta = Math.min(clock.getDelta(), 0.1);
      const viewW = container.clientWidth;
      const viewH = container.clientHeight;

      for (const entry of entries.values()) {
        const isTracked = activeTargets.has(entry.card.targetIndex);
        if (isTracked) {
          entry.idleController.update(delta);
          entry.card3d.update(delta, camera);

          // Project 3D hotspot anchor onto screen coordinates
          entry.hotspotAnchor.getWorldPosition(projectedPos);
          projectedPos.project(camera);

          if (projectedPos.z < 1) {
            const rawX = (projectedPos.x * 0.5 + 0.5) * viewW;
            const rawY = (-projectedPos.y * 0.5 + 0.5) * viewH;
            const sx = Math.min(Math.max(rawX, 56), viewW - 56);
            const sy = Math.min(Math.max(rawY, 76), viewH - 128);
            entry.pinBtn.style.display = 'inline-flex';
            entry.pinBtn.style.left = `${sx}px`;
            entry.pinBtn.style.top = `${sy}px`;
          } else {
            entry.pinBtn.style.display = 'none';
          }
        } else {
          entry.pinBtn.style.display = 'none';
        }
      }

      renderer.render(scene, camera);
    });
  } catch (err) {
    console.error(err);
    errorNote.textContent = err?.message || 'Gagal memulai kamera AR.';
    startBtn.disabled = false;
    startBtn.textContent = 'Coba Lagi';
  }
}

startBtn.addEventListener('click', startAR);
