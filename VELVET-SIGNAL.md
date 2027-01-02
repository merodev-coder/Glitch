# Velvet Signal

Use `/velvet` in Glitch HQ and click **Play** on the invitation, or [open Velvet Signal](https://glitch.merodev1310.workers.dev/?velvet) directly. If Discord asks which activity to open, choose Velvet Signal. To link a player inside Discord, use `/velvet link:True` and enter your private code within two minutes. Use the arrows to choose a mask. Each seat has its own mask. If your choice is taken the club assigns a free one.

- Pick **Seals** or **Echo**. **Play against the house** starts a local practice game with three opponents, even for guests.
- For a private match choose **Create table**. Share the seven-character table code with your friends. Each linked friend opens the same game, enters that code and chooses **Join**. Keep individual player login codes private. Up to four people can play. The host can fill empty seats with house players or start with two or more people.
- In **Seals**, play one or two cards face down. You always claim the round symbol. Prisms are wild. Challenge the previous player if you think either card is false. If they have no cards left, call or concede.
- In **Echo**, bid on the number of dice showing a given face across all hands. Ones match any face. Increase the number or keep the number and raise the face. A challenge exposes all dice.
- Win a key by catching a bluff, surviving a challenge or having your final claim accepted. First to three keys wins. The host can start a rematch.
- The server keeps live tables in memory. On a 45-second timeout the house makes a move. After 20 seconds of disconnection the house can cover turns. Return to the game within 90 seconds to reclaim the seat. Choosing **Leave** hands the seat to the house. A server restart ends open tables. Local practice ends on refresh.

Run `node velvet-smoke.mjs` with a disposable loopback REDIS_TEST_URL after building to check two independent clients using simulated logins, the Velvet game server and secret hand filtering.
