// Runs the packaged app with no screen, and reads its page through Chromium's own debugging port.
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const app = join(import.meta.dirname, "../dist/Roam-linux-x64/roam");

export const nap = (ms) => new Promise((done) => setTimeout(done, ms));

/** Waits until `check` gives something true, and answers it. */
export async function until(check, what, seconds = 15) {
	const end = Date.now() + seconds * 1000;
	for (;;) {
		const got = await Promise.resolve().then(check).catch(() => false);
		if (got) return got;
		if (Date.now() > end) throw new Error(`never: ${what}`);
		await nap(100);
	}
}

/** Everything the app writes goes under `home`. Links it hands to the system's browser are written to a file. */
export function start(home, server, args = []) {
	const bin = join(home, "bin");
	const opened = join(home, "opened");
	mkdirSync(bin, { recursive: true });
	writeFileSync(join(bin, "xdg-open"), `#!/bin/sh\necho "$1" >> '${opened}'\n`);
	chmodSync(join(bin, "xdg-open"), 0o755);
	const portFile = join(home, "config/Roam/DevToolsActivePort");
	rmSync(portFile, { force: true });
	const child = spawn(app, ["--ozone-platform=headless", "--disable-gpu", "--remote-debugging-port=0", ...args], {
		env: {
			PATH: `${bin}:/usr/bin:/bin`,
			HOME: home,
			XDG_CONFIG_HOME: join(home, "config"),
			XDG_CACHE_HOME: join(home, "cache"),
			XDG_RUNTIME_DIR: home,
			DBUS_SESSION_BUS_ADDRESS: "disabled:",
			ROAM_URL: server,
		},
		stdio: "ignore",
	});
	const gone = new Promise((done) => child.once("exit", done));
	return {
		child,
		gone,
		opened: () => (existsSync(opened) ? readFileSync(opened, "utf8").trim().split("\n") : []),
		/** The window's page. */
		async page() {
			const port = await until(() => readFileSync(portFile, "utf8").split("\n")[0], "the debugging port");
			// Connected again on each try: a window that had no page yet when we connected is never listed later.
			return until(async () => {
				const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
				const page = browser.contexts().flatMap((context) => context.pages())[0];
				if (page === undefined) await browser.close();
				return page;
			}, "the window");
		},
		async stop() {
			child.kill("SIGTERM");
			await gone;
		},
	};
}
