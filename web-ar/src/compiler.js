import { Compiler } from 'mind-ar/dist/mindar-image.prod.js';
import { CARDS_CONFIG } from './cardsConfig.js';

const gridEl = document.getElementById('cards-grid');
const compileBtn = document.getElementById('compile-btn');
const statusEl = document.getElementById('status');

for (const card of CARDS_CONFIG) {
  const item = document.createElement('div');
  item.className = 'card-item';
  item.innerHTML = `
    <img src="${card.cardImageUrl}" alt="${card.name}" />
    <div>#${card.targetIndex} &mdash; ${card.name}</div>
  `;
  gridEl.appendChild(item);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Gagal memuat ${url}`));
    img.src = url;
  });
}

compileBtn.addEventListener('click', async () => {
  compileBtn.disabled = true;
  statusEl.textContent = 'Memuat 6 gambar kartu...';

  try {
    const images = await Promise.all(CARDS_CONFIG.map((c) => loadImage(c.cardImageUrl)));
    const compiler = new Compiler();

    await compiler.compileImageTargets(images, (progress) => {
      statusEl.textContent = `Meng-compile target: ${progress.toFixed(1)}%`;
    });

    const exportedBuffer = compiler.exportData();
    const blob = new Blob([exportedBuffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = 'cards.mind';
    a.click();
    URL.revokeObjectURL(url);

    statusEl.textContent = `Selesai! Simpan file cards.mind ke web-ar/public/targets/cards.mind.`;
  } catch (err) {
    statusEl.textContent = `Error: ${err.message}`;
  } finally {
    compileBtn.disabled = false;
  }
});
