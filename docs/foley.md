# Astral Wake sound effects

The public game uses [46 stereo cues](../public/mix/foley-borealis.mp3). The recordings and designed effects listed below were released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The credits link to the original downloads and their license notices.

## Movement and combat

- Fantozzi, edited by qubodup, [Footsteps](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone). Six stone steps form the footfalls and landings.
- Vehicle, [Fantasy Weapons and Apparel](https://opengameart.org/content/fantasy-weapons-and-apparel-sfx-library). Buckles, metal scrapes and ringing clashes.
- qubodup, [Bamboo swishes](https://opengameart.org/content/swish-bamboo-stick-weapon-swhoshes), and artisticdude, [Swishes Sound Pack](https://opengameart.org/content/swishes-sound-pack). Swings, dodges, jumps and rushing air.
- Independent.nu, submitted by qubodup, [37 Hits and Punches](https://opengameart.org/content/37-hitspunches). Impact transients.
- rubberduck, [80 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx). Chains, gems, creature roars and fire.

## Magic, interface and weather

- Robin Lamb, [UI Sound Effects](https://opengameart.org/content/ui-sound-effects-button-clicks-user-feedback-notifications), from VCSL and VSCO 2 CE. Chimes, bells and mechanical clicks.
- bart, [Ice Spells](https://opengameart.org/content/ice-spells), using a recording by Stephan at pdsounds. Cracking, scattering fragments and sparks.
- Ylmir, [Rain](https://opengameart.org/content/rain-loopable). Three window recordings layered for rain, wind and distant water.
- TinyWorlds, [Storm & Siren](https://opengameart.org/content/storm-siren). A short section of storm rumble.
- rubberduck, [40 Water, Splash and Slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx). Splashes, drops and surf.

Additional layers came from untamedpixels’ [150 Combat Sound Effects](https://opengameart.org/content/150-combat-sound-effects). The collection's `LICENSES.txt` identifies the sources by filename suffix.

| Suffix | Artist and collection | Layers |
|---|---|---|
| s01 | Cosmo Myzrail Gorynych, [Bleeps and Bloops](https://comigo.itch.io/bleeps-n-bloops) | Glass |
| s02, s03, s04 | Kenney, [Impact Sounds](https://kenney.nl/assets/impact-sounds), [RPG Audio](https://kenney.nl/assets/rpg-audio) and [Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | Low hits, metallic draws and bass rumbles |
| s06, s07, s08 | lentikula, [Basic](https://lentikula.itch.io/freecc0-basic-spell-impacts-sfx), [Druid](https://lentikula.itch.io/druid-spell-impacts) and [Healing Spell Impacts](https://lentikula.itch.io/healing-spell-impacts) | Ice, lightning, wind, earth and healing effects |

## Playback

The game mixes use trimmed and layered clips with pitch shifts, filtering, stereo placement, compression and reverb. The opening rush peaks 820 ms after it starts, in sync with the comet. Three light hits, two heavy hits, four footfalls and alternate landings, spell casts and enemy defeats rotate during play.

The bank is a 44.1 kHz, 160 kbps stereo MP3. [The cue sheet](../src/foley.js) gives the offset, duration and linear gain of each cue. The gains were measured after encoding and decoding. The 120 ms of silence between cues separates their tails during playback. Rain loops within its own 16-second slice.
