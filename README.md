# WildLens AR — Markerless WebAR Flora & Fauna Trading Cards

> **Scan clean, aesthetic trading cards directly from your mobile browser — no app install, no QR codes, no barcodes.**

WildLens AR is a lightweight, 100% client-side **WebAR** experience built with **MindAR** and **Three.js**. Point your phone camera at any of the 6 illustrated Flora & Fauna cards to summon animated 3D creatures, then tap the 3D specimen or its floating hotspot pin to open an interactive **3D Specimen Card** with real-world biological facts.

---

## Key Features

- **Zero-App, Zero-Barcode Image Tracking:** Uses Natural Feature Tracking (`MindARThree`) so card artwork stays clean and aesthetic.
- **Organic Procedural Idle Animations (GPU):** Custom GLSL vertex shaders (`onBeforeCompile`) with irrational-frequency harmonics so wings flap, tentacles wave independently, trunks sway, and petals breathe without mechanical looping.
- **Interactive 3D Specimen Cards:** Tap any 3D model (raycasting) or its floating 3D-projected hotspot pin to reveal a billboarded 3D info card with scientific name, era/year, diet, habitat, and real-world facts.
- **Optimized Asset Pipeline:** Converts source `.fbx` models to `.glb`, strips dummy white emissive maps, and compiles all 6 card targets into a single `cards.mind` file.
- **Runs Locally over Wi-Fi (HTTPS) or Free Static Hosting:** Built with Vite + `@vitejs/plugin-basic-ssl` for instant local mobile testing.

---

## Included Flora & Fauna Specimens

| Card | Species | Classification | Era / Status |
| :--- | :--- | :--- | :--- |
| **Woolly Mammoth** | *Mammuthus primigenius* | Prehistoric Fauna • Herbivore | ± 400,000 – 4,000 years ago |
| **Frost Polar Bear** | *Ursus maritimus* | Arctic Fauna • Carnivore | Present (Vulnerable) |
| **Rafflesia** | *Rafflesia arnoldii* | Endemic Flora • Holo-parasite | Discovered 1818 (Endangered) |
| **Kraken** | *Architeuthis dux* (Giant Squid) | Deep-Sea Fauna • Carnivore | Present (300–1,000 m depth) |
| **Celestial Pegasus** | *Equus ferus* (Horse-inspired) | Terrestrial Fauna • Herbivore | Domesticated ± 3500 BCE |
| **Magma Ifrit** | *Draco volans* (Flying Lizard) | Tropical Reptile • Insectivore | Present (Southeast Asia) |

---

## Project Structure

```text
.
├── card/                  # 6 source trading card PNGs + card back
├── fbx/                   # Source 3D FBX models
├── obj/                   # Source OBJ exports & textures
└── web-ar/                # WebAR application (Vite + MindAR + Three.js)
    ├── public/
    │   ├── cards/         # Prepared card images (card-0.png .. card-5.png)
    │   ├── models/        # Optimized GLB models
    │   └── targets/       # Compiled MindAR target file (cards.mind)
    ├── scripts/           # Asset preparation, FBX->GLB & .mind compilers
    └── src/
        ├── cardsConfig.js     # Specimen metadata & 3D transforms
        ├── proceduralIdle.js  # Non-looping GLSL vertex & body animations
        ├── specimenCard3d.js  # 3D billboarded specimen info cards
        └── main.js            # MindAR + Three.js scanner & raycaster
```

---

## Quick Start (Local Wi-Fi)

1. **Install dependencies:**
   ```bash
   cd web-ar
   npm install
   ```

2. **Start the local HTTPS dev server:**
   ```bash
   npm run dev
   ```

3. **Open on your phone (same Wi-Fi):**
   Open `https://<YOUR-PC-LOCAL-IP>:5173` in Chrome (Android) or Safari (iOS), accept the local self-signed SSL prompt once (*Advanced → Proceed*), allow camera access, and point at any card in `card/`.

---

## Rebuilding Assets (Optional)

If you update any card artwork in `card/` or 3D models in `fbx/`:

```bash
cd web-ar
npm run prepare-assets
```

You can also use the built-in browser target compiler at `https://localhost:5173/compiler.html`.

---

## Deploy for Free

Since WildLens AR runs 100% in the browser (~10 MB total static assets), you can deploy `web-ar/` for free on **Cloudflare Pages**, **Vercel**, **Netlify**, or **GitHub Pages**:

- **Root Directory:** `web-ar`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
