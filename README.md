# HousePlan Studio

A concept-level house designer (a very simplified Revit) that runs entirely as a
static website — perfect for GitHub Pages. No build step, no server.

## Host it on GitHub Pages

1. Create a GitHub repo (e.g. `HousePlanStudio`).
2. Upload every file in this folder to the repo root (`index.html`, `app.js`,
   `style.css`, `vr.html`, `vr.js`, `.nojekyll`).
3. In the repo: **Settings → Pages → Build and deployment → Deploy from a
   branch → `main` / `(root)` → Save.**
4. Your site appears at `https://<username>.github.io/HousePlanStudio/`
   and the VR viewer at `https://<username>.github.io/HousePlanStudio/vr.html`.

> Three.js loads from a CDN, so the pages need an internet connection.
> To try it locally first, serve the folder (`python3 -m http.server`) and
> open `http://localhost:8000` — opening `index.html` as a file won't load
> the JavaScript modules.
> WebXR (VR) requires HTTPS — GitHub Pages provides it automatically.

## Designer (`index.html`)

- **2D floor plan** in feet with a 1 ft / 5 ft grid, ½ ft snapping, zoom and pan.
- Tools: select/move, **wall** (drag; hold Shift to lock horizontal/vertical),
  **room** (drag a rectangle; shows dimensions and sq ft), **door** and
  **window** (click a wall), **furniture/fixtures** (sofa, beds, kitchen,
  bathroom, stairs, car, trees…), pan, erase.
- **Levels**: set the number of levels above ground (1–5), toggle an optional
  **basement**, and pick what you're editing from the level list — Basement,
  Level 1…N, and **Roof** (roof planes are edited on the Roof level, over a
  ghost of the top floor). Each level shows its floor elevation. With a
  basement, the 3D ground turns translucent so the below-grade level is visible.
- Properties panel edits size, position, rotation, and color of anything selected.
- Building settings: wall height, roof style, roof height, wall and roof colors.
- **Roof**: auto gable/hip/flat roofs are clipped exactly to the building
  footprint (the area enclosed by the top level's walls — L-shaped houses get
  L-shaped roofs, no bounding-box overhang). For full control, switch to
  **Custom roof planes**: click *Roof plane(s) from footprint* (or drag with the
  Roof plane tool), then drag **Split roof** lines across a plane to divide it —
  each side automatically slopes away from the split line, so a center split
  makes a ridge. Select any plane to set its **slope/pitch** (rise per 12),
  **eave elevation** (height of its low edge), and **downslope direction**
  (N/E/S/W buttons or degrees). Planes show on the plan with a downslope arrow
  and pitch/eave label, and are saved in the project file and the .glb export.
- Undo/redo, duplicate, delete, fit-to-screen, live sq-ft stats.
- Work auto-saves in the browser (localStorage).

## AI generate

**✨ AI generate** (top bar) builds a plan from a description like
*"3-bedroom, 2-bath ranch, about 1800 sq ft, open kitchen, 2-car garage,
basement, craftsman style."*

- **Built-in generator** — no key or account needed; reads bedrooms, bathrooms,
  square footage, stories, garage, basement, office, open concept, and style
  words (ranch / craftsman / farmhouse / modern), then lays out rooms, walls,
  doors, windows, and furniture.
- **Your own AI** — optionally use OpenAI, Anthropic Claude, or OpenRouter with
  your API key (sent only to that provider, stored only in your browser), or a
  local Ollama model. The AI returns the same plan format, which is validated
  before loading.

Either way the result is a normal editable plan; undo restores the previous one.

## 3D

The 3D pane rebuilds live from the plan: room floors, walls with real door and
window openings (lintels, sills, glass, ajar door leafs), furniture, roof,
sun shadows. Orbit with the mouse. **Enter VR** also works right from the
designer on a Quest.

## Files

| Button | File | Use |
|---|---|---|
| ⬇ Project file | `*.house.json` | Re-open with **Open project** to keep editing exactly where you left off. |
| ⬇ 3D model (.glb) | `*.glb` | Standard 3D model — upload it to the VR viewer, or open in Blender / other 3D tools. Units are feet. |
| ⬇ 3D image | `*.png` | Snapshot of the 3D preview. |

## VR viewer (`vr.html`)

The upload endpoint for your exported model:

1. Open `vr.html` (on the Quest, use the Meta Quest Browser).
2. Drop in / choose your `.glb`. Feet are converted to meters so the house is
   true to life; switch the units selector if your model is already in meters.
3. Press **Enter VR**. Point a controller at the floor and pull the trigger to
   teleport; left thumbstick moves, right thumbstick snap-turns. You can also
   orbit the model on desktop before entering VR.

Concept tool only — not for construction, permitting, or engineering.
