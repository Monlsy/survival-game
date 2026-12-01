# EMBERWILD — Survive the Long Night

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Monlsy/survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Monlsy/survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A top-down survival game: gather by day, build before dark, and hold the
fire through a night of wolves. Built for make.fun's
[best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

## How to play

Serve the game and open it in a desktop browser:

```sh
node serve.ts --port 8126
# open http://127.0.0.1:8126
```

Or open `game/index.html` directly — the game is plain static files with no
network requests.

## Controls

- **WASD / arrows** — move; **Shift** — sprint (burns hunger faster)
- **E / Space / click** — swing the axe: chop, mine, pick, or fight
- **B** — build menu, then **1–4** to pick, **click** the ground to place
- **1–6** — select a hotbar slot; **Q** — eat what's selected; **X** — cook raw meat at a campfire
- **P / Esc** — pause; **M** — mute; **R** — restart; **Enter / click** — start

## The loop

One day lasts 150 seconds: 90 of daylight, 15 of dusk, 45 of night. Trees give
wood, rocks give stone, berry bushes give berries, grass gives fiber. Spend
them on a campfire (wolves will not enter its light), walls, a lean-to that
mends you while you rest, or a torch to carry the light with you. Hunger
drains as you work; at zero, your health follows. Berries feed you a little,
raw meat is a bad bargain, cooked meat — made at a fire — is the real meal.
Each dawn the world grows a little back, and each night brings one more wolf
than the last. Survive the day, score 100; fell a wolf, score 50.

Every sound is synthesised with WebAudio — no audio files. All art is drawn
on canvas — no image assets.

## Files

- `game/src/world.js` — the rules: gathering, building, wolves, day/night, hunger, score
- `game/src/render.js` — canvas drawing: the world, day/night light, HUD, screens
- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — the seeded RNG behind the world and the screenshots
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised sound effects
- `game/src/shots.js` — the four screenshot scenes, driven through the real rules
- `game/src/main.js` — boot, the fixed-step loop, screens
