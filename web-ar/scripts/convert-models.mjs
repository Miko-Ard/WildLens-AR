import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import convert from 'fbx2gltf';
import { NodeIO } from '@gltf-transform/core';
import { CARDS_CONFIG } from '../src/cardsConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const sourceFbxDir = path.resolve(projectRoot, '..', 'fbx');
const outModelsDir = path.resolve(projectRoot, 'public', 'models');

fs.mkdirSync(outModelsDir, { recursive: true });

const io = new NodeIO();

function normalizeMaterials(doc) {
  const root = doc.getRoot();
  let fixedEmissiveCount = 0;

  for (const mat of root.listMaterials()) {
    const emissiveTex = mat.getEmissiveTexture();
    const baseTex = mat.getBaseColorTexture();
    const ef = mat.getEmissiveFactor();

    // Roblox FBX exports often attach a 106-byte white dummy *_emap.png that blows models out to pure white.
    const hasDummyEmissiveTex = emissiveTex && (emissiveTex.getImage()?.byteLength ?? 0) <= 200;
    const isWhiteEmissiveWithBaseTex = baseTex && ef[0] > 0.8 && ef[1] > 0.8 && ef[2] > 0.8;

    if (hasDummyEmissiveTex || isWhiteEmissiveWithBaseTex) {
      mat.setEmissiveTexture(null);
      mat.setEmissiveFactor([0, 0, 0]);
      fixedEmissiveCount++;
    }

    // FBX2glTF defaults non-PBR materials to metallicFactor=1, which appears too dark without an HDR env map.
    if (mat.getMetallicFactor() > 0.85) {
      mat.setMetallicFactor(0.15);
      if (mat.getRoughnessFactor() > 0.9) {
        mat.setRoughnessFactor(0.65);
      }
    }
  }

  for (const tex of root.listTextures()) {
    if (tex.listParents().length <= 1) {
      tex.dispose();
    }
  }

  return fixedEmissiveCount;
}

function repairSkinBinding(doc) {
  const root = doc.getRoot();
  const skins = root.listSkins();
  const unskinnedMeshNodes = root.listNodes().filter((node) => node.getMesh() && !node.getSkin());
  let fixedSkins = 0;

  if (skins.length === 1 && unskinnedMeshNodes.length === 1) {
    unskinnedMeshNodes[0].setSkin(skins[0]);
    fixedSkins = 1;
  }

  return fixedSkins;
}

async function inspectAndNormalizeGlb(glbPath) {
  const doc = await io.read(glbPath);
  const fixedEmissiveCount = normalizeMaterials(doc);
  const fixedSkins = repairSkinBinding(doc);
  await io.write(glbPath, doc);

  const cleanDoc = await io.read(glbPath);
  const root = cleanDoc.getRoot();
  const meshes = root.listMeshes();
  const materials = root.listMaterials();
  const textures = root.listTextures();
  const skins = root.listSkins();
  const animations = root.listAnimations();

  const animInfo = animations.map((anim) => {
    let maxTime = 0;
    for (const sampler of anim.listSamplers()) {
      const input = sampler.getInput();
      if (input) {
        const arr = input.getArray();
        if (arr && arr.length > 0) {
          maxTime = Math.max(maxTime, arr[arr.length - 1]);
        }
      }
    }
    return `${anim.getName() || '(unnamed)'} (${anim.listChannels().length} ch, ${maxTime.toFixed(2)}s)`;
  });

  const remainingEmissive = materials.filter((mat) => {
    const ef = mat.getEmissiveFactor();
    return ef[0] > 0.5 || ef[1] > 0.5 || ef[2] > 0.5 || mat.getEmissiveTexture() !== null;
  });

  return {
    meshes: meshes.length,
    materials: materials.length,
    textures: textures.length,
    skins: skins.length,
    animations: animInfo,
    fixedEmissiveCount,
    fixedSkins,
    remainingEmissive: remainingEmissive.length,
  };
}

for (const card of CARDS_CONFIG) {
  const srcFbx = path.join(sourceFbxDir, card.sourceFbxFile);
  const destGlb = path.join(outModelsDir, `${card.id}.glb`);

  if (!fs.existsSync(srcFbx)) {
    throw new Error(`Missing source FBX file: ${srcFbx}`);
  }

  console.log(`\nConverting ${card.sourceFbxFile} -> ${card.id}.glb ...`);
  await convert(srcFbx, destGlb, ['--binary']);

  const info = await inspectAndNormalizeGlb(destGlb);
  const sizeKb = Math.round(fs.statSync(destGlb).size / 1024);

  console.log(`  Size: ${sizeKb} KB`);
  console.log(`  Meshes: ${info.meshes}, Materials: ${info.materials}, Textures: ${info.textures}, Skins: ${info.skins} (repaired: ${info.fixedSkins})`);
  console.log(`  Fixed dummy emissive materials: ${info.fixedEmissiveCount}, Remaining emissive (e.g. eye glow): ${info.remainingEmissive}`);
  console.log(`  Animations (${info.animations.length}): ${info.animations.join(', ') || 'NONE'}`);
}
