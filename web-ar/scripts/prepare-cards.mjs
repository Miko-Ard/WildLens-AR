import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARDS_CONFIG } from '../src/cardsConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const sourceCardDir = path.resolve(projectRoot, '..', 'card');
const outCardDir = path.resolve(projectRoot, 'public', 'cards');

fs.mkdirSync(outCardDir, { recursive: true });

for (const card of CARDS_CONFIG) {
  const srcPath = path.join(sourceCardDir, card.sourceCardFile);
  const destPath = path.join(outCardDir, `card-${card.targetIndex}.png`);

  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing source card image: ${srcPath}`);
  }

  fs.copyFileSync(srcPath, destPath);
  const stats = fs.statSync(destPath);
  console.log(`[card-${card.targetIndex}] ${card.name} -> ${path.basename(destPath)} (${Math.round(stats.size / 1024)} KB)`);
}
