# Fallenland DayZ Store

## Run locally

Install Node.js 18 or newer, then run `npm start` from this folder and open `http://localhost:3001`.

Steam sign-in creates a Fallenland account on the first successful login and signs returning players into the same account. The site's server verifies Steam's OpenID response and stores the SteamID and optional DayZ nickname in `data/accounts.json`. The website never asks for or stores a Steam password.

## Hosting

Set `NODE_ENV=production`, set `BASE_URL` to the site's public HTTPS origin, and set `SESSION_SECRET` to a private random value of at least 32 characters. Keep `.env` and the `data` folder private, and back up `data/accounts.json`. Steam's browser sign-in uses OpenID and does not require a Steam Web API key.

The current balance and checkout remain a local demonstration. Steam account identity and the saved DayZ nickname are stored by the server; payments, wallet balances, and order fulfillment still need their own server-side implementation before accepting purchases.

## Local game delivery test

The Chernarus mission `init.c` has a local bridge installed. Its original copy is saved beside it as `init.c.before-fallenland`. Rudik Set stays active for 30 days from purchase and replaces the new character's vanilla spawn loadout whenever that player respawns during the active period. A set purchased again extends the existing expiry by another 30 days. Purchased vehicles wait in the account menu until the player clicks **Заспавнити**; then the server creates the vehicle near that player.

1. Run `npm start` in `C:\Fallenland`; open `http://localhost:3001`.
2. Sign in through Steam on the site.
3. Use the demo top-up to add enough test balance, then purchase Rudik Set or one of the supported vehicles.
4. For a vehicle, open the account menu and click **Заспавнити**. Rudik Set is shown in the account menu with its remaining active days and is applied at each new spawn.
5. Start the DayZ server with `C:\Program Files (x86)\Steam\steamapps\common\DayZServer\start.bat` and join it with the same Steam account. The server checks its local delivery queue every five seconds.
6. To test WoodAxe separately, use **Тестово видати WoodAxe** in the account menu.

Purchases and balance are still demonstrations; no real money is charged. The quad is listed but cannot be purchased until its mod classname is known. The test endpoints accept requests from the local computer only. To restore the original mission, stop the DayZ server and copy `init.c.before-fallenland` over `init.c` in `mpmissions\dayzOffline.chernarusplus`.
