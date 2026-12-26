// The page shown while the server cannot be reached: no script, nothing loaded, nothing to press.

const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** The page, as an address: the server's host and why it could not be reached. */
exports.offlinePage = (host, reason) => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Roam is offline</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
:root{color-scheme:dark}
body{margin:0;min-height:100vh;display:grid;place-content:center;background:#1b1b1b;color:#eee;font:16px/1.5 system-ui,sans-serif;text-align:center}
h1{font-size:22px;font-weight:600;margin:0 0 6px}p{margin:0;color:#aaa}small{display:block;margin-top:18px;color:#888}
</style></head>
<body><main><h1>Can't reach ${escape(host)}</h1><p>Trying again every few seconds. Your agents keep running on the server.</p>
<small>${escape(reason)}</small></main></body></html>`)}`;
