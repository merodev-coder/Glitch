# Glitch Land

Open [the island](https://glitch.merodev1310.workers.dev/?land) or post a reusable **Play** invitation with `/line` or `/land` in a Glitch HQ channel. Each person who can see the invitation can click Play to open Glitch Land. Guests get a solo preview and 150 local points. To join other members, click the player count and sign in through Discord. Join the same Discord voice channel to talk. The web page does not capture microphones.

## Explore

- Walk with WASD or arrows. Hold Shift to sprint, Space to jump. Move the mouse to look, scroll to zoom, click once to capture the mouse, and use Escape to release it. V toggles first and third person. N mutes sound by default.
- Press M or tap the minimap. Select a pin or a destination to travel. Press M again to close the map. Press E or tap the entrance prompt to visit a game or shop. Open **Games** to choose any game, including Velvet Signal.
- **Race Island** takes you to Palm Bay, Ember Pass, Frostline or Nova Nights. Complete two laps against the CPU. The car follows the course. Use W/S to accelerate and brake, A/D to steer through corners, Shift or Space to boost, P to pause. Arrow keys and touch controls work too. Stay between the white lines for full speed.
- **Eight Ball** starts against the CPU. Switch to local two-player mode for a fresh rack on one device. Tap the felt or drag to aim. Adjust power, use +/− for fine aim and press Break or Shoot. Switch between angled and overhead views. After a foul, place the cue ball on the felt. The first legal pot after the break assigns solids and stripes. Sink your group, then tap a pocket to call the 8 before shooting. An early 8 or wrong pocket loses the rack. An 8 on the break is respotted.
- Visit **Thread Club** for shirts, pants and shoes, **Blade & Comb** for hair, faces and skin tones, and **Optic Lab** for watches, masks and glasses. Earn points with /daily, /work or Discord leveling. Anyone can use `/give points user:@member amount:100` including on themselves. Demo grants are capped at 10,000 a time and 100,000 held. They cannot be transferred or used for dashboard themes. The wardrobe spends demo points first. Reopen to refresh.
- The standard layout groups /more1 cat, /more1 pug, /more1 space and /more1 dadjoke under one command. Server workflows can change grouping. Dashboard labels reflect the registered paths.

## Velvet Signal

Use `/land` or `/line` and choose **Play → Games → Velvet Signal**. If prompted, link your Discord player first. Use the arrows to choose a mask. Each seat has its own mask. If your choice is taken the club assigns a free one.

- Pick **Seals** or **Echo**. **Play against the house** starts a local practice game with three opponents, even for guests.
- For a private match choose **Create table**. Share the seven-character table code with your friends. Each linked friend opens the same game, enters that code and chooses **Join**. Keep individual player login codes private. Up to four people can play. The host can fill empty seats with house players or start with two or more people.
- In **Seals**, play one or two cards face down. You always claim the round symbol. Prisms are wild. Challenge the previous player if you think either card is false. If they have no cards left, call or concede.
- In **Echo**, bid on the number of dice showing a given face across all hands. Ones match any face. Increase the number or keep the number and raise the face. A challenge exposes all dice.
- Win a key by catching a bluff, surviving a challenge or having your final claim accepted. First to three keys wins. The host can start a rematch.
- The server keeps live tables in memory. On a 45-second timeout the house makes a move. After 20 seconds of disconnection the house can cover turns. Return to the game within 90 seconds to reclaim the seat. Leaving via Plaza hands the seat to the house. A server restart ends open tables. Local practice ends on refresh.

Run `node velvet-smoke.mjs` with a disposable loopback REDIS_TEST_URL after building to check two independent clients using simulated logins, the real plaza handler and secret hand filtering.

## Camera and performance

Under Settings → Graphics, change Field of view and Chase distance. The default camera starts 12 metres back with a 69° vertical field of view. Ultimate FPS disables shadows and frame limiting, keeps motion enabled and scales the world resolution under load. UI and map details stay sharp. Unlimited draws once per animation frame offered by the browser. Display refresh, Discord, power settings and GPU load can limit the visible rate. Turn on the FPS counter for render size, average frame time and FPS. Adjust Look speed up to 150% for faster turns.

## Play inside Discord

1. In the [Discord Developer Portal](https://discord.com/developers/applications), select the Glitch application. Enable Activities and set the root URL mapping prefix / to glitch.merodev1310.workers.dev. Follow [Discord’s Activity setup guide](https://docs.discord.com/developers/activities/building-an-activity) for testing access.
2. Use Launch in a voice channel or click Play on a channel invitation. If Discord rejects the launch, Glitch offers the player a private browser link. If asked to link a player, run `/land link:True` in the server chat and paste the private code into Players. It works once, for two minutes. Only enter it inside Glitch Land. Anyone with the code can use your player and spend points on its wardrobe. Play solo skips linking.
3. For automatic Activity sign-in, configure DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET privately on the backend. Never put the secret in the frontend or Git. To force the browser fallback set DISCORD_ACTIVITY_ENABLED=false.
4. The existing backend serves one configured DISCORD_GUILD_ID per deployment. Use a single server process with Redis. Live positions reset on process restart. Races and pool racks run on the player’s device. Cosmetics and balances persist in Redis. The web login and Activity both use the same member ID.

## Capacity

Up to 300 seats, with 32 nearby avatars visible at once (12 on low resolution). The limit is tested with simulated joins, not a live hosting benchmark. Land tokens last an hour, inactive seats expire after two minutes. The website reconnects through your saved login. In the Activity you may need another private code. Server traffic grows with player count. Check hosting usage before opening to a large audience.

Run npm run build and npm test. Redis integration tests require REDIS_TEST_URL pointing to disposable loopback Redis. Never use production data for tests. After building, run `node land-smoke.mjs` with Chrome installed to check mouse look, map shortcuts, touch controls, connection recovery and a simulated Discord frame. Run `node arena-smoke.mjs` to drive all four circuits, test the pool controls and verify purchases across all three shops.
