// One window on a Pi Roam server. It holds the server's address and the sign-in, and has no UI of its own but the page
// it shows while the server cannot be reached.
const { app, BrowserWindow, Menu, net, session, shell } = require("electron");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { offlinePage } = require("./offline.js");

const RETRY_MS = 3000;
/** A proxy answers with one of these while the server behind it is away. */
const AWAY = new Set([502, 503, 504]);
/** What Roam's page asks for: its copy buttons and its terminals' paste. Everything else is refused. */
const ALLOWED = new Set(["clipboard-read", "clipboard-sanitized-write"]);

const home = serverAddress(process.env.ROAM_URL || "https://roam.monk3y.xyz");
const inRoam = (url) => URL.canParse(url) && new URL(url).origin === home.origin;

/** The file that holds the last page shown, so the app opens where it was closed. */
const lastFile = join(app.getPath("userData"), "last-page");

let win;
/** Where the window goes once the server answers. */
let target = home.href;
let retry;

/** The one setting. Plain http is only for a server on this machine, since a sign-in crosses this line. */
function serverAddress(text) {
	const url = URL.canParse(text) ? new URL(text) : undefined;
	const local = url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
	if (url?.protocol === "https:" || (url?.protocol === "http:" && local)) return new URL("/", url);
	console.error("ROAM_URL must be an https address, or http on this machine");
	process.exit(2);
}

/**
 * The page a one-time sign-in link opens, on our server whatever host the link names: pi-roam prints the address it has
 * on its own machine. Undefined when the arguments hold no link.
 */
function signInPage(args) {
	const link = args.find((arg) => /^https?:\/\//.test(arg) && URL.canParse(arg));
	if (link === undefined) return undefined;
	const { pathname, search, hash } = new URL(link);
	return home.origin + pathname + search + hash;
}

/** Roam's own routes start with an underscore, one-time sign-in links among them. They are never kept. */
const keepable = (url) => inRoam(url) && !new URL(url).pathname.startsWith("/_");

/** The page the window goes back to: after the server was away, and at the next start. */
function keep(url) {
	target = keepable(url) ? url.split("#")[0] : home.href; // a sign-in link's secret is after the #
	try {
		writeFileSync(lastFile, target, { mode: 0o600 });
	} catch (error) {
		console.error(`the last page is not kept: ${error.message}`);
	}
}

/** The page kept by the last run, or the front page when there is none or it is on another server. */
function lastPage() {
	try {
		const url = readFileSync(lastFile, "utf8");
		return keepable(url) ? url : home.href;
	} catch {
		return home.href;
	}
}

/** A web link goes to the system's browser. Any other scheme (file:, a mail or app link) is dropped. */
function openOutside(url) {
	if (URL.canParse(url) && /^https?:$/.test(new URL(url).protocol)) shell.openExternal(url);
}

/** Why the server cannot be used now, or undefined when it answers. */
async function trouble() {
	try {
		const { status } = await net.fetch(home.href, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(5000) });
		return AWAY.has(status) ? `the proxy answers ${status}` : undefined;
	} catch (error) {
		return error.name === "TimeoutError" ? "no answer in 5 seconds" : error.message;
	}
}

/**
 * Opens `url`, or the offline page until the server answers. The server is asked first, because a load does not fail
 * while it is away: Roam's service worker gives its kept page, which stays blank with no server.
 */
async function go(url) {
	clearTimeout(retry);
	target = url;
	const reason = await trouble();
	if (win === undefined || target !== url) return;
	if (reason !== undefined) return showOffline(reason);
	// A failure is told by did-fail-load, below.
	win.loadURL(url).catch(() => {});
}

function showOffline(reason) {
	clearTimeout(retry);
	win.loadURL(offlinePage(home.host, reason)).catch(() => {});
	const again = async () => {
		const still = await trouble();
		if (win === undefined) return;
		if (still === undefined) win.loadURL(target).catch(() => {});
		else retry = setTimeout(again, RETRY_MS);
	};
	retry = setTimeout(again, RETRY_MS);
}

function openWindow() {
	const roam = session.fromPartition("persist:roam");
	roam.setPermissionRequestHandler((_contents, permission, answer, details) =>
		answer(ALLOWED.has(permission) && details.isMainFrame && inRoam(details.requestingUrl)));
	roam.setPermissionCheckHandler((_contents, permission, origin, details) =>
		ALLOWED.has(permission) && details.isMainFrame && inRoam(origin));

	win = new BrowserWindow({
		width: 1280,
		height: 860,
		title: "Roam",
		backgroundColor: "#1b1b1b",
		webPreferences: { session: roam, contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false },
	});
	win.on("closed", () => {
		clearTimeout(retry);
		win = undefined;
	});

	const page = win.webContents;
	page.setWindowOpenHandler(({ url }) => {
		if (inRoam(url)) go(url);
		else openOutside(url);
		return { action: "deny" };
	});
	page.on("will-navigate", (event) => {
		if (inRoam(event.url)) return;
		event.preventDefault();
		openOutside(event.url);
	});
	page.on("will-redirect", (event) => {
		if (event.isMainFrame && !inRoam(event.url)) event.preventDefault();
	});
	page.on("did-fail-load", (_event, code, reason, _url, isMainFrame) => {
		const aborted = code === -3; // a newer load took its place
		if (isMainFrame && !aborted) showOffline(reason);
	});
	page.on("did-navigate", (_event, url, status) => {
		if (!inRoam(url)) return;
		if (AWAY.has(status)) showOffline(`the proxy answers ${status}`);
		else keep(url); // not a sign-in link: it works once, so it is never opened again
	});
	// Roam changes its address with no load as the operator moves in it
	page.on("did-navigate-in-page", (_event, url, isMainFrame) => {
		if (isMainFrame && inRoam(url)) keep(url);
	});
	// not the last page: it can be what ended the process
	page.on("render-process-gone", () => win && go(home.href));
}

if (app.requestSingleInstanceLock()) {
	app.on("second-instance", (_event, args) => {
		if (win === undefined) return;
		const page = signInPage(args.slice(1));
		if (page) go(page);
		if (win.isMinimized()) win.restore();
		win.focus();
	});
	app.on("window-all-closed", () => app.quit());
	app.whenReady().then(() => {
		// No menu: its keys (Ctrl+R, Ctrl+W, Ctrl+M) would never reach Roam and its terminals.
		Menu.setApplicationMenu(null);
		openWindow();
		go(signInPage(process.argv.slice(1)) ?? lastPage());
	});
} else {
	app.quit();
}
