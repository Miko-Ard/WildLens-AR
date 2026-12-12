import * as THREE from 'three';

const GLSL_HELPERS = `
uniform float uTime;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// Sum of irrational-ratio sine waves so motion feels organic and never visibly loops
float orgWave(float t, float speed, float p) {
  float x = t * speed + p;
  return (
    sin(x) * 0.52 +
    sin(x * 1.61803 + p * 0.71) * 0.30 +
    sin(x * 2.41421 - p * 1.13) * 0.18
  );
}

vec3 rotateAroundPivotX(vec3 p, vec3 pivot, float angle) {
  vec3 d = p - pivot;
  d.yz = rot2(angle) * d.yz;
  return pivot + d;
}

vec3 rotateAroundPivotY(vec3 p, vec3 pivot, float angle) {
  vec3 d = p - pivot;
  d.xz = rot2(angle) * d.xz;
  return pivot + d;
}

vec3 rotateAroundPivotZ(vec3 p, vec3 pivot, float angle) {
  vec3 d = p - pivot;
  d.xy = rot2(angle) * d.xy;
  return pivot + d;
}
`;

const CREATURE_GLSL = {
  // Kraken: tentacles wave independently at non-synced random-like phases + mantle pulses softly
  kraken: `
vec3 applyIdleDeform(vec3 p, float t) {
  float r = length(p.xy);
  float theta = atan(p.y, p.x);

  // Tentacles fan outward at lower Z (r > 0.026, z < 0.115)
  float tentacleMask = smoothstep(0.025, 0.056, r) * (1.0 - smoothstep(0.082, 0.118, p.z));
  float tipFactor = smoothstep(0.030, 0.094, r);

  // Continuous multi-harmonic angular waves -> every tentacle moves at a different timing & direction
  float wLift =
    sin(3.0 * theta + t * 1.57) * 0.45 +
    cos(5.0 * theta - t * 2.31 + 1.1) * 0.35 +
    sin(2.0 * theta + t * 3.19 + 2.4) * 0.25 +
    cos(7.0 * theta - t * 1.13 + 0.6) * 0.20;

  float wSwirl =
    cos(4.0 * theta + t * 1.83 + 0.7) * 0.50 +
    sin(6.0 * theta - t * 2.69 + 1.9) * 0.35 +
    cos(3.0 * theta + t * 1.07 + 3.1) * 0.20;

  float wRadial =
    sin(2.0 * theta - t * 1.41 + 0.4) * 0.55 +
    cos(5.0 * theta + t * 2.11 + 2.0) * 0.45;

  vec2 radialDir = r > 0.0001 ? p.xy / r : vec2(0.0);
  vec2 tangentDir = vec2(-radialDir.y, radialDir.x);

  p.z += tentacleMask * tipFactor * wLift * 0.019;
  p.xy += tentacleMask * tipFactor * tangentDir * wSwirl * 0.011;
  p.xy += tentacleMask * tipFactor * radialDir * wRadial * 0.008;

  // Gentle sea-creature mantle pulse at the top (z > 0.095)
  float mantleMask = smoothstep(0.088, 0.135, p.z);
  float pulse = orgWave(t, 1.35, 0.5);
  p.xy *= 1.0 + mantleMask * pulse * 0.055;
  p.z += mantleMask * pulse * 0.004;

  return p;
}
`,

  // Magma Ifrit: wings flap dynamically, head looks around, 4 legs tread in air, body breathes
  magmaifrit: `
vec3 applyIdleDeform(vec3 p, float t) {
  float ax = abs(p.x);
  float sx = p.x >= 0.0 ? 1.0 : -1.0;

  // Wings (|x| > 0.020, z > 0.036, y < 0.022)
  float wingMask = smoothstep(0.019, 0.032, ax) * smoothstep(0.032, 0.054, p.z) * (1.0 - smoothstep(0.010, 0.034, p.y));
  if (wingMask > 0.001) {
    float wingArm = clamp((ax - 0.020) / 0.050, 0.0, 1.0);
    // Asymmetric flap + feather tip lag
    float flapPhase = t * 3.45 - wingArm * 0.85 - (0.015 - p.y) * 5.0;
    float flap = sin(flapPhase) * 0.65 + sin(flapPhase * 2.0 + 0.4) * 0.16 + orgWave(t, 1.17, 1.3) * 0.25;
    float flapAngle = sx * (0.28 * flap + 0.08);
    vec3 wingPivot = vec3(sx * 0.020, p.y, 0.072);
    vec3 winged = rotateAroundPivotY(p, wingPivot, flapAngle);
    // Slight forward/back wing sweep
    winged.y += flap * wingArm * 0.008;
    p = mix(p, winged, wingMask);
  }

  // Head & horns (y > 0.034, z > 0.048)
  float headMask = smoothstep(0.032, 0.052, p.y) * smoothstep(0.046, 0.070, p.z);
  if (headMask > 0.001) {
    float yaw = orgWave(t, 0.95, 2.1) * 0.18;
    float pitch = orgWave(t, 1.42, 0.8) * 0.12;
    vec3 headPivot = vec3(0.0, 0.042, 0.072);
    vec3 headed = rotateAroundPivotZ(p, headPivot, yaw);
    headed = rotateAroundPivotX(headed, headPivot, pitch);
    p = mix(p, headed, headMask);
  }

  // 4 legs dangling/treading gently in mid-air (z < 0.042, |x| < 0.024)
  float legMask = (1.0 - smoothstep(0.024, 0.045, p.z)) * (1.0 - smoothstep(0.020, 0.028, ax));
  if (legMask > 0.001) {
    float legDepth = clamp((0.044 - p.z) / 0.044, 0.0, 1.0);
    float legPhase = (p.x >= 0.0 ? 0.0 : 1.7) + (p.y >= 0.0 ? 0.0 : 2.9);
    float swing = orgWave(t, 2.35, legPhase);
    vec3 hipPivot = vec3(p.x, p.y, 0.042);
    vec3 legged = rotateAroundPivotX(p, hipPivot, swing * 0.22 * legDepth);
    legged.z += max(0.0, swing) * 0.005 * legDepth;
    p = mix(p, legged, legMask);
  }

  // Subtle chest breathing
  float chestMask = smoothstep(0.035, 0.065, p.z) * (1.0 - smoothstep(0.095, 0.125, p.z)) * (1.0 - wingMask);
  float breath = orgWave(t, 1.55, 0.2);
  p.xy *= 1.0 + chestMask * breath * 0.035;

  return p;
}
`,

  // Celestial Pegasus / Unicorn: flapping wings, prancing/walking legs, swishing tail, nodding head
  unicorn: `
vec3 applyIdleDeform(vec3 p, float t) {
  float ax = abs(p.x);
  float sx = p.x >= 0.0 ? 1.0 : -1.0;

  // Wings (|x| > 0.015, z > 0.042, y < 0.032)
  float wingMask = smoothstep(0.014, 0.023, ax) * smoothstep(0.040, 0.056, p.z) * (1.0 - smoothstep(0.020, 0.036, p.y));
  if (wingMask > 0.001) {
    float wingArm = clamp((ax - 0.015) / 0.037, 0.0, 1.0);
    float flapPhase = t * 3.15 - wingArm * 0.90;
    float flap = sin(flapPhase) * 0.62 + sin(flapPhase * 2.0 + 0.3) * 0.15 + orgWave(t, 1.09, 0.9) * 0.25;
    vec3 wingPivot = vec3(sx * 0.015, p.y, 0.065);
    vec3 winged = rotateAroundPivotY(p, wingPivot, sx * (0.30 * flap + 0.06));
    winged.y += flap * wingArm * 0.005;
    p = mix(p, winged, wingMask);
  }

  // Tail swish (y < -0.022, |x| < 0.016, z > 0.012)
  float tailMask = (1.0 - smoothstep(-0.030, -0.018, p.y)) * (1.0 - smoothstep(0.012, 0.022, ax)) * smoothstep(0.008, 0.024, p.z);
  if (tailMask > 0.001) {
    float tailLen = clamp((-0.020 - p.y) / 0.032, 0.0, 1.0);
    float swish = orgWave(t, 2.25, 1.4 - tailLen * 0.9);
    float lift = orgWave(t, 1.73, 0.4);
    p.x += tailMask * tailLen * swish * 0.009;
    p.z += tailMask * tailLen * lift * 0.005;
  }

  // Head & neck (y > 0.016, z > 0.052, |x| < 0.017)
  float headMask = smoothstep(0.012, 0.024, p.y) * smoothstep(0.050, 0.072, p.z) * (1.0 - smoothstep(0.013, 0.020, ax));
  if (headMask > 0.001) {
    float nod = orgWave(t, 1.45, 0.3) * 0.15;
    float look = orgWave(t, 0.87, 2.4) * 0.18;
    vec3 neckPivot = vec3(0.0, 0.016, 0.058);
    vec3 headed = rotateAroundPivotZ(p, neckPivot, look);
    headed = rotateAroundPivotX(headed, neckPivot, nod);
    p = mix(p, headed, headMask);
  }

  // 4 legs walking / prancing gait (z < 0.042, |x| < 0.018, y in [-0.028, 0.032])
  float legMask = (1.0 - smoothstep(0.028, 0.044, p.z)) * (1.0 - smoothstep(0.014, 0.020, ax)) * smoothstep(-0.030, -0.020, p.y);
  if (legMask > 0.001) {
    float legDrop = clamp((0.042 - p.z) / 0.042, 0.0, 1.0);
    // Diagonal trot pairing: (FL + BR) vs (FR + BL), with organic speed variation
    float isDiagA = ((p.x >= 0.0) == (p.y >= 0.0)) ? 0.0 : 3.14159;
    float walkPhase = t * 3.6 + sin(t * 0.73) * 0.45 + isDiagA;
    float stride = sin(walkPhase);
    vec3 hipPivot = vec3(p.x, p.y, 0.042);
    vec3 legged = rotateAroundPivotX(p, hipPivot, stride * 0.28 * legDrop);
    legged.z += max(0.0, cos(walkPhase)) * 0.007 * legDrop;
    p = mix(p, legged, legMask);
  }

  return p;
}
`,

  // Rafflesia: petals sway & breathe out of phase like a living giant flower, soil stays anchored
  bunga: `
vec3 applyIdleDeform(vec3 p, float t) {
  float r = length(p.xy);
  float theta = atan(p.y, p.x);

  // Anchor soil base at z <= 0.008
  float groundPin = smoothstep(0.006, 0.016, p.z);
  float petalMask = smoothstep(0.018, 0.042, r) * groundPin;

  // Non-synced floral breeze ripple across the 5 petals
  float breeze =
    sin(5.0 * theta + t * 1.41) * 0.45 +
    cos(3.0 * theta - t * 2.09 + 1.2) * 0.35 +
    sin(2.0 * theta + t * 0.93 + 2.7) * 0.25;

  float breath = orgWave(t, 1.28, 0.4);

  p.z += petalMask * (breeze * 0.0065 + breath * 0.004);
  vec2 radialDir = r > 0.0001 ? p.xy / r : vec2(0.0);
  p.xy += petalMask * radialDir * breath * 0.0035;

  // Center disc & spikes gentle organic pulse
  float centerMask = (1.0 - smoothstep(0.018, 0.036, r)) * smoothstep(0.020, 0.035, p.z);
  p.z += centerMask * orgWave(t, 1.67, 1.7) * 0.0028;
  p.xy *= 1.0 + centerMask * orgWave(t, 1.67, 0.9) * 0.03;

  return p;
}
`,

  // Polar Bear: grounded paws, deep torso breathing, curious head sniffing & jaw motion
  polarbear: `
vec3 applyIdleDeform(vec3 p, float t) {
  float groundPin = smoothstep(0.006, 0.042, p.z);

  // Deep slow chest breathing (torso y in [-0.08, 0.06], z > 0.035)
  float torsoMask = groundPin * (1.0 - smoothstep(0.055, 0.085, p.y));
  float breath = orgWave(t, 1.25, 0.2);
  p.x *= 1.0 + torsoMask * breath * 0.032;
  p.z += torsoMask * breath * 0.004;

  // Subtle weight shift side-to-side on body while paws stay planted
  float sway = orgWave(t, 0.81, 1.5);
  p.x += groundPin * sway * 0.0045;

  // Head & snout sniffing/looking around (y > 0.055, z > 0.040)
  float headMask = smoothstep(0.052, 0.078, p.y) * smoothstep(0.038, 0.068, p.z);
  if (headMask > 0.001) {
    float yaw = orgWave(t, 0.78, 0.6) * 0.16;
    float sniff = orgWave(t, 1.95, 1.8) * 0.09 + orgWave(t, 0.92, 0.1) * 0.07;
    vec3 neckPivot = vec3(0.0, 0.058, 0.075);
    vec3 headed = rotateAroundPivotZ(p, neckPivot, yaw);
    headed = rotateAroundPivotX(headed, neckPivot, sniff);

    // Subtle jaw breathing on lower snout (y > 0.080, z < 0.082)
    float jawMask = smoothstep(0.078, 0.096, p.y) * (1.0 - smoothstep(0.068, 0.084, p.z));
    headed.z -= jawMask * max(0.0, orgWave(t, 1.25, 2.2)) * 0.003;

    p = mix(p, headed, headMask);
  }

  return p;
}
`,

  // Woolly Mammoth: flowing trunk curl/sway, ear flapping, majestic head nod, deep breathing
  woollymammoth: `
vec3 applyIdleDeform(vec3 p, float t) {
  float ax = abs(p.x);
  float sx = p.x >= 0.0 ? 1.0 : -1.0;
  float groundPin = smoothstep(0.008, 0.048, p.z);

  // Heavy slow breathing + subtle weight shift on body
  float torsoMask = groundPin * (1.0 - smoothstep(0.050, 0.080, p.y));
  float breath = orgWave(t, 1.05, 0.4);
  p.x *= 1.0 + torsoMask * breath * 0.028;
  p.z += torsoMask * breath * 0.004;
  p.x += groundPin * orgWave(t, 0.68, 1.9) * 0.004;

  // Trunk (|x| < 0.024, y > 0.062, z in [0.015, 0.168])
  float trunkMask = smoothstep(0.060, 0.076, p.y) * (1.0 - smoothstep(0.018, 0.028, ax)) * (1.0 - smoothstep(0.135, 0.165, p.z));
  if (trunkMask > 0.001) {
    // Traveling wave from upper face (z=0.14) down to trunk tip (z=0.02)
    float trunkLen = clamp((0.145 - p.z) / 0.125, 0.0, 1.0);
    float swayX = orgWave(t, 1.38, 0.7 - trunkLen * 1.45);
    float curlY = orgWave(t, 1.12, 2.1 - trunkLen * 1.20);
    p.x += trunkMask * trunkLen * trunkLen * swayX * 0.018;
    p.y += trunkMask * trunkLen * trunkLen * curlY * 0.014;
    p.z += trunkMask * trunkLen * max(0.0, curlY) * 0.009;
  }

  // Ears flapping softly (|x| > 0.028, y in [0.0, 0.075], z in [0.05, 0.155])
  float earMask = smoothstep(0.026, 0.036, ax) * smoothstep(0.000, 0.025, p.y) * (1.0 - smoothstep(0.065, 0.082, p.y)) * smoothstep(0.048, 0.075, p.z);
  if (earMask > 0.001) {
    float earArm = clamp((ax - 0.028) / 0.022, 0.0, 1.0);
    float earFlap = orgWave(t, 1.85, 0.3 + sx * 0.25);
    vec3 earPivot = vec3(sx * 0.028, 0.042, 0.105);
    vec3 eared = rotateAroundPivotZ(p, earPivot, sx * earFlap * 0.24 * earArm);
    p = mix(p, eared, earMask);
  }

  // Head & tusks slow majestic nod & look-around (y > 0.025, z > 0.055)
  float headMask = smoothstep(0.022, 0.052, p.y) * smoothstep(0.052, 0.085, p.z) * (1.0 - trunkMask * 0.65);
  if (headMask > 0.001) {
    float nod = orgWave(t, 0.94, 1.1) * 0.08;
    float yaw = orgWave(t, 0.63, 2.5) * 0.10;
    vec3 headPivot = vec3(0.0, 0.038, 0.105);
    vec3 headed = rotateAroundPivotZ(p, headPivot, yaw);
    headed = rotateAroundPivotX(headed, headPivot, nod);
    p = mix(p, headed, headMask);
  }

  return p;
}
`,
};

function organicWaveJs(t, speed, phase = 0) {
  const x = t * speed + phase;
  return (
    Math.sin(x) * 0.52 +
    Math.sin(x * 1.61803 + phase * 0.71) * 0.3 +
    Math.sin(x * 2.41421 - phase * 1.13) * 0.18
  );
}

const BODY_MOTIONS = {
  kraken(group, basePos, baseRot, t) {
    // Floating smoothly above the card (+Z is up off the card)
    const hover = 0.06 + organicWaveJs(t, 1.25, 0.4) * 0.032;
    group.position.set(
      basePos.x + organicWaveJs(t, 0.72, 1.1) * 0.018,
      basePos.y + organicWaveJs(t, 0.86, 2.7) * 0.014,
      basePos.z + hover,
    );
    group.rotation.set(
      baseRot.x + organicWaveJs(t, 0.91, 0.3) * 0.07,
      baseRot.y + organicWaveJs(t, 0.83, 2.2) * 0.07,
      baseRot.z + organicWaveJs(t, 0.67, 1.9) * 0.14,
    );
  },

  magmaifrit(group, basePos, baseRot, t) {
    // Hovering off the card in sync with wing flaps + subtle dynamic lean
    const hover = 0.065 + Math.sin(t * 3.45 - 0.5) * 0.022 + organicWaveJs(t, 1.17, 1.3) * 0.018;
    group.position.set(
      basePos.x + organicWaveJs(t, 0.85, 0.9) * 0.014,
      basePos.y + organicWaveJs(t, 0.79, 2.1) * 0.012,
      basePos.z + hover,
    );
    group.rotation.set(
      baseRot.x + organicWaveJs(t, 1.1, 0.4) * 0.06,
      baseRot.y + organicWaveJs(t, 0.95, 2.8) * 0.05,
      baseRot.z + organicWaveJs(t, 0.74, 1.6) * 0.11,
    );
  },

  unicorn(group, basePos, baseRot, t) {
    // Light prancing/hovering bounce
    const bounce = 0.03 + Math.abs(Math.sin(t * 3.6 + Math.sin(t * 0.73) * 0.45)) * 0.018 + organicWaveJs(t, 1.09, 0.9) * 0.012;
    group.position.set(
      basePos.x + organicWaveJs(t, 0.77, 1.4) * 0.012,
      basePos.y,
      basePos.z + bounce,
    );
    group.rotation.set(
      baseRot.x + organicWaveJs(t, 1.35, 0.6) * 0.045,
      baseRot.y + organicWaveJs(t, 0.88, 1.1) * 0.04,
      baseRot.z + organicWaveJs(t, 0.69, 2.3) * 0.10,
    );
  },

  bunga(group, basePos, baseRot, t) {
    // Grounded flower: no vertical float, just subtle organic tilt
    group.position.copy(basePos);
    group.rotation.set(
      baseRot.x + organicWaveJs(t, 0.85, 0.7) * 0.025,
      baseRot.y + organicWaveJs(t, 0.73, 2.5) * 0.025,
      baseRot.z + organicWaveJs(t, 0.55, 1.4) * 0.035,
    );
  },

  polarbear(group, basePos, baseRot, t) {
    // Grounded bear: subtle head/shoulder lean & micro weight-shift
    group.position.copy(basePos);
    group.rotation.set(
      baseRot.x + organicWaveJs(t, 0.75, 0.5) * 0.025,
      baseRot.y + organicWaveJs(t, 0.81, 1.5) * 0.03,
      baseRot.z + organicWaveJs(t, 0.58, 1.8) * 0.07,
    );
  },

  woollymammoth(group, basePos, baseRot, t) {
    // Grounded mammoth: heavy majestic sway
    group.position.copy(basePos);
    group.rotation.set(
      baseRot.x + organicWaveJs(t, 0.62, 0.9) * 0.02,
      baseRot.y + organicWaveJs(t, 0.68, 1.9) * 0.028,
      baseRot.z + organicWaveJs(t, 0.49, 2.2) * 0.06,
    );
  },
};

export function attachProceduralIdle(cardId, modelRoot, modelScene) {
  const glslBody = CREATURE_GLSL[cardId];
  const timeUniform = { value: 0 };
  const patchedMaterials = new Set();

  if (glslBody) {
    modelScene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.frustumCulled = false;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || patchedMaterials.has(mat)) continue;
        patchedMaterials.add(mat);
        mat.customProgramCacheKey = () => `ar-idle-${cardId}`;
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = timeUniform;
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>\n${GLSL_HELPERS}\n${glslBody}`,
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>\ntransformed = applyIdleDeform(transformed, uTime);`,
            );
        };
        mat.needsUpdate = true;
      }
    });
  }

  const basePos = modelRoot.position.clone();
  const baseRot = modelRoot.rotation.clone();
  const updateBody = BODY_MOTIONS[cardId];

  // Start with a random non-zero phase offset so each scan feels alive right away
  let elapsed = Math.random() * 20;

  return {
    resetPhase() {
      elapsed = Math.random() * 25;
    },
    update(delta) {
      elapsed += delta;
      timeUniform.value = elapsed;
      if (updateBody) {
        updateBody(modelRoot, basePos, baseRot, elapsed);
      }
    },
  };
}
