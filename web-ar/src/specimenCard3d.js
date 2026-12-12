import * as THREE from 'three';

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let currentY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderCardTexture(card, maxAnisotropy) {
  const width = 1024;
  const height = 1240;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const isFlora = card.kingdom === 'Flora';
  const accentColor = isFlora ? '#2F6B4F' : '#B46927';
  const accentSoft = isFlora ? '#E4EFE9' : '#F4E8DC';

  // Warm archival paper surface
  ctx.fillStyle = '#F6F2E9';
  ctx.fillRect(0, 0, width, height);

  // Subtle inset frame border
  ctx.strokeStyle = '#D7CFC0';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  // Top accent bar
  ctx.fillStyle = accentColor;
  ctx.fillRect(20, 20, width - 40, 16);

  const padX = 68;
  const contentW = width - padX * 2;
  let y = 96;

  // Kingdom pill (sentence case)
  ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
  const pillText = `${card.kingdom} Nusantara & Dunia`;
  const pillW = ctx.measureText(pillText).width + 44;
  ctx.fillStyle = accentSoft;
  drawRoundedRect(ctx, padX, y - 34, pillW, 48, 24);
  ctx.fill();
  ctx.fillStyle = accentColor;
  ctx.fillText(pillText, padX + 22, y - 1);

  y += 72;

  // Species common name (Editorial serif)
  ctx.fillStyle = '#18201C';
  ctx.font = '700 62px "Lora", Georgia, serif';
  y = wrapText(ctx, card.name, padX, y, contentW, 72);

  // Scientific name
  ctx.fillStyle = '#4B5750';
  ctx.font = 'italic 400 32px "Lora", Georgia, serif';
  y = wrapText(ctx, card.scientificName, padX, y + 4, contentW, 42);

  // Divider
  y += 20;
  ctx.strokeStyle = '#DDD4C4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  // Structured facts (Era / Tahun, Diet, Habitat)
  y += 48;
  const facts = [
    ['Era / Tahun', card.era],
    ['Pola Makan', card.diet],
    ['Habitat', card.habitat],
  ];

  for (const [label, value] of facts) {
    ctx.fillStyle = accentColor;
    ctx.font = '600 23px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(label, padX, y);

    ctx.fillStyle = '#18201C';
    ctx.font = '500 28px "Plus Jakarta Sans", system-ui, sans-serif';
    y = wrapText(ctx, value, padX, y + 36, contentW, 38);
    y += 22;
  }

  // Divider
  ctx.strokeStyle = '#DDD4C4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  // Real-world description
  y += 50;
  ctx.fillStyle = '#24302A';
  ctx.font = '400 30px "Lora", Georgia, serif';
  wrapText(ctx, card.description, padX, y, contentW, 46);

  // Quiet bottom hint
  ctx.fillStyle = '#6B7770';
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Ketuk kartu ini atau titik pin untuk menutup', padX, height - 56);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, maxAnisotropy || 2);
  texture.needsUpdate = true;
  return texture;
}

export function createSpecimenCard3D(card, anchorGroup, renderer) {
  const root = new THREE.Group();
  root.visible = false;
  anchorGroup.add(root);

  const hotspotPos = new THREE.Vector3(
    card.hotspotLocal[0],
    card.hotspotLocal[1],
    card.hotspotLocal[2],
  );
  const cardCenter = new THREE.Vector3(
    card.hotspotLocal[0] + 0.62,
    card.hotspotLocal[1] + 0.05,
    card.hotspotLocal[2] + 0.68,
  );

  // Small 3D anchor dot on creature
  const accentHex = card.kingdom === 'Flora' ? 0x2f6b4f : 0xb46927;
  const dotMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 16, 16),
    new THREE.MeshBasicMaterial({ color: accentHex }),
  );
  dotMesh.position.copy(hotspotPos);
  root.add(dotMesh);

  // 3D leader line connecting hotspot to floating 3D card
  const lineGeo = new THREE.BufferGeometry().setFromPoints([hotspotPos, cardCenter]);
  const lineMat = new THREE.LineBasicMaterial({ color: accentHex, transparent: true, opacity: 0.9 });
  const leaderLine = new THREE.Line(lineGeo, lineMat);
  root.add(leaderLine);

  // Billboard card container
  const cardGroup = new THREE.Group();
  cardGroup.position.copy(cardCenter);
  root.add(cardGroup);

  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const cardTexture = renderCardTexture(card, maxAnisotropy);

  const cardW = 0.96;
  const cardH = 1.16;

  // 3D backing board for tactile depth
  const backingMesh = new THREE.Mesh(
    new THREE.BoxGeometry(cardW + 0.03, cardH + 0.03, 0.022),
    new THREE.MeshStandardMaterial({ color: 0x1e2622, roughness: 0.7, metalness: 0.1 }),
  );
  backingMesh.position.z = -0.014;
  cardGroup.add(backingMesh);

  // Front face with sharp archival typography
  const faceMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardW, cardH),
    new THREE.MeshBasicMaterial({ map: cardTexture }),
  );
  faceMesh.userData.cardIndex = card.targetIndex;
  cardGroup.add(faceMesh);

  let isOpen = false;
  let progress = 0;

  const anchorWorldQuat = new THREE.Quaternion();
  const cameraWorldQuat = new THREE.Quaternion();
  const localBillboardQuat = new THREE.Quaternion();

  return {
    isOpen: () => isOpen,
    setOpen(nextOpen) {
      isOpen = nextOpen;
      if (isOpen) {
        root.visible = true;
      }
    },
    toggle() {
      this.setOpen(!isOpen);
      return isOpen;
    },
    getFaceMesh: () => faceMesh,
    update(delta, camera) {
      const target = isOpen ? 1 : 0;
      const speed = isOpen ? 6.5 : 8.5;
      progress += (target - progress) * Math.min(1, delta * speed);

      if (!isOpen && progress < 0.02) {
        progress = 0;
        root.visible = false;
        return;
      }

      // Smooth ease-out scale pop
      const eased = 1 - Math.pow(1 - progress, 3);
      const s = Math.max(0.001, eased);
      cardGroup.scale.set(s, s, s);

      // Update leader line end to follow card bottom-left corner
      const lineAttr = leaderLine.geometry.getAttribute('position');
      lineAttr.setXYZ(1, cardCenter.x, cardCenter.y, cardCenter.z);
      lineAttr.needsUpdate = true;

      // Keep 3D card facing the camera cleanly inside anchorGroup space
      anchorGroup.getWorldQuaternion(anchorWorldQuat);
      camera.getWorldQuaternion(cameraWorldQuat);
      localBillboardQuat.copy(anchorWorldQuat).invert().multiply(cameraWorldQuat);
      cardGroup.quaternion.copy(localBillboardQuat);
    },
  };
}
