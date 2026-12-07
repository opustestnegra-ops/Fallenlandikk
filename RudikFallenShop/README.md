# RudikFallenShop

Server-side DayZ mod package for the Fallenland website bridge. The PBO includes the current delivery logic for WoodAxe test rewards, vehicle spawn requests, and the 30-day Rudik Set respawn loadout.

## Build

Run `python build_pbo.py`. It creates `dist/@RudikFallenShop/addons/RudikFallenShop.pbo` and checks that every packed file matches the source. This is a script-only PBO; DayZ compiles its Enforce Script module when the server starts. DayZ Tools is not installed on this computer, so this build uses the PBO script-only packing format instead of Addon Builder.

## Install on a DayZ server

1. Copy the `dist/@RudikFallenShop` folder to the DayZ server root.
2. Add `-serverMod=@RudikFallenShop` to the server launch command. If the command already has `-serverMod`, append this mod with a semicolon.
3. Use a clean mission `init.c` without the old Fallenland bridge classes. The current local test mission has the bridge embedded in `init.c`; loading both it and this mod would start duplicate handlers. The original mission backup is beside that file as `init.c.before-fallenland`.
4. Start the website service and the DayZ server on the same machine for the current local setup. The mod currently calls `http://127.0.0.1:3001/`, and the game endpoints are restricted to local requests.

The website's demo balance and checkout are still not real payments. A public deployment needs a public API endpoint plus server authentication and a real payment provider before this local bridge can be used across separate hosts.
