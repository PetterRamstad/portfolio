# RoomStudio: local-first AI interior design

RoomStudio is a room planner and AI furniture-replacement tool: you plan a room in 3D and 2D, upload a photo of the real room, mark a piece of furniture and get an edited image back. It is a working prototype with documented limits. Stack: React, TypeScript and Three.js in the browser; Python, FastAPI and SQLite on the backend; SwarmUI/SDXL for inpainting and Meta DINOv3 for vision.

<!-- TODO-IMAGE: 3D room view in the Planner workspace with furniture placed -->

## What it is

A local-first workspace for interior design. The frontend runs in a browser; the API and all AI inference run on your own machine. Your photos stay on your PC.

What works today:

- Planner and Furniture editor workspaces with a Three.js 3D scene and a draggable 2D floor plan.
- Furniture replacement in a real room photo, with a before/after review.
- Optional DINOv3 furniture detection and segmentation, reviewed by the user.
- A transparent preference recommender and an approve-then-execute design agent.

## My role

Built on my own (October to December 2026), with Claude and Codex as coding assistants: frontend, backend, models, tests and CI. Skills used: Python, FastAPI, SQLite, TypeScript, React, Three.js, pytest, Playwright and GitHub Actions.

## Why I built it

AI interior design was the theme of the ACIT4040 course project at OsloMet. RoomStudio is my independent take on that idea: a new codebase I built myself. It reuses and adapts preference and retrieval ideas from my own earlier course prototypes as optional, experimental modules.

## How it works

Pipeline: room photo -> mask (painted, or a reviewed DINOv3 proposal) -> SDXL inpainting via SwarmUI -> human review of the before/after -> saved design version.

<!-- TODO-IMAGE: Inpainting before/after: room photo with painted mask next to the generated replacement -->

**Local by default.** Out of the box, the API only accepts loopback clients. Remote mode refuses to start without a bearer token and explicit CORS origins.

**Furniture replacement.** The user paints a mask over the item (with undo/redo, zoom and pan) and writes a design brief. The backend sends the photo and mask to SwarmUI, which runs SDXL inpainting. Replacements made from a stored photo and a reviewed mask are saved as new design versions, and the original photo is never overwritten.

**Vision with a human in the loop.** DINOv3 ViT-L/16 with the dino.txt head produces text-aligned patch scores. RoomStudio groups high-scoring patches into furniture candidates, derives boxes and builds a proposal mask. The patch grid is coarser than the photo, so the user reviews and corrects the mask.

**Preference recommender.** A content-based model learns signed weights for styles, materials, colours and categories from explicit feedback ("Prefer this", "Dislike", "Not interested"). Scores and reasons are visible, and the first five recommendations are reordered to avoid near-duplicate products.

**Approve-then-execute agent.** The design agent uses a fixed set of registered tools. It prepares a replacement plan, records a critic/risk review and an input check, waits for user approval, and then atomically claims the run before calling the GPU. It cannot run shell commands or read arbitrary paths.

<!-- TODO-IMAGE: Draggable 2D floor plan next to the matching 3D view -->

**Testing and CI.** A pytest suite covers the API, the store, the recommender, the agent workflow and recovery after restarts. Playwright end-to-end tests run the UI against a mocked backend. GitHub Actions builds the frontend and runs the backend tests on pushes to main and feature branches, and on pull requests.

## What I learned

- **Separate the verified from the unverified.** CI tests the code with mocked models; it does not prove real GPU inference gives good results. I recorded that gap per phase and kept opt-in smoke tests for the real models.
- **Plan for missing models.** I started with Grounding DINO and SAM2 and later replaced both with DINOv3. Detection is optional: the manual mask editor stays available when it is not configured or fails.
- **Keep a human in the loop where the model is weak.** Inpainting is not pixel-perfect and DINOv3 masks are coarse, so review steps are built in. My image metrics flag regressions but are not a quality score.
- **Make the AI ask before it acts.** The agent is a bounded workflow, not a general LLM agent. Creating or approving a plan never starts GPU work on its own, and the atomic claim blocks duplicate generations.
- **Static hosting cannot reach a local GPU.** Vercel can host the frontend but not the local GPU process, so remote use needs a token-protected endpoint over a private network or tunnel.
- **Still open:** rate limiting for remote mode, a larger catalog to evaluate the recommender, and model checks on more rooms.

## Links

- Code: [github.com/PetterRamstad/RoomStudio](https://github.com/PetterRamstad/RoomStudio)
- More projects and contact: [github.com/PetterRamstad](https://github.com/PetterRamstad)
