import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CompilerBase } from 'mind-ar/src/image-target/compiler-base.js';
import { buildTrackingImageList } from 'mind-ar/src/image-target/image-list.js';
import { extractTrackingFeatures } from 'mind-ar/src/image-target/tracker/extract-utils.js';
import 'mind-ar/src/image-target/detector/kernels/cpu/index.js';
import { CARDS_CONFIG } from '../src/cardsConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const cardsDir = path.resolve(projectRoot, 'public', 'cards');
const outDir = path.resolve(projectRoot, 'public', 'targets');
const outFile = path.join(outDir, 'cards.mind');

fs.mkdirSync(outDir, { recursive: true });

class NodeCompiler extends CompilerBase {
  createProcessCanvas(img) {
    return {
      width: img.width,
      height: img.height,
      getContext() {
        return {
          drawImage() {},
          getImageData() {
            return { data: img.rgba };
          },
        };
      },
    };
  }

  compileTrack({ progressCallback, targetImages, basePercent }) {
    return new Promise((resolve) => {
      const percentPerImage = (100 - basePercent) / targetImages.length;
      let percent = 0;
      const list = [];
      for (let i = 0; i < targetImages.length; i++) {
        const targetImage = targetImages[i];
        const imageList = buildTrackingImageList(targetImage);
        const percentPerAction = percentPerImage / imageList.length;
        const trackingData = extractTrackingFeatures(imageList, () => {
          percent += percentPerAction;
          progressCallback(basePercent + percent);
        });
        list.push(trackingData);
      }
      resolve(list);
    });
  }
}

function loadCardRgba(filePath) {
  const pyCode = `
import sys, json
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA')
sys.stdout.buffer.write(im.width.to_bytes(4, 'little'))
sys.stdout.buffer.write(im.height.to_bytes(4, 'little'))
sys.stdout.buffer.write(im.tobytes())
`;
  const buf = execFileSync('python', ['-c', pyCode, filePath], { maxBuffer: 64 * 1024 * 1024 });
  const width = buf.readUInt32LE(0);
  const height = buf.readUInt32LE(4);
  const rgba = new Uint8ClampedArray(buf.buffer, buf.byteOffset + 8, width * height * 4);
  return { width, height, rgba };
}

console.log('Loading 6 card images...');
const images = CARDS_CONFIG.map((card) => {
  const imgPath = path.join(cardsDir, `card-${card.targetIndex}.png`);
  if (!fs.existsSync(imgPath)) {
    throw new Error(`Missing prepared card image: ${imgPath}`);
  }
  const loaded = loadCardRgba(imgPath);
  console.log(`  [${card.targetIndex}] ${card.name}: ${loaded.width}x${loaded.height}`);
  return loaded;
});

console.log('Compiling MindAR targets (tanpa barcode)...');
const compiler = new NodeCompiler();
let lastPrinted = -10;
await compiler.compileImageTargets(images, (progress) => {
  const rounded = Math.floor(progress);
  if (rounded >= lastPrinted + 10 || rounded === 100) {
    lastPrinted = rounded;
    console.log(`  Progress: ${rounded}%`);
  }
});

const buffer = compiler.exportData();
fs.writeFileSync(outFile, Buffer.from(buffer));
console.log(`\nSaved ${outFile} (${Math.round(buffer.byteLength / 1024)} KB) for ${CARDS_CONFIG.length} cards!`);
