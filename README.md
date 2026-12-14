# Astral Wake

**[Play Astral Wake in your browser](https://astral-wake.vercel.app/)**

A short, playable Astra 6.3 showcase set in Eclipse Square. A golden moon hangs over a rain-soaked Art Deco district. Cross the plaza, collect five star shards and seal the rift.

![Eclipse Square in the running game](screenshots/eclipse-square.webp)

## Play

Use a WebGL 2 browser. For offline play, [download the single-file build](https://github.com/rafaelrabl/astral-wake/raw/refs/heads/main/docs/index.html) and open it locally. The first key press or click starts the audio. The standalone build was tested offline in desktop Chrome.

Approach the violet rift to start the encounter. Each wave introduces a different threat. Choose one of three random powers between waves. Your choices last until the run ends. You can keep exploring after victory.

| Control | Action |
| --- | --- |
| WASD | Move relative to the camera |
| Mouse drag or arrow keys | Orbit the camera |
| Mouse wheel | Adjust distance |
| J or left click | Strike. Hold J for a four-hit combo |
| K or right click | Cast Starfall on a nearby enemy |
| Shift | Dodge in your movement direction |
| Space | Jump. Press again in the air for a second jump |
| Q | Toggle target lock |
| 1, 2, 3 | Choose a power |
| Esc or P | Pause, see controls or start a new run |
| M / F | Sound / fullscreen |

On touchscreens, drag the left half to move and the right half to turn. Tap or hold the command buttons. Landscape gives the clearest view.

Every blue shard adds 5 max HP. Three are on the plaza and two are across the floating platforms on opposite sides. A missed jump returns you to the square. In battle, land sword strikes to replenish MP. Dodge as a warning ring fills to recover MP and briefly slow time. Aerial strikes deal extra damage.

![The final wave in Chrome](screenshots/vesper.webp)

## Development

The game uses Three.js, Web Audio and Vite. Run the following in the project directory with Node.js 22.12 or newer.

| Command | Result |
| --- | --- |
| `npm ci` | Install the locked dependencies |
| `npm run dev` | Start the local development server |
| `npm test` | Run movement, combat and full-run tests |
| `npm run build` | Build a static site in `dist/` |
| `npm run preview` | Serve the built site locally |
| `npm run portable` | Rebuild the standalone HTML game |
| `npm run public:offline` | Refresh the single-file public download in `docs/index.html` |
| `npm run check` | Build and play a run in locally installed Chrome |
| `node scripts/check.mjs --offline` | Exercise the standalone game with web requests blocked |
| `node scripts/check.mjs --live` | Test the Vercel production site |

### Deployment

Vercel builds the [live game](https://astral-wake.vercel.app/) from the GitHub `main` branch using Vite. Run `npm run public:offline` before committing a game update to refresh the separate offline download.

The Chrome check drives gameplay with real inputs and captures screenshots in the operating system's temporary folder. Run duration, enemy placement and choices can vary.

### Files

- `src/run.js` contains the simulation, enemy behavior and upgrades.
- `src/main.js` coordinates rendering, camera movement, sound and effects.
- `src/hero.js` and `src/foes.js` build and animate the characters.
- `src/city.js`, `src/world.js`, `src/rain.js` and `src/eclipse.js` build the world and boss arena.
- `src/input.js`, `src/ui.js` and `src/style.css` provide controls and the HUD.

The 3D models and animation were built for this game. The public version synthesizes the music, weather and combat cues live with Web Audio. See [ART.md](ART.md) for image prompts and [third-party notices](public/THIRD_PARTY_NOTICES.txt) for the Three.js and font licenses.
