# Cold Blaze

A first-person winter survival game on a closed stretch of the Appalachian Trail. Five shelters, a snowstorm on your heels, and something keeping pace in the trees.

**[Play it in your browser](https://dedwa12.github.io/cold-blaze/)**

![Title screen: a campfire in front of a trail shelter at dusk](docs/title.jpg)

## How to play

Follow the white blazes from shelter to shelter before each storm front lands. Gather firewood around the shelter, light the fire, and keep it fed until the storm passes. Stress builds the whole way: sit by the fire or smoke to bring it down. Each leg adds a new cryptid, and each one has a weakness.

| Key | Action |
| --- | --- |
| W A S D | Walk |
| Shift | Run |
| Mouse | Look |
| E or click | Use, pick up, add wood |
| R | Sit by the fire |
| C | Smoke |
| F | Headlamp |
| T | Take or toss a burning brand |
| Q | Shout |
| J | Field notes |
| P or Esc | Pause |
| M | Mute |

Phones and tablets get touch controls. Progress is saved in your browser at each shelter.

![The trail near the last shelter in falling snow](docs/trail.jpg)

## Run it locally

There is no build step. Serve the folder and open the address it prints:

```sh
npx http-server .
```

Opening `index.html` straight from disk will not work, because browsers block JavaScript modules there.

## Code

- `index.html`: page, menus and heads-up display
- `js/main.js`: game rules, player, survival systems and tuning numbers (at the top)
- `js/world.js`: trail, terrain, forest, shelters, weather and the painted look
- `js/creatures.js`: the cryptids
- `js/audio.js`: all sound, generated in the browser

Built with [three.js](https://threejs.org) r160 (MIT, see `js/three.LICENSE.txt`).
