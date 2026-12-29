# roam-desktop

A window on our Pi Roam server. The chats, the agents and their work are on the server; this holds only its address and the sign-in.

- `main.js`: the window, what may open in it, and coming back when the server was away. `offline.js`: the page it shows until then
- the one setting: `ROAM_URL`, the server's address (default `https://roam.monk3y.xyz`). Plain http is taken only for this machine
- sign in, once: `pi-roam` on the server prints a link that works one time. Start the app with it: `flatpak run io.github.matta_kelly.Roam "<link>"`. An open window takes it too
- run it from here: `npm ci && npm start`, or `npm start -- "<link>"`
- the check: `scripts/check.sh`, the packaged app with no screen, against a stand-in server
- a release: each change to the app that lands on main is `v1.<n>.0` on GitHub, with `roam.flatpak`
- the last page is kept, so the app opens where it was closed
- install: `flatpak remote-add --user --if-not-exists --no-gpg-verify roam https://matta-kelly.github.io/roam-desktop/repo`, then `flatpak install --user roam io.github.matta_kelly.Roam`
- updates: each release goes to that remote, and `flatpak update` takes it. Renovate proposes each new Electron as a pull request, which a person merges. Electron makes a new major about every 8 weeks and supports the last three
