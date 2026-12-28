# DOOMDASH

**Deliver or die trying.** A PS1-style driving game about delivering food in a city full of sleeping zombies. It runs in the browser.

### [▶ Play it now](https://zmroth.github.io/doomdash/)

![Driving through Doom City to pick up an order from Taco Hell](docs/gameplay.png)

You're an independent contractor. The app pays you to pick up orders from places like Burger Kill, McDeads and Doomino's Pizza, and to deliver them before the timer runs out. The people standing motionless in the street are not statues.

## How to play

1. Pick one of two orders.
2. Follow the arrow to the restaurant, then to the customer.
3. **Keep the noise down.** Speed is loud, and braking, crashing and honking are louder. Noise wakes zombies, and each one that wakes can wake its neighbors.
4. Coast through crowds. If three zombies surround your car, your shift is over.
5. Deliver on time to raise your star rating. More stars mean better pay and shorter deadlines. At 5 stars you unlock the VIP order, and completing it wins the game.

![A zombie walking up to the stopped delivery car](docs/zombie.jpg)

Drifts and near misses build combos and buy extra time, and there are power-ups on the road. Look out for sprinters, tanks, screamers that wake everything nearby, the rival driver, and the occasional horde.

## Zones

| Sunset Beach | Pine Peak |
|---|---|
| ![Zombies chasing the car past beach houses](docs/sunset-beach.jpg) | ![Driving past pine trees and cabins](docs/pine-peak.jpg) |

You start in Doom City. Sunset Beach unlocks at $500 in total earnings and Pine Peak at $1,500. Your earnings only count when you win a shift, and your progress is saved in your browser. Choose a zone with **Select delivery zone** on the title screen.

## Controls

| Key | Action |
|---|---|
| `W` `A` `S` `D` or arrow keys | Drive |
| `Space` | Handbrake, for drifting |
| `Shift` | Brake |
| `H` | Horn. Wakes everything. Sometimes that's the plan. |

USB gamepads work too, with rumble where the browser supports it.

## Run it locally

Needs Node 20.19 or later.

```bash
git clone https://github.com/zmroth/doomdash.git
cd doomdash
npm ci
npm run dev
```

Then open http://localhost:5173. `npm run build` puts a static build in `dist/`, and every push to `main` deploys to GitHub Pages.

## How it's built

[three.js](https://threejs.org/), TypeScript and Vite, with no game engine. Every zone is generated in code, and the PS1 look comes from custom shaders for vertex snapping, dithering and scanlines.

| Folder | What's there |
|---|---|
| `src/Game.ts` | The main loop, and where everything connects |
| `src/config.ts` | Most of the balance numbers: speeds, timers, noise, order tiers |
| `src/entities/` | The car and its physics, zombies, the rival driver |
| `src/systems/` | Deliveries, noise, tricks, power-ups, collisions |
| `src/graphics/` | Shaders, camera, rain, effects |
| `src/world/` | The three zones, roads, restaurants |

I built it with a lot of help from Claude Code.

## License

[MIT](LICENSE)

DOOMDASH is a parody and isn't affiliated with any delivery service, restaurant or game it pokes fun at.
