# Astral Wake

**[Play Astral Wake in your browser](https://astral-wake.vercel.app/)**

An Astra 6.3 action RPG showcase. Follow the tram lines through Starfall Arcade, race across the roofs of Crown Heights and seal the rift in Eclipse Square.

![Starfall Arcade](screenshots/starfall-arcade.webp)

## Play

Use a WebGL 2 browser. For offline play, [download the single-file build](https://github.com/rafaelrabl/astral-wake/raw/refs/heads/main/docs/index.html) and open it locally. The first key press or click starts the audio. The standalone build was tested offline in desktop Chrome.

Click once inside the game to capture the mouse. Move it to look around, even while holding left-click to attack. Press **C** to free the cursor for the HUD or **Esc** to pause. Menus release the mouse automatically. If your browser blocks capture, mouse-look still works within the game window.

Follow the gold marker through the shopping district. Three patrols guard the main road. Slip into the side alleys to look for shards, or double jump onto the gold-edged canopy on the left. Take a running start and press jump again near the top of the first jump to clear each gap. The violet beacon on the west roofs marks a hidden blade and a sentry encounter.

![The Crown Heights jump route](screenshots/crown-heights.webp)

| Blade | How to get it | Effect |
| --- | --- | --- |
| Tideglass | Starting blade | Recover 6 MP per melee hit |
| Solstice | Clear the first patrol in Starfall Arcade | Combo finishers add a solar burst for 30 extra damage |
| Nightfall | Reach the violet beacon in Crown Heights | Slash 20% faster and deal 50% more damage in the air |

The second and third patrols and the [rooftop sentries](screenshots/nightfall.webp) each offer a choice of powers. In the square, approach the violet rift to start the three waves and earn two more powers. A square retry retains the equipment, shards and powers you brought into the fight. A new run resets everything. Use **Skip to square** from the pause menu for a quick arena run.

![Eclipse Square](screenshots/eclipse-square.webp)

| Control | Action |
| --- | --- |
| WASD | Move relative to the camera |
| Mouse movement or arrow keys | Orbit the camera |
| C | Toggle mouse-look and the free cursor |
| Mouse wheel | Adjust distance |
| J or left click | Strike. Hold either for a four-hit combo |
| K or right click | Cast Starfall on a nearby enemy |
| Shift | Dodge in your movement direction |
| Space | Jump. Press again in the air for a second jump |
| Q | Toggle target lock |
| R | Cycle unlocked blades, or choose one in the pause menu |
| 1, 2, 3 | Choose a power |
| Esc or P | Pause, see controls or start a new run |
| M / F | Sound / fullscreen |

On touchscreens, drag the left half to move and the right half to turn. Tap or hold the command buttons. Tap the blade name to switch. Landscape gives the clearest view.

Each of the eleven blue shards adds 5 max HP. Six are in the district, three in the square, and two across the floating platforms on opposite sides. A missed jump returns you to the square. In battle, land sword strikes to replenish MP. Dodge as a warning ring fills to recover MP and briefly slow time. Aerial strikes deal extra damage.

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
| `node scripts/check.mjs --public-offline --roofs` | Climb the canopies, unlock Nightfall and defeat the rooftop sentries in Chrome |
| `node scripts/check.mjs --public-offline --camera` | Test mouse-look, combat and cursor release in Chrome |
| `node scripts/check.mjs --live` | Test the Vercel production site |

### Deployment

Vercel builds the [live game](https://astral-wake.vercel.app/) from the GitHub `main` branch using Vite. Run `npm run public:offline` before committing a game update to refresh the separate offline download.

The Chrome check drives gameplay with real inputs and captures screenshots in the operating system's temporary folder. Run duration, enemy placement and choices can vary.

### Files

- `src/run.js` contains the simulation, enemy behavior and upgrades.
- `src/main.js` coordinates rendering, camera movement, sound and effects.
- `src/district.js` defines streets, roof heights, obstacles and patrols. `src/chase.js` handles enemy navigation around shop corners.
- `src/hero.js`, `src/hero-blades.js` and `src/foes.js` build and animate the characters.
- `src/city.js`, `src/world.js`, `src/rain.js` and `src/eclipse.js` build the world and boss arena.
- `src/input.js`, `src/ui.js` and `src/style.css` provide controls and the HUD.

The 3D models and animation were built for this game. The public version synthesizes the music, weather and combat cues live with Web Audio. See [ART.md](ART.md) for image prompts and [third-party notices](public/THIRD_PARTY_NOTICES.txt) for the Three.js and font licenses.
