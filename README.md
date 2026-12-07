# Editorial Developer Portfolio — Md Rehaan Alam

Interactive 3D developer portfolio built with **Vite**, **Three.js**, and **Tailwind CSS**, featuring:
- **Blender 3D Particle Hero Name** (`MD REHAAN / ALAM`): `48,738` GPU-instanced particles with localized spring-damper + curl-swirl physics and Glacier Blue hover illumination (`src/name3d.js`).
- **Interactive 3D Burgundy Smartphone**: Scroll-driven exploded-view disassembly (`src/scrollController.js`), live OLED screen `VideoTexture` playback (`src/videoController.js`), and raycasted hardware component inspector (`src/portfolio3d.js`).
- **Project Showcase & Live Android Demos**: Featured **FitAI** and **My Wallpaper** cards with on-demand **Appetize.io** cloud Android emulator embeds (`src/appetizeDemo.js`), plus live GitHub repository feed (`src/githubService.js`).

---

## Tech Stack

- **Build Tool**: Vite `^6.0.0`
- **3D / WebGL**: Three.js `^0.170.0` (`GLTFLoader`, `RoomEnvironment`, `OrbitControls`, `InstancedMesh`)
- **Styling**: Tailwind CSS CDN + custom editorial tokens (`src/style.css`)
- **Hosting Target**: Vercel (Static Vite SPA)

---

## Project Structure

```text
.
├── index.html                        # Editorial portfolio layout & sections
├── package.json                      # Dependencies & scripts (Node >= 20)
├── package-lock.json                 # Deterministic npm lockfile
├── vite.config.js                    # Three.js manualChunk splitting
├── vercel.json                       # Security & static asset cache headers
├── .env.example                      # Environment variable documentation
├── .gitignore
├── public/
│   ├── Md_Rehaan_Alam_Resume.pdf     # Downloadable resume
│   ├── data/
│   │   ├── animation_timeline.json
│   │   └── component_manifest.json   # 3D smartphone component metadata
│   ├── images/                       # Project screenshots (stitch_asset_1..7.png)
│   ├── models/
│   │   ├── md_rehaan_alam_name.glb   # 3D particle name sculpture (1.90 MB)
│   │   └── phone_exploded_web.glb    # Exploded smartphone GLB (1.19 MB)
│   └── videos/
│       ├── phone-screen-demo.mp4     # Smartphone OLED video (21.05 MB)
│       └── phone-screen-poster.jpg   # Poster fallback
└── src/
    ├── main.js                       # App bootstrap
    ├── name3d.js                     # 3D particle name physics & shader
    ├── portfolio3d.js                # 3D smartphone stage & component raycasting
    ├── scrollController.js           # Scroll-driven exploded-view controller
    ├── videoController.js            # OLED VideoTexture controller
    ├── appetizeDemo.js               # On-demand Appetize modal embeds
    ├── githubService.js              # GitHub REST feed + fallback
    └── style.css                     # Custom editorial styles
```

---

## Prerequisites

- **Node.js**: `>= 20.0.0` (tested on `v24.14.0`)
- **npm**: `>= 10`

---

## Local Development & Build

```bash
# Install dependencies deterministically
npm ci

# Start local dev server
npm run dev

# Build for production (outputs to dist/)
npm run build

# Preview production bundle locally
npm run preview
```

---

## Environment Variables

No client-side environment variables are required for deployment.
- **Security**: Never add `APPETIZE_API_TOKEN` or any secret with a `VITE_` prefix. Appetize embeds use public build IDs on demand.

---

## 3D & Video Assets

| Asset | Path | Size | Usage |
| --- | --- | --- | --- |
| 3D Name GLB | `public/models/md_rehaan_alam_name.glb` | 1.90 MB | 48,738-particle hero name + raycast core |
| Smartphone GLB | `public/models/phone_exploded_web.glb` | 1.19 MB | Interactive burgundy phone + exploded animation |
| Screen Video | `public/videos/phone-screen-demo.mp4` | 21.05 MB | Muted looping OLED `VideoTexture` |
| Video Poster | `public/videos/phone-screen-poster.jpg` | 193 KB | Fallback texture before/if video fails |

All assets are under GitHub's 100 MB file limit and Vercel's static deployment limits, so no Git LFS or external bucket is required.

---

## Deploying to Vercel

1. Go to **Vercel Dashboard → Add New Project**.
2. Import `rehaanalam0078-alm/My-Portfolio` (`main` branch).
3. Keep default Vite settings:
   - **Framework Preset**: `Vite`
   - **Root Directory**: `.`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Click **Deploy**.

---

## Troubleshooting

- **3D models or video 404 on deploy**: Confirm `public/models/*` and `public/videos/*` are present in the repository and Root Directory is `.`.
- **Fallback text shown instead of 3D name**: Indicates WebGL is disabled or `md_rehaan_alam_name.glb` failed to load; inspect browser console network tab.
- **Autoplay blocked on strict mobile browsers**: `ScreenVideoController` falls back to `phone-screen-poster.jpg` and unlocks playback on first user interaction.
