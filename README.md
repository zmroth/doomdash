# DOOMDASH

**Deliver or die trying.** A PS1-style driving game about delivering food through a zombie-infested city, in the browser.

### [▶ Play it now](https://zmroth.github.io/doomdash/)

![Driving through Doom City to pick up an order from Taco Hell](docs/gameplay.png)

You're an independent contractor. Accept an order, pick it up from places like Burger Kill, McDeads or Doomino's Pizza, and get it to the customer before the timer runs out. Zombies are not covered by your contractor agreement.

## What's in it

- **Three zones:** Doom City, then Sunset Beach and Pine Peak as your earnings unlock them
- **Zombies:** sprinters, tanks and screamers that wake everything nearby, plus horde events
- **Tricks:** drifts, near misses and air time build combos and buy you time
- **Power-ups:** speed boost, noise dampener, repair kit and bonus time
- **The look:** vertex snapping, dithering, scanlines, rain and a lot of dark

## Controls

| Key | Action |
|---|---|
| `W` `A` `S` `D` or arrow keys | Drive |
| `Space` | Handbrake |
| `Shift` | Brake |
| `H` | Horn |

USB gamepads work too, with rumble where the browser supports it.

## Run it locally

Needs Node 20.19 or later.

```bash
git clone https://github.com/zmroth/doomdash.git
cd doomdash
npm ci
npm run dev
```

Then open http://localhost:5173.

Built with [three.js](https://threejs.org/), TypeScript and Vite, with a lot of help from Claude Code.

## License

[MIT](LICENSE)

DOOMDASH is a parody and isn't affiliated with any delivery service, restaurant or game it pokes fun at.
