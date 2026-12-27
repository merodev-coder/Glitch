# Glitch

Glitch is a visual Discord bot builder for one server. Pick a template, connect actions, and test the result locally. The same workflow engine runs the saved features when you connect the bot to Discord.

## Run locally

Install **Node.js 24 or newer** with npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). You can edit, test and save workflows without a Discord account or token. Keep the terminal open while using the app. Stop it with Ctrl+C.

`npm run dev` type-checks the project, builds the site and starts the server. Run it again after changing source files. Use `npm start` to serve an existing build.

## Try a suggestion box

1. Open **Dashboard** → **Command library** and choose **Use template** on **/suggest**. Select the trigger to inspect the required **suggestion** input.
2. Select **Send to a channel** and choose where ideas should go. The template posts the suggestion, adds two voting reactions, then privately confirms delivery.
3. Choose **Test** and enter an example suggestion. The preview uses sample data and sends nothing to Discord.
4. Switch the feature **Off** before saving if you want to keep it as a draft. Saving with **On** selected publishes it to the connected server. Features enabled offline sync when the bot connects.

Use **+** below a block to add an action or condition. Drag between connection points to change the path. Both condition branches need destinations. Workflows accept one trigger, up to 64 blocks and no loops. Every block must be reachable. There is no script or custom code step.

| Trigger | Available actions and inputs |
| --- | --- |
| Slash command | Accept up to ten optional or required text inputs. Use **Add input** for each extra field and insert its variable in the message. Send messages, reply privately or publicly, DM the caller and react to posts. |
| User or message menu | Run from Discord’s Apps menu. `{target}` represents the selected member or a link to the selected message. |
| Member joins, leaves or starts boosting | Post to a specific channel. Joining or boosting members can also receive a DM or an approved role. These events have no reply or current channel. |

Use **Condition** to compare a field with a value or check whether it is empty. Use **React** after **Send to a channel** to add an emoji to the last channel post on that path. Only one reply can run per path. A command without a reply gets a private completion notice.

## Discord sign-in and online storage

Use a dedicated Supabase project for this single Discord server. Keep Glitch on loopback. A local preview with no credentials allows anyone with access to that local instance to edit the workspace.

1. Run [schema.sql](supabase/schema.sql) in the Supabase SQL Editor. In Authentication → Providers → Discord, copy the provider callback URL, usually `https://<project-ref>.supabase.co/auth/v1/callback`.
2. In your existing [Discord application](https://discord.com/developers/applications), open OAuth2 and add the Supabase callback to Redirects. Save it. Enter the OAuth2 Client ID and Client Secret directly in the Supabase Discord provider and enable it. The bot token is a separate credential. [Discord provider instructions](https://supabase.com/docs/guides/auth/social-login/auth-discord).
3. Under Supabase Authentication → URL Configuration set Site URL to `http://127.0.0.1:4173` and allow `http://127.0.0.1:4173/auth/discord/callback`. Adjust both if changing PORT.
4. Copy [.env.example](.env.example) to .env only if it does not exist. Fill SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (sb_publishable_), SUPABASE_SECRET_KEY (sb_secret_), DISCORD_GUILD_ID and DISCORD_TOKEN. Glitch verifies your Discord identity and server membership. The server owner gets dashboard access by default. Set DISCORD_OWNER_ID to explicitly assign this to one Discord member. Keep secrets out of chat and Git.
5. Set REDIS_URL to a persistent Redis instance, e.g. redis://127.0.0.1:6379 locally or rediss:// for remote connections. Back it up. It stores XP, points, themes, settings and staff records. Optional email snapshots need RESEND_API_KEY and RESEND_FROM on a verified domain.
6. Run `npm run dev` and sign in with Discord. Only the owner can edit. Other signed-in accounts can use Rewards. Your Discord balance appears automatically after sign-in. Message XP uses guild message events without reading message content. The command library shows the available built-ins. When needed, Glitch groups eligible slash commands under /more1, /more2 and so on.

Before switching an existing installation, stop the server and back up data/. If the cloud row is missing, Glitch refuses to upload existing data automatically. To preserve it, insert a row in glitch_workspaces using the Supabase Table Editor with the matching guild_id and the contents of data/workspace.json as payload. Keep the generated etag and retain the matching local command registry. Review enabled workflows and rename any that conflict with built-ins before connecting Discord.

## Connect a Discord server

1. Create a dedicated application in the [Discord Developer Portal](https://discord.com/developers/applications). On the **Bot** page, enable **Server Members Intent** for join and leave events. This build requests that [Gateway intent](https://docs.discord.com/developers/events/gateway#privileged-intents) on every connection. Leave **Interactions Endpoint URL** empty so Discord [delivers commands through the Gateway](https://docs.discord.com/developers/interactions/receiving-and-responding).
2. Complete Discord sign-in setup above. Set `DISCORD_TOKEN` to your bot token and `DISCORD_GUILD_ID` to the numeric server ID. To copy the ID, enable Developer Mode in Discord and right-click your server. Keep the token private. Never include it in a workflow, screenshot or commit.
3. Restart the app, wait for the bot to sign in, then refresh the dashboard. In **Setup & docs**, use **Add to Discord** to authorize the bot for the configured server. The invite includes the `bot` and `applications.commands` scopes.
4. In the intended channels, check **View Channel**, **Send Messages**, **Read Message History** and **Add Reactions**. Check channel-specific overrides as well as the bot role. See [Discord permissions](https://docs.discord.com/developers/topics/permissions).
5. Test a simple enabled command such as **/rules** in a private test channel. Check **Activity** for the outcome. The Node process must remain running for Discord interactions and events to work.

## Welcome members and assign a role

Open the welcome template, select the channel post and use the **Then** connector to add **Give a role**. Only join and boost events can assign roles. The boost event watches an existing cached member change from a non-booster to a booster.

To opt in, add the IDs of ordinary community roles to `GLITCH_ROLE_IDS` in `.env`, separated by commas, and restart. Grant Glitch **Manage Roles** and place its highest role above those community roles. The default invite omits this permission. Check the channels each role unlocks. Glitch rejects managed roles, privileged permission flags and roles outside the allowlist.

Use **If it fails** to attach a fallback to a channel post, DM, reaction or role assignment. Select **Test** and choose which action should fail to inspect the resulting path. A fallback replaces the normal continuation for that step.

## Reuse a workflow

Select **Export feature** in the builder toolbar to download a valid workflow. From **New feature**, choose **Import** and select the Glitch JSON file. Imported features start switched off. Check the command name, messages, variables and channel destinations before enabling them. Exports contain the content you put into the editor, including channel IDs.

## Message visibility

- **Check every destination before enabling a template.** For example, `/report` sends the submitted details to `mod-reports`. Create a staff-only channel, verify who can read it and set its channel ID in the workflow. A private reply protects only that reply. Separate channel posts remain visible to everyone with access.
- Use a channel ID for sensitive destinations. Names must match exactly one sendable channel in the configured server. `current` selects the channel where the command was invoked.
- Inputs such as `{option.suggestion}` are inserted as user-provided text. Glitch disables mention notifications, but messages can still contain links and Discord formatting. Restrict access to commands that forward user submissions. The builder does not moderate content.
- Tests simulate the workflow. Real delivery can fail if a channel is missing, a permission is denied or a member blocks DMs. An unhandled failure stops subsequent steps. Earlier posts and reactions remain in Discord.

## Local storage and recovery

The dashboard binds to `127.0.0.1` and requires the Discord server owner or configured override for bot administration. Offline preview mode trusts local users. Keep it off public networks and away from tunnels or public reverse proxies.

| Setting | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4173` | Local HTTP port |
| `GLITCH_DATA` | `data` | Writable workspace folder. Use a separate private directory outside the repository if overriding this value. |

Run one instance per workspace and bot. Back up the entire data folder with the process stopped. Supabase (or `workspace.json` in offline mode) holds workflow definitions and up to 5,000 run records with feature ID, timestamp and success status. The registry file records [Discord command](https://docs.discord.com/developers/interactions/application-commands) IDs separately for each bot and server. Preserve the registry when switching storage modes.

Local changes persist before Discord sync. If sync fails, check the bot connection, channel access and data folder, then choose **Setup & docs** → **Retry sync**. Glitch refuses to overwrite a same-name command it cannot identify as its own. Rename the command on the trigger or restore the matching registry from backup and restart. If another tab saved first, reload before editing again.

## Landing page

The twelve-column site loads its Three.js scene separately. Use Pause motion in the footer to stop movement, or enable reduced motion on the device. The two articulated hands, extruded hood and light sources are built in src/hands.ts and src/exhibit.ts. A static image is used only if WebGL fails.

## Development checks

```sh
npm test
npm run build
```

The tests cover graph validation, workflow execution, command ownership, mocked Discord delivery and an isolated local API. They require no live bot credentials. The build runs TypeScript checks and bundles the frontend in `dist/`.

After building, run `node smoke.mjs` with Chrome installed for the desktop and mobile browser checks. These use an isolated workspace on port 43819 and write screenshots to `.test-artifacts/`.

## Keeping Glitch on free plans

Run one backend with a persistent private data folder. Keep the local HTTP server off the public internet. Before deploying a public frontend, configure HTTPS, trusted origins, secure session cookies and edge rate limits. Never expose the service key, Discord token or Redis URL to browser code.

The daily counters in data/usage.json survive restarts when Supabase or Redis is configured. Preserve that file across deploys. Only one process may use it. A missing file starts a new budget. A broken file blocks startup and write errors block new reservations. Short burst limits reset on restart.

| Activity | Daily maximum across one installation |
| --- | ---: |
| XP candidates (one per member per minute) | 2,200 |
| Discord commands (8 per user per minute, 80 per hour) | 800 |
| Member workflow executions | 250 |
| Rewards API requests (60 per account per hour) | 400 |
| Progress email attempts | 40 |
| Workspace requests | 300 |
| Sign-in starts | 120 |
| Activity batch saves | 96 |
| Cloud startup attempts | 30 |

Daily limits reset at midnight UTC. Limits can stop legitimate traffic if exhausted. API requests can return HTTP 429. Excess XP candidates and member workflows are skipped. Dashboard edits save immediately, with a 1 MiB limit for combined workflow definitions. History appears immediately but saves in batches every 15 minutes when active. A crash or restart can lose pending history. Check usage.ts for defaults.

These limits count application actions. One action may make multiple provider requests. Other apps, direct requests to public APIs, reconnections and provider billing rules are outside this ledger. Keep each account on Free, leave paid overages off and check the provider dashboards. Adding a payment method to Upstash moves free resources to paid plans. Avoid uptime pings and restart loops. Use the existing Supabase RLS schema, review public table grants and restrict unused Auth providers in the hosted project before launch.

### Supabase connection check

With a cloud workspace, the running Node server sends one read-only HEAD request every 140 seconds (about 617 per day). It targets only this guild's workspace version, returns no row contents and does not contact Redis or an Edge Function. Failures wait for the next interval. No check runs in offline mode or while the computer or process is stopped. Set SUPABASE_HEARTBEAT=false and restart to disable it. This consumes API requests and cannot guarantee uptime or extend Edge Function lifetime.

## Hosting Glitch with Cloudflare Pages and Render

1. Use Node 24 or newer and the repository root on both services. Build Pages with `npm run build` and publish `dist`. Deploy through Pages Git integration so the root `functions/` directory handles API and Discord login requests. Set `BACKEND_URL=https://glitch-co2x.onrender.com`. If moving the backend, also change the allowlist in pages-proxy.js.
2. Use a Render Web Service with `npm ci --include=dev && npm run build`, start command `npm start` and health path `/healthz`. Leave PORT to Render. Set `PUBLIC_ORIGIN` to the exact HTTPS Pages address visitors use, without a path. Keep the Supabase, Discord, Redis and Resend credentials on Render only. Hosted mode disables local owner access.
3. Enable Discord in Supabase and allow the Pages address followed by `/auth/discord/callback` in Authentication → URL Configuration. Use the Supabase provider callback in Discord. Confirm the guild workspace exists in Supabase before starting the bot.
4. Stop any local bot using the same token. Set Render's `REDIS_URL` to the private Upstash rediss URL. For an existing installation, copy the entire JSON array from `data/commands-<application>-<guild>.json` into `GLITCH_COMMAND_IDS` on Render before syncing. Use only IDs from that bot and guild. Redis takes precedence once initialized. Keep a private backup. Unrecognized commands remain protected.
5. Check `/healthz` on Render for HTTP availability, then verify Discord login and bot status through Pages. A sleeping web service cannot process Discord events or send heartbeats. Local usage counters can reset when Render replaces the filesystem, so they cannot guarantee a spending cap.

## Production Worker

Build from the repository root with `npm run build` and deploy with `npx wrangler deploy`. The Worker routes /api and /auth requests before the static site fallback. Only glitch-co2x.onrender.com defaults to https://glitch.merodev1310.workers.dev as its frontend. An explicit PUBLIC_ORIGIN on Render takes priority. Allow https://glitch.merodev1310.workers.dev/auth/discord/callback in Supabase Auth redirect URLs. Keep the Supabase callback in the Discord Developer Portal.
