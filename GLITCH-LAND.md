# Glitch Land

Open [the island](https://glitch.merodev1310.workers.dev/?land) or run `/land`. Guests get a solo preview and 150 local points. To join other members, click the player count and sign in through Discord. Join the same Discord voice channel to talk. The web page does not capture microphones.

## Explore

- Walk with WASD or arrows. Hold Shift to sprint, Space to jump. Move the mouse to look, scroll to zoom, click once to capture the mouse, and use Escape to release it. V toggles first and third person. N mutes sound by default.
- Press M or tap the minimap. Select a pin or a destination to travel. Press M again to close the map. Press E on a colored plaza to play. Games also opens them directly.
- Chess and XO have one shared table each. The first two arrivals play, others spectate. Leaving the table ends that match. Local pass and play uses one device. Chess promotes pawns to queens automatically.
- Circuit, Targets and Pool are solo challenges. Pool is a simplified clear-the-table challenge. Leave the black ball for last.
- Use the shirt icon to preview and equip items. Earn points with /daily, /work or Discord leveling. Anyone can use `/give points user:@member amount:100` including on themselves. Demo grants are capped at 10,000 a time and 100,000 held. They cannot be transferred or used for dashboard themes. The wardrobe spends demo points first. Reopen to refresh.
- The standard layout groups /more1 pug, /more1 space and /more1 dadjoke under one command. Server workflows can change grouping. Dashboard labels reflect the registered paths.

## Camera and performance

Under Settings → Graphics, change Field of view and Chase distance. The default camera starts 12 metres back with a 69° vertical field of view. Ultimate FPS disables shadows and frame limiting, keeps motion enabled and scales the world resolution under load. UI and map details stay sharp. Unlimited draws once per animation frame offered by the browser. Display refresh, Discord, power settings and GPU load can limit the visible rate. Turn on the FPS counter for render size, average frame time and FPS. Adjust Look speed up to 150% for faster turns.

## Play inside Discord

1. In the [Discord Developer Portal](https://discord.com/developers/applications), select the Glitch application. Enable Activities and set the root URL mapping prefix / to glitch.merodev1310.workers.dev. Follow [Discord’s Activity setup guide](https://docs.discord.com/developers/activities/building-an-activity) for testing access.
2. In a voice channel use Launch or `/land`. If asked to link a player, run `/land link:True` in the server chat and paste the private code into Players. It works once, for two minutes. Only enter it inside Glitch Land. Anyone with the code can use your player and spend points on its wardrobe. Play solo skips linking.
3. For automatic Activity sign-in, configure DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET privately on the backend. Never put the secret in the frontend or Git. To force the browser fallback set DISCORD_ACTIVITY_ENABLED=false.
4. The existing backend serves one configured DISCORD_GUILD_ID per deployment. Use a single server process with Redis. Live positions and matches reset on process restart. Cosmetics and balances persist in Redis. The web login and Activity both use the same member ID.

## Capacity

Up to 300 seats, with 32 nearby avatars visible at once (12 on low resolution). The limit is tested with simulated joins, not a live hosting benchmark. Land tokens last an hour, inactive seats expire after two minutes, and inactive players leave matches after 15 seconds. The website reconnects through your saved login. In the Activity you may need another private code. Server traffic grows with player count. Check hosting usage before opening to a large audience.

Run npm run build and npm test. Redis integration tests require REDIS_TEST_URL pointing to disposable loopback Redis. Never use production data for tests. After building, run `node land-smoke.mjs` with Chrome installed to check mouse look, map shortcuts, touch controls, connection recovery and a simulated Discord frame.
