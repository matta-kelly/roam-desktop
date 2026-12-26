# roam-desktop

A window on our Pi Roam server. The chats, the agents and their work are on the server; this holds only its address and the sign-in.

- `main.js`: the window, what may open in it, and coming back when the server was away. `offline.js`: the page it shows until then
- the one setting: `ROAM_URL`, the server's address (default `https://roam.monk3y.xyz`). Plain http is taken only for this machine
- sign in, once: `pi-roam` on the server prints a link that works one time. Start the app with it: `flatpak run io.github.matta_kelly.Roam "<link>"`. An open window takes it too
- run it from here: `npm ci && npm start`, or `npm start -- "<link>"`
- the check: `scripts/check.sh`, the packaged app with no screen, against a stand-in server
- a release: each change to the app that lands on main is `v1.<n>.0` on GitHub, with `roam.flatpak`
- updates: Renovate proposes each new Electron. A new major is held for a person, and Electron makes one about every 8 weeks and supports the last three
