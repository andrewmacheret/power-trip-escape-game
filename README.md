# power-trip-escape-game

[![Build and deploy](https://github.com/andrewmacheret/power-trip-escape-game/actions/workflows/deploy.yml/badge.svg)](https://github.com/andrewmacheret/power-trip-escape-game/actions/workflows/deploy.yml) [![Canary](https://github.com/andrewmacheret/power-trip-escape-game/actions/workflows/canary.yml/badge.svg)](https://github.com/andrewmacheret/power-trip-escape-game/actions/workflows/canary.yml) [![License](https://img.shields.io/badge/license-MIT-lightgray.svg)](https://github.com/andrewmacheret/power-trip-escape-game/blob/main/LICENSE.md)

Power Trip is a point-and-click escape room built from the photos and videos of a family road trip through Washington.

**Chapter 1: The Iron Goat** starts at the Espresso Chalet on Highway 2 and follows the old Great Northern line along the Iron Goat Trail. Search the photos for clues, follow Bigfoot's footprints, call your mom, light up the dark tunnels, and get the old goat back on his feet.

**Chapter 2: Under Pressure** heads east to Dry Falls, the Gehrke Windmill Garden and Grand Coulee Dam. There are no passwords this time: turn the falls back on, spin the whirligigs for the lost shift log, trace the tangled outlet tubes, and open the right valves to restart the generators. Finish Chapter 1 and press **Continue**, pick a chapter from the menu under the title, or go straight to `?chapter=2`.

Play alone, or pick **Play with family** to share a room code. Everyone plays their own game, and a crew panel shows how far each person has gotten. The ending waits until the whole crew gets there. Each chapter has its own rooms and its own save.

See it running at [andrewmacheret.com/projects/power-trip](https://andrewmacheret.com/projects/power-trip).

![Power Trip screenshot](docs/screenshot.jpg?raw=true "Power Trip screenshot")

## How it works

- Plain JavaScript and [Vite](https://vite.dev/), no framework. Everything in a chapter (scenes, exits, hotspots, clues, hints and hashed answers) lives in `src/chapter1.json` or `src/chapter2.json`, and `src/main.js` draws it with reusable pieces: scene viewer, hotspots, flashlight beam, ring keypad, letter lock, goat dial and crew drawer. Chapter 2's own mechanics (falls that splash across photos, whirligigs, a forking blueprint, valve board and finale) are hooks in `src/chapter2.js`, built on a shared toggle-group helper in `src/lib.js` where each switch can drag others along, stick or start open. Its solutions are stored as hashes of the final falls and generator states, like Chapter 1's words.
- Drawings like footprints, plates, the lockbox, the gate, the water and the lasers are CSS and SVG on top of the photos, so the photos aren't edited.
- Sounds are the family singing "Mom Mom Mom", pitch-shifted in the browser with the Web Audio API. Other effects are synthesized. The background music is an original generative synth loop (`src/music.js`); its 🎵 toggle turns off only the music, never the singing.
- Progress is saved in `localStorage`.
- Family play is peer-to-peer over WebRTC with [Trystero](https://github.com/dmotz/trystero). Public Nostr relays only introduce the browsers to each other, so there's no server. Each player shares only their name, area and puzzle progress. If the browsers can't connect, everyone can still play alone.

## Development

Needs Node.js 24.

```bash
npm install

# dev server on http://localhost:5173
npm run dev

# checks that the clues spell the answers, the switch puzzles solve, and every scene, photo and sound exists
npm test

# production build in dist/
npm run build
```

Add `?dev` to the URL for a panel that solves puzzles, jumps to any scene, adds fake family members and outlines every hotspot.

`scripts/export-assets.sh` is the one-time export of photos, sounds and clips from Andrew's Immich server into `public/media`. The results are committed, so you don't need it to run the game.

## Health check

Once a day, the Canary workflow (`.github/workflows/canary.yml`) checks the page, its scripts and styles, a photo and a sound. It's started by [andrewmacheret/canary](https://github.com/andrewmacheret/canary).

## Deploy

Pushes to `main` run the tests, build the site, copy `dist/` to `s3://andrewmacheret.com/projects/power-trip`, and clear the CloudFront cache through GitHub Actions (see `.github/workflows/deploy.yml`). The workflow signs in to AWS with GitHub OIDC using the IAM role in the `AWS_ROLE_ARN` repo variable, and reads the CloudFront distribution ID from the `CLOUDFRONT_DISTRIBUTION_ID` repo variable.

## Run your own copy

Follow the [shared steps](https://github.com/andrewmacheret/andrewmacheret.com#running-your-own-copy-of-a-project) for hosting and the deploy workflow. There's nothing else to set up.

## Credits

Photos, videos and singing by the Macheret family, shared under this repo's MIT license, except:

- The Grand Coulee generator hall (`public/media/photos/generator-hall.jpg`) is Jet Lowe's 1996 photo for the Historic American Engineering Record, "Interior of Right Powerhouse, generator room, looking east" (HAER WA-139-B-14). It's a US government work in the public domain, from the [Library of Congress](https://www.loc.gov/pictures/item/wa0639.photos.371239p/) via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Interior_of_Right_Powerhouse,_generator_room,_looking_east._-_Columbia_Basin_Project,_Grand_Coulee_Dam_Powerplant_Complex,_Grand_Coulee,_Grant_County,_WA_HAER_WASH,13-GRACO,1B-14.tif). The well-known 1942 generator photo couldn't be traced to a public-domain original, so it isn't used.
- The laser show is drawn in SVG over the family's spillway photo, because the photos of the real show we found aren't public domain.

Emoji are drawn by your device.
