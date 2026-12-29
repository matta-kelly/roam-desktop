// The packaged app against a small stand-in for Roam: `npm run package` first.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { nap, start, until } from "./window.mjs";

let home, server, port, window, page;
let status = 200;
const seen = [];
// As Roam's own: with no server, the page it kept.
const worker = `addEventListener("fetch", (e) => e.respondWith(fetch(e.request).catch(() => new Response("kept page", { headers: { "content-type": "text/html" } }))));`;

const listen = (at) =>
	new Promise((done) => {
		server = createServer((request, response) => {
			seen.push(`${request.method} ${request.url}`);
			if (request.url === "/sw.js") return response.writeHead(200, { "content-type": "text/javascript" }).end(worker);
			const headers = { "content-type": "text/html" };
			if (request.url.startsWith("/_pi-roam/sign-in/")) headers["set-cookie"] = "who=me; Path=/; Max-Age=9999; HttpOnly; SameSite=Lax";
			if (request.url === "/leave") return response.writeHead(302, { location: "http://127.0.0.1:9/away" }).end();
			const who = /who=me/.test(request.headers.cookie ?? "") ? "signed in" : "signed out";
			response.writeHead(status, headers).end(`<body>${who}</body>`);
		}).listen(at, "127.0.0.1", () => done(server.address().port));
	});
const close = () => new Promise((done) => (server.close(done), server.closeAllConnections()));
const shows = (text) => until(async () => (await page.innerText("body")).includes(text), `the page shows ${text}`);

before(async () => {
	home = mkdtempSync(join(tmpdir(), "roam-desktop-"));
	port = await listen(0);
});
after(async () => {
	await window?.stop();
	await close().catch(() => {});
	rmSync(home, { recursive: true, force: true });
});

test("a sign-in link opens on our server, whatever host it names", async () => {
	window = start(home, `http://127.0.0.1:${port}`, ["http://some-other-host:8799/_pi-roam/sign-in/once?a=1"]);
	page = await window.page();
	await until(() => seen.includes("GET /_pi-roam/sign-in/once?a=1"), "the link's page");
	assert.equal(new URL(page.url()).host, `127.0.0.1:${port}`);
});

test("the page has no way into the machine", async () => {
	assert.deepEqual(await page.evaluate(() => [typeof process, typeof require, window.opener]), ["undefined", "undefined", null]);
	const asked = await page.evaluate(() => Notification.requestPermission());
	assert.equal(asked, "denied");
	assert.match(await page.evaluate(() => navigator.mediaDevices.getUserMedia({ audio: true }).then(() => "given", (e) => e.name)), /NotAllowed|NotFound/);
});

test("a page elsewhere never opens in the window", async () => {
	const here = page.url();
	await page.evaluate(() => { location.href = "https://example.com/nav"; });
	await page.evaluate(() => { window.open("https://example.com/new"); });
	await page.evaluate(() => { window.open("file:///etc/passwd"); });
	await page.evaluate(() => { location.href = "/leave"; });
	await until(() => window.opened().length === 2, "two links in the browser");
	await nap(500);
	assert.deepEqual(window.opened().sort(), ["https://example.com/nav", "https://example.com/new"]);
	assert.equal(page.url(), here);
});

test("still signed in after the app was closed", async () => {
	await window.stop();
	window = start(home, `http://127.0.0.1:${port}`);
	page = await window.page();
	await shows("signed in");
	assert.equal(new URL(page.url()).pathname, "/");
});

test("it opens where it was closed, but never on a sign-in link", async () => {
	await page.evaluate(() => { history.pushState({}, "", "/w/one?app=chat"); });
	await nap(300);
	await window.stop();
	window = start(home, `http://127.0.0.1:${port}`);
	page = await window.page();
	await shows("signed in");
	assert.equal(page.url(), `http://127.0.0.1:${port}/w/one?app=chat`);
	await page.evaluate(() => { location.href = "/_pi-roam/sign-in/link/once"; });
	await until(() => seen.includes("GET /_pi-roam/sign-in/link/once"), "the sign-in page");
	await nap(300);
	await window.stop();
	window = start(home, `http://127.0.0.1:${port}`);
	page = await window.page();
	await shows("signed in");
	assert.equal(new URL(page.url()).pathname, "/");
});

test("a second start hands its link to the open window and ends", async () => {
	const second = start(home, `http://127.0.0.1:${port}`, ["http://127.0.0.1:1/_pi-roam/sign-in/second"]);
	await second.gone;
	await until(() => seen.includes("GET /_pi-roam/sign-in/second"), "the second link's page");
	assert.equal(window.child.exitCode, null);
});

test("a proxy with no server behind it is offline, and the window comes back by itself", async () => {
	status = 502;
	await page.evaluate(() => { location.href = "/chat"; });
	await shows("Can't reach");
	status = 200;
	await shows("signed in");
});

test("started with the server away, it waits and then opens it", async () => {
	await page.evaluate(() => navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).then(() => {}));
	await window.stop();
	await close();
	window = start(home, `http://127.0.0.1:${port}`);
	page = await window.page();
	await shows("Can't reach");
	await listen(port);
	await shows("signed in");
});

test("a plain http address elsewhere is refused", async () => {
	const other = join(home, "other");
	const refused = start(other, "http://example.com");
	assert.equal(await refused.gone, 2);
});
