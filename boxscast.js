/*!
MIT License

Copyright (c) 2026 mrboxs

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

MIT License

Copyright (c) 2026-present, Cloudflare, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
(function() {
	// package.json
	var version = "1.0.0";
	// node_modules/void/dist/route-segment-bb85638a.mjs
	/** Fixed text, one `[name]`, fixed text. The name is checked separately. */
	const MIXED_SEGMENT = /^([^[\]/]*)\[([^[\]/]*)\]([^[\]/]*)$/;
	/**
	* Classify one segment of a route pattern. Patterns from route files keep whole-segment
	* parameters in Hono's `:name` syntax and write a parameter next to fixed text in
	* brackets, since Hono only reads `:` at the start of a segment.
	*/
	function parseRouteSegment(segment) {
		if (segment === "*") return {
			kind: "rest",
			name: void 0
		};
		if (segment.length >= 2 && segment[0] === ":") {
			const restName = segment.endsWith("{.+}") ? segment.slice(1, -4) : "";
			if (restName && !restName.includes("{") && !restName.includes("}")) return {
				kind: "rest",
				name: restName
			};
			const brace = segment.indexOf("{");
			return {
				kind: "param",
				name: segment.slice(1, brace === -1 ? void 0 : brace)
			};
		}
		const mixed = MIXED_SEGMENT.exec(segment);
		if (!mixed) return { kind: "static" };
		const [, prefix, name, suffix] = mixed;
		if (name.startsWith("...")) return prefix || suffix ? { kind: "static" } : {
			kind: "rest",
			name: name.slice(3) || void 0
		};
		if (!name) return { kind: "static" };
		return prefix || suffix ? {
			kind: "mixed",
			prefix,
			name,
			suffix
		} : {
			kind: "param",
			name
		};
	}
	// node_modules/void/dist/route-url-270e9744.mjs
	/**
	* Encode one path segment of a route param. `encodeURIComponent` keeps dots, and
	* URL parsing resolves `.`/`..` (even as `%2e`), so such a segment would move the
	* request to another path instead of reaching this route.
	*/
	function encodeSegment(name, segment, prefix = "", suffix = "") {
		const encoded = prefix + encodeURIComponent(segment) + suffix;
		if (encoded === "." || encoded === "..") throw new TypeError(`Route param "${name}" cannot be "${segment}"; it would change the request path.`);
		return encoded;
	}
	/** Expand route param segments without changing query strings or fragments. */
	function interpolateRouteParams(path, params, requireParams = false) {
		if (!params && !requireParams) return path;
		const suffixIndex = path.search(/[?#]/);
		const pathname = suffixIndex === -1 ? path : path.slice(0, suffixIndex);
		const suffix = suffixIndex === -1 ? "" : path.slice(suffixIndex);
		const segments = pathname.split("/");
		const leadingIndex = segments[0] === "" ? 1 : 0;
		let leadingName;
		const replaced = [];
		for (const [index, segment] of segments.entries()) {
			const parsed = parseRouteSegment(segment);
			if (parsed.kind === "static" || parsed.kind === "param" && segment.includes("{")) {
				replaced.push(segment);
				continue;
			}
			const anonymous = parsed.name === void 0;
			const name = parsed.name ?? "*";
			if (!params || !Object.hasOwn(params, name)) {
				if (requireParams) throw new TypeError(`Missing route param "${name}".`);
				replaced.push(segment);
				continue;
			}
			if (index === leadingIndex) leadingName = name;
			const value = params[name];
			if (anonymous && value === "" && index === segments.length - 2 && segments.at(-1) === "") continue;
			if (requireParams && !anonymous && value === "") throw new TypeError(`Route param "${name}" must not be empty.`);
			replaced.push(parsed.kind === "rest" ? value.split("/").map((part) => encodeSegment(name, part)).join("/") : parsed.kind === "mixed" ? encodeSegment(name, value, parsed.prefix, parsed.suffix) : encodeSegment(name, value));
		}
		const result = replaced.join("/");
		if (result.startsWith("//") && !pathname.startsWith("//")) throw new TypeError(`Route param "${leadingName ?? ""}" would make the request path start with "//", which changes the request host.`);
		return result + suffix;
	}
	// node_modules/void/dist/runtime/ws/index.mjs
	var VoidSocket = class {
		url;
		options;
		socket = null;
		listeners = {
			message: /* @__PURE__ */ new Set(),
			open: /* @__PURE__ */ new Set(),
			close: /* @__PURE__ */ new Set(),
			error: /* @__PURE__ */ new Set()
		};
		buffer = [];
		reconnectAttempts = 0;
		closedByUser = false;
		reconnectTimer;
		constructor(url, options) {
			this.url = url;
			this.options = options;
			this.connect();
		}
		emit(type, value) {
			for (const listener of this.listeners[type]) listener(value);
		}
		createSocket() {
			const { createWebSocket, protocols } = this.options;
			if (createWebSocket) return createWebSocket(this.url, protocols);
			const WebSocketCtor = globalThis.WebSocket;
			if (!WebSocketCtor) throw new Error("ws: WebSocket is not available in this runtime.");
			return new WebSocketCtor(this.url, protocols);
		}
		connect() {
			try {
				this.socket = this.createSocket();
			} catch (error) {
				if (this.reconnectAttempts === 0) throw error;
				this.emit("error", error);
				this.scheduleReconnect();
				return;
			}
			this.socket.addEventListener("open", () => {
				this.reconnectAttempts = 0;
				const queued = this.buffer.splice(0);
				for (const item of queued) this.socket?.send(JSON.stringify(item));
				this.emit("open", void 0);
			});
			this.socket.addEventListener("message", (event) => {
				try {
					this.emit("message", JSON.parse(event.data));
				} catch (error) {
					this.emit("error", error);
				}
			});
			this.socket.addEventListener("error", (error) => {
				this.emit("error", error);
			});
			this.socket.addEventListener("close", (event) => {
				this.emit("close", {
					code: event.code,
					reason: event.reason,
					wasClean: event.wasClean
				});
				this.scheduleReconnect();
			});
		}
		scheduleReconnect() {
			const { reconnect, maxReconnectAttempts, reconnectDelayMs } = this.options;
			if (this.closedByUser || reconnect === false || this.reconnectAttempts >= (maxReconnectAttempts ?? 1e400)) return;
			this.reconnectAttempts += 1;
			this.reconnectTimer = setTimeout(() => this.connect(), reconnectDelayMs ?? 1e3);
		}
		send(event) {
			if (this.socket?.readyState === 1) {
				this.socket.send(JSON.stringify(event));
				return;
			}
			this.buffer.push(event);
		}
		close(code, reason) {
			this.closedByUser = true;
			clearTimeout(this.reconnectTimer);
			this.socket?.close(code, reason);
		}
		on(type, handler) {
			this.listeners[type].add(handler);
			return () => {
				this.listeners[type].delete(handler);
			};
		}
	};
	function resolveBaseUrl(baseURL) {
		if (baseURL) return new URL(baseURL);
		const location = globalThis.location;
		if (!location) throw new Error("ws: connect() requires a browser-like runtime or an explicit \"baseURL\".");
		return new URL(location.href);
	}
	function connect(path, options = {}) {
		const base = resolveBaseUrl(options.baseURL);
		const resolvedPath = interpolateRouteParams(path, options.params);
		const url = new URL(resolvedPath, base);
		url.protocol = url.protocol === "https:" || url.protocol === "wss:" ? "wss:" : "ws:";
		return new VoidSocket(url.toString(), options);
	}
	// shared/connection.ts
	function retryDelay(attempt) {
		return Math.min(3e4, 1e3 * 2 ** attempt) + Math.random() * 500;
	}
	function joinRoom(options) {
		let stopped = false;
		let ready = false;
		let attempts = 0;
		let sequence = 0;
		let timer;
		const create = () => connect("/rooms/[id]", {
			params: { id: options.id },
			baseURL: options.origin,
			reconnect: false
		});
		let socket;
		function stop() {
			stopped = true;
			clearTimeout(timer);
			window.removeEventListener("online", resume);
			window.removeEventListener("offline", offline);
		}
		function disconnect(code, reason) {
			const previous = socket;
			socket = void 0;
			ready = false;
			clearTimeout(timer);
			const timedOut = options.role === "editor" && reason === "Authentication timeout";
			if (code === 4401 && !timedOut || code === 4403 || code === 4409 || code === 1007) stop();
			else timer = setTimeout(open, retryDelay(attempts++));
			if (code === void 0) previous?.close(4e3, "Connection interrupted");
			options.disconnected(stopped, code === 4401 && reason === "Room expired");
		}
		function offline() {
			if (socket) disconnect();
		}
		function resume() {
			if (!socket && !stopped) {
				clearTimeout(timer);
				open();
			}
		}
		function open() {
			if (stopped) return;
			try {
				socket = create();
			} catch {
				disconnect();
				return;
			}
			const client = socket;
			timer = setTimeout(disconnect, 15e3);
			const authenticate = async () => {
				if (client !== socket) return;
				try {
					const token = options.role === "editor" ? await options.ticket() : options.token;
					if (client !== socket) return;
					if (!token) {
						disconnect(4401);
						client.close(4401, "Pair again");
						return;
					}
					client.send({
						type: "auth",
						token,
						protocol: 2
					});
				} catch {
					if (client === socket) disconnect();
				}
			};
			client.on("open", () => void authenticate());
			client.on("message", (event) => {
				if (client !== socket) return;
				if (event.type === "ready") {
					if (event.role !== options.role || options.role === "editor" && event.protocol !== 2) {
						disconnect(4403);
						client.close(4403, "Wrong role");
						return;
					}
					clearTimeout(timer);
					ready = true;
					attempts = 0;
					sequence = 0;
				}
				if (ready) options.message(event);
			});
			client.on("close", ({ code, reason }) => {
				if (client === socket) disconnect(code, reason);
			});
		}
		window.addEventListener("online", resume);
		window.addEventListener("offline", offline);
		open();
		return {
			reconnect: offline,
			migrate(viewerToken, appearance) {
				if (ready) socket?.send({
					type: "migrate",
					viewerToken,
					appearance
				});
			},
			publish(track) {
				if (ready) socket?.send({
					type: "playback",
					sequence: ++sequence,
					track
				});
			},
			save(update) {
				if (ready) socket?.send(update);
				return ready;
			},
			pair(viewerToken) {
				if (ready) socket?.send({
					type: "pair",
					viewerToken
				});
				return ready;
			},
			close() {
				stop();
				ready = false;
				const previous = socket;
				socket = void 0;
				previous?.close();
			}
		};
	}
	// extension/session.ts
	const endpoint = new URL("https://boxscast-ext.isntboxs.workers.dev");
	if (endpoint.protocol !== "https:" && endpoint.hostname !== "127.0.0.1") throw new Error("Boxscast requires HTTPS outside loopback");
	const origin = endpoint.origin;
	const key = "boxscast:" + origin;
	function parse(data) {
		if (!data || typeof data !== "object" || !("id" in data) || typeof data.id !== "string" || !/^[a-f0-9-]{36}$/.test(data.id) || !("publisherToken" in data) || typeof data.publisherToken !== "string" || data.publisherToken.length !== 72 || !("viewerToken" in data) || typeof data.viewerToken !== "string" || data.viewerToken.length !== 72) throw new Error("Invalid Boxscast session");
		return {
			id: data.id,
			publisherToken: data.publisherToken,
			viewerToken: data.viewerToken
		};
	}
	function save(session) {
		localStorage.setItem(key, JSON.stringify(session));
	}
	function waitForRetry(signal, delay) {
		return new Promise((resolve) => {
			const timer = setTimeout(done, delay);
			function done() {
				clearTimeout(timer);
				signal.removeEventListener("abort", done);
				resolve();
			}
			signal.addEventListener("abort", done, { once: true });
		});
	}
	async function getSession(signal, retrying) {
		const stored = localStorage.getItem(key);
		if (stored) return parse(JSON.parse(stored));
		let attempts = 0;
		for (;;) {
			signal.throwIfAborted();
			const response = await fetch(origin + "/api/sessions", {
				method: "POST",
				credentials: "omit",
				signal: AbortSignal.any([signal, AbortSignal.timeout(15e3)])
			}).catch(() => void 0);
			signal.throwIfAborted();
			if (response?.ok) {
				const session = parse(await response.json());
				signal.throwIfAborted();
				save(session);
				return session;
			}
			if (response && response.status < 500 && response.status !== 429) throw new Error("Session unavailable");
			retrying();
			await waitForRetry(signal, response?.status === 429 ? 6e4 : retryDelay(attempts++));
		}
	}
	// extension/modal.ts
	const menuIcon = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 256 256\" width=\"256\" height=\"256\">\n  <title>Boxscast</title>\n  <path fill=\"#fff\" fill-rule=\"evenodd\" d=\"M48 76A99 99 0 1 1 180 208ZM115 118a23 23 0 1 0 46 0a23 23 0 1 0 -46 0Z\"/>\n  <path fill=\"#fff\" fill-rule=\"evenodd\" d=\"M17 81L175 239H49A32 32 0 0 1 17 207Z\"/>\n</svg>\n".replace("width=\"256\" height=\"256\"", "width=\"16\" height=\"16\"").replace("<title>Boxscast</title>", "");
	const actions = {
		Off: "Connect",
		Connecting: "Cancel",
		Connected: "Disconnect",
		Reconnecting: "Cancel",
		Disconnected: "Retry"
	};
	const indicators = {
		Off: "var(--spice-subtext, #b3b3b3)",
		Connecting: "var(--text-warning, #ffbf47)",
		Reconnecting: "var(--text-warning, #ffbf47)",
		Connected: "var(--spice-button, #1ed760)",
		Disconnected: "var(--text-negative, #ff827f)"
	};
	function updateMenu(item, status) {
		if ("trailingIcon" in item) {
			if ("children" in item) item.children = "Boxscast · " + status;
			item.trailingIcon = `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="4" fill="${indicators[status]}"/></svg>`;
		} else item.setState(status === "Connected");
	}
	function setText(element, text) {
		if (element.textContent !== text) element.textContent = text;
	}
	function showSettings(modal, toggle, dashboard) {
		const content = document.createElement("div");
		content.className = "boxscast-settings";
		const style = document.createElement("style");
		style.textContent = ".spicetify-popup-container:has(.boxscast-settings) .spicetify-popup-title {\n	display: flex;\n	align-items: center;\n	gap: 10px;\n	letter-spacing: -0.04em;\n}\n\n.spicetify-popup-container:has(.boxscast-settings)\n	.spicetify-popup-title::before {\n	content: '';\n	width: 30px;\n	height: 30px;\n	background: url('data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20256%20256%22%20width%3D%22256%22%20height%3D%22256%22%3E%0A%20%20%3Ctitle%3EBoxscast%3C%2Ftitle%3E%0A%20%20%3Cpath%20fill%3D%22%23fff%22%20fill-rule%3D%22evenodd%22%20d%3D%22M48%2076A99%2099%200%201%201%20180%20208ZM115%20118a23%2023%200%201%200%2046%200a23%2023%200%201%200%20-46%200Z%22%2F%3E%0A%20%20%3Cpath%20fill%3D%22%23fff%22%20fill-rule%3D%22evenodd%22%20d%3D%22M17%2081L175%20239H49A32%2032%200%200%201%2017%20207Z%22%2F%3E%0A%3C%2Fsvg%3E%0A') center / contain\n		no-repeat;\n}\n\n.boxscast-settings {\n	--accent: var(--spice-button, #1ed760);\n	--muted: var(--spice-subtext, #b3b3b3);\n	display: grid;\n	gap: 12px;\n	font-size: 14px;\n	line-height: 1.4;\n}\n\n.boxscast-sharing {\n	display: flex;\n	align-items: center;\n	justify-content: space-between;\n	flex-wrap: wrap;\n	gap: 12px;\n	padding: 16px;\n	margin-bottom: 8px;\n	border-radius: 10px;\n	background: color-mix(in srgb, currentColor 7%, transparent);\n}\n\n@media (max-width: 360px) {\n	.boxscast-sharing button {\n		width: 100%;\n	}\n}\n\n.boxscast-sharing strong {\n	font-size: 16px;\n	font-weight: 700;\n}\n\n.boxscast-sharing .boxscast-status {\n	position: relative;\n	padding-inline-start: 20px;\n	margin-top: 4px;\n	color: var(--muted);\n}\n\n.boxscast-sharing .boxscast-status::before {\n	position: absolute;\n	inset-inline-start: 6px;\n	top: 0.7em;\n	translate: -50% -50%;\n	content: '';\n	width: 8px;\n	height: 8px;\n	border-radius: 50%;\n	background: currentColor;\n}\n\n.boxscast-settings[data-status='Connected'] .boxscast-status {\n	color: var(--accent);\n}\n\n.boxscast-settings button {\n	display: flex;\n	align-items: center;\n	justify-content: center;\n	gap: 8px;\n	min-height: 38px;\n	padding: 8px 18px;\n	border: 1px solid var(--muted);\n	border-radius: 999px;\n	background: transparent;\n	color: inherit;\n	font: inherit;\n	font-weight: 700;\n	cursor: pointer;\n}\n\n.boxscast-settings > button {\n	min-height: 48px;\n	font-size: 16px;\n}\n\n.boxscast-settings > button[aria-disabled='false']::after {\n	content: '';\n	width: 16px;\n	height: 16px;\n	background: currentColor;\n	clip-path: polygon(\n		22% 10%,\n		90% 10%,\n		90% 78%,\n		78% 78%,\n		78% 31%,\n		16% 93%,\n		7% 84%,\n		69% 22%,\n		22% 22%\n	);\n}\n\n.boxscast-settings[data-status='Connected'] > button,\n.boxscast-settings:is([data-status='Off'], [data-status='Disconnected'])\n	.boxscast-sharing\n	button {\n	background: var(--accent);\n	color: var(--spice-main, #121212);\n	border-color: transparent;\n}\n\n.boxscast-settings button:enabled:not([aria-disabled='true']):hover {\n	border-color: currentColor;\n	filter: brightness(1.1);\n}\n\n.boxscast-settings button:focus-visible {\n	outline: 2px solid var(--spice-text, white);\n	outline-offset: 3px;\n}\n\n.boxscast-settings button[aria-disabled='true'] {\n	cursor: default;\n	opacity: 0.55;\n}\n\n.boxscast-hint {\n	text-align: center;\n	font-size: 13px;\n	color: var(--muted);\n}\n\n.boxscast-sharing > div {\n	flex: 1 1 180px;\n}\n\n.boxscast-settings:is([data-status='Connecting'], [data-status='Reconnecting'])\n	.boxscast-status {\n	color: var(--text-warning, #ffbf47);\n}\n\n.boxscast-settings[data-status='Disconnected'] .boxscast-status,\n.boxscast-hint[data-error='true'] {\n	color: var(--text-negative, #ff827f);\n}\n\n.boxscast-settings:is([data-status='Connecting'], [data-status='Reconnecting'])\n	.boxscast-status::before,\n.boxscast-settings > button[aria-busy='true']::after {\n	content: '';\n	width: 12px;\n	height: 12px;\n	background: transparent;\n	border: 2px solid currentColor;\n	border-right-color: transparent;\n	border-radius: 50%;\n}\n\n.boxscast-version {\n	display: flex;\n	align-items: center;\n	justify-content: center;\n	gap: 8px;\n	font-size: 12px;\n	color: var(--muted);\n}\n\n.boxscast-version span {\n	font-weight: 600;\n	border: 1px solid currentColor;\n	padding: 0 6px;\n	border-radius: 5px;\n}\n\n@keyframes boxscast-spin {\n	to {\n		transform: rotate(1turn);\n	}\n}\n\n@media (prefers-reduced-motion: no-preference) {\n	.boxscast-settings button,\n	.boxscast-sharing .boxscast-status,\n	.boxscast-hint {\n		transition:\n			color 160ms,\n			background-color 160ms,\n			border-color 160ms,\n			opacity 160ms,\n			transform 120ms,\n			filter 120ms;\n	}\n\n	.boxscast-settings button:enabled:not([aria-disabled='true']):active {\n		transform: scale(0.97);\n	}\n\n	.boxscast-settings:is(\n			[data-status='Connecting'],\n			[data-status='Reconnecting']\n		)\n		.boxscast-status::before,\n	.boxscast-settings > button[aria-busy='true']::after {\n		animation: boxscast-spin 800ms linear infinite;\n	}\n}\n\n.boxscast-version a:first-child {\n	color: inherit;\n	font-weight: inherit;\n}\n\n.boxscast-version a:focus-visible {\n	outline: 2px solid currentColor;\n	outline-offset: 3px;\n}\n\n.boxscast-version a {\n	color: var(--accent);\n	font-weight: 600;\n	text-underline-offset: 3px;\n}\n\n.boxscast-version a:hover {\n	text-decoration: underline;\n}\n";
		const sharing = document.createElement("div");
		sharing.className = "boxscast-sharing";
		const details = document.createElement("div");
		const title = document.createElement("strong");
		title.textContent = "Playback sharing";
		const row = document.createElement("div");
		row.className = "boxscast-status";
		const label = document.createElement("span");
		label.setAttribute("role", "status");
		const track = document.createElement("span");
		row.appendChild(label);
		row.appendChild(track);
		details.appendChild(title);
		details.appendChild(row);
		function button(click) {
			const element = document.createElement("button");
			element.type = "button";
			element.onclick = click;
			return element;
		}
		const connect = button(toggle);
		sharing.appendChild(details);
		sharing.appendChild(connect);
		const open = button(dashboard);
		const hint = document.createElement("div");
		hint.className = "boxscast-hint";
		hint.setAttribute("aria-live", "polite");
		const footer = document.createElement("div");
		footer.className = "boxscast-version";
		const installed = document.createElement("a");
		installed.href = "https://github.com/mrboxs/boxscast-ext/releases";
		installed.target = "_blank";
		installed.rel = "noopener noreferrer";
		installed.textContent = "v1.0.0";
		installed.setAttribute("aria-label", "Boxscast v1.0.0 · View releases on GitHub");
		footer.appendChild(installed);
		if (new URL(origin).hostname === "127.0.0.1") {
			const badge = document.createElement("span");
			badge.textContent = "Local";
			footer.appendChild(badge);
		}
		const update = document.createElement("a");
		update.href = installed.href + "/latest";
		update.target = "_blank";
		update.rel = "noopener noreferrer";
		update.hidden = true;
		footer.appendChild(update);
		content.appendChild(style);
		content.appendChild(sharing);
		content.appendChild(open);
		content.appendChild(hint);
		content.appendChild(footer);
		modal.display({
			title: "Boxscast",
			content
		});
		return (status, pairing, playback, error, release, readyToOpen = false) => {
			update.hidden = !release;
			setText(update, release ? "Update available · v" + release + " ↗" : "");
			const busy = status === "Connecting" || status === "Reconnecting";
			content.setAttribute("data-status", status);
			setText(label, status);
			setText(track, status === "Connected" ? " · " + playback : "");
			setText(connect, actions[status]);
			setText(open, pairing ? "Opening…" : "Open Dashboard");
			open.setAttribute("aria-busy", String(pairing));
			open.setAttribute("aria-disabled", String(pairing || busy));
			hint.setAttribute("data-error", String(!!error));
			setText(hint, error || (pairing ? "Opening the dashboard…" : readyToOpen ? "Your link is ready. Select Open Dashboard again to continue." : "") || (status === "Connected" ? "Customize your overlay and copy your OBS link in the dashboard." : busy ? "Waiting for a connection to Boxscast…" : "Connect to share track details with OBS. Audio stays in Spotify."));
		};
	}
	// shared/appearance.ts
	const themes = [
		"Album",
		"Midnight",
		"Paper",
		"Clear",
		"Liquid Glass"
	];
	const delays = [
		0,
		5,
		10,
		30
	];
	const defaults = {
		theme: "Album",
		accent: null,
		artwork: true,
		vinyl: false,
		progress: true,
		hideAfter: 5
	};
	function isAppearance(value) {
		if (!value || typeof value !== "object") return false;
		const appearance = value;
		return Object.keys(value).every((key) => Object.hasOwn(defaults, key)) && (!("vinyl" in appearance) || typeof appearance.vinyl === "boolean") && themes.some((theme) => theme === appearance.theme) && (appearance.accent === null || typeof appearance.accent === "string" && /^#[a-f\d]{6}$/i.test(appearance.accent)) && typeof appearance.artwork === "boolean" && typeof appearance.progress === "boolean" && delays.some((delay) => delay === appearance.hideAfter);
	}
	function readAppearance(raw) {
		if (!raw) return;
		try {
			const value = JSON.parse(raw);
			if (isAppearance(value)) return value;
		} catch {}
	}
	// extension/artwork.ts
	function artworkId(item) {
		const { metadata } = item;
		const sources = [
			metadata?.image_url,
			metadata?.image_large_url,
			metadata?.image_xlarge_url,
			...(item.album?.images ?? []).map((image) => image.url),
			...(item.images ?? []).map((image) => image.url),
			metadata?.image_small_url
		];
		for (const source of sources) {
			if (!source) continue;
			const match = /^(?:spotify:image:|https:\/\/i\.scdn\.co\/image\/)([a-f\d]{40})$/i.exec(source);
			if (match) return match[1].toLowerCase();
		}
	}
	// shared/playback.ts
	function positionAt(track, now) {
		const elapsed = track.playing ? Math.max(0, now - track.updatedAt) : 0;
		return Math.min(track.durationMs, track.positionMs + elapsed);
	}
	function shouldPublish(last, next) {
		if (!last || !next) return last !== next;
		return last.id !== next.id || last.playing !== next.playing || last.title !== next.title || last.artist !== next.artist || last.artworkId !== next.artworkId || last.durationMs !== next.durationMs || Math.abs(positionAt(last, next.updatedAt) - next.positionMs) >= 1500 || next.playing && next.updatedAt - last.updatedAt >= 3e4;
	}
	function createBroadcastState() {
		let last = null;
		return (track, force = false) => {
			if (!force && !shouldPublish(last, track)) return void 0;
			last = track;
			return track;
		};
	}
	// extension/updates.ts
	const releaseKey = "boxscast:github:release";
	const checkedKey = "boxscast:github:checked";
	const day = 864e5;
	function newerRelease(tag, installed) {
		if (typeof tag !== "string") return;
		const match = /^v?((?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2})$/.exec(tag);
		if (!match) return;
		const next = match[1].split(".").map(Number);
		const current = installed.split(/[+-]/)[0].split(".").map(Number);
		for (const [i, part] of next.entries()) if (part !== current[i]) return part > current[i] ? match[1] : void 0;
		return installed.split("+")[0].includes("-") ? match[1] : void 0;
	}
	function cachedRelease() {
		return newerRelease(localStorage.getItem(releaseKey), version);
	}
	function clearRelease() {
		if (!cachedRelease()) return;
		localStorage.removeItem(releaseKey);
		return null;
	}
	async function checkRelease() {
		try {
			const now = Date.now();
			const last = Number(localStorage.getItem(checkedKey));
			if (last > 0 && now >= last && now - last < day) return;
			localStorage.setItem(checkedKey, String(now));
			const response = await fetch("https://api.github.com/repos/mrboxs/boxscast-ext/releases/latest", {
				credentials: "omit",
				referrerPolicy: "no-referrer",
				signal: AbortSignal.timeout(5e3)
			});
			if (response.status === 404) return clearRelease();
			if (!response.ok) return;
			const release = await response.json();
			if (!release || typeof release !== "object" || !("tag_name" in release) || typeof release.tag_name !== "string" || !("draft" in release) || !("prerelease" in release)) return;
			if (release.draft !== false || release.prerelease !== false) return clearRelease();
			const latest = newerRelease(release.tag_name, version);
			if (!latest) return clearRelease();
			if (latest === cachedRelease()) return;
			localStorage.setItem(releaseKey, latest);
			return latest;
		} catch {}
	}
	// extension/index.ts
	function readTrack(player) {
		const item = player.data?.item;
		if (!item?.uri.startsWith("spotify:track:")) return null;
		const durationMs = player.getDuration();
		if (!durationMs) return null;
		const artist = item.artists?.map(({ name }) => name).join(", ") ?? item.metadata?.artist_name ?? "Unknown artist";
		return {
			id: item.uri,
			artworkId: artworkId(item),
			title: item.name.slice(0, 512),
			artist: artist.slice(0, 512),
			durationMs,
			positionMs: Math.max(0, Math.min(durationMs, player.getProgress())),
			playing: player.isPlaying(),
			updatedAt: Date.now()
		};
	}
	function playbackLabel(track, player) {
		if (track) return track.playing ? "Sharing your current track" : "Playback paused";
		const uri = player.data?.item?.uri;
		if (uri?.startsWith("spotify:episode:")) return "Podcasts aren’t supported";
		if (uri?.startsWith("spotify:local:")) return "Local files aren’t supported";
		return "Waiting for playback";
	}
	function start() {
		const api = globalThis.Spicetify;
		const player = api?.Player;
		const Menu = api?.Menu;
		const notify = api?.showNotification;
		const modal = api?.PopupModal;
		if (!player || !Menu || !notify || !modal) {
			setTimeout(start, 500);
			return;
		}
		let socket;
		let session;
		let status = "Off";
		let pairing = false;
		let pendingPath = "";
		let pairingInterrupted = false;
		let supportsPairing = false;
		let render;
		let responseTimeout;
		let playback = "";
		let error = "";
		let release = cachedRelease();
		let menuStatus;
		const refresh = () => {
			if (menuStatus !== status) {
				menuStatus = status;
				updateMenu(menu, status);
			}
			render?.(status, pairing, playback, error, release, !!pendingPath);
		};
		const checkUpdates = async () => {
			if (status !== "Connected") return;
			const latest = await checkRelease();
			if (latest === void 0) return;
			release = latest ?? void 0;
			refresh();
			if (!latest) return;
			notify("Boxscast v" + latest + " is available. Open Profile → Boxscast to update.");
		};
		const report = (message) => {
			error = message;
			refresh();
			notify(message, true);
		};
		const reconnecting = () => {
			status = "Reconnecting";
			error = navigator.onLine === false ? "You’re offline. Boxscast will reconnect automatically." : "Can’t reach Boxscast. Retrying automatically.";
			refresh();
		};
		const openDashboard = (path) => {
			const disconnected = status === "Disconnected";
			if (!disconnected) error = "";
			try {
				window.open(origin + path, "_blank", "noopener,noreferrer");
			} catch {
				const message = "Could not open the dashboard. Check your browser and try again.";
				if (disconnected) notify(message, true);
				else report(message);
				return;
			}
			refresh();
		};
		const nextUpdate = createBroadcastState();
		let request;
		const sync = (force = false) => {
			if (status !== "Connected") return;
			const current = readTrack(player);
			const label = playbackLabel(current, player);
			if (label !== playback || force) {
				playback = label;
				refresh();
			}
			const track = nextUpdate(current, force);
			if (track !== void 0) socket?.publish(track);
		};
		function setEnabled(value, failed = false) {
			request?.abort();
			request = void 0;
			error = "";
			pairingInterrupted = false;
			pendingPath = "";
			status = value ? "Connecting" : failed ? "Disconnected" : "Off";
			pairing = false;
			socket?.close();
			socket = void 0;
			clearTimeout(responseTimeout);
			refresh();
			localStorage.setItem(key + ":enabled", String(value));
		}
		const broadcast = async () => {
			setEnabled(true);
			const current = new AbortController();
			request = current;
			try {
				const active = await getSession(current.signal, reconnecting);
				if (current.signal.aborted) return;
				session = active;
				socket = joinRoom({
					origin,
					id: active.id,
					token: active.publisherToken,
					role: "publisher",
					message(event) {
						if (event.type === "ready") {
							error = pairingInterrupted ? "Pairing was interrupted. Open the dashboard again to retry." : "";
							pairingInterrupted = false;
							supportsPairing = event.pairing === true;
							if (event.migration) {
								const appearance = readAppearance(localStorage.getItem(key + ":appearance"));
								responseTimeout = setTimeout(() => socket?.reconnect(), 15e3);
								socket?.migrate(active.viewerToken, appearance);
								return;
							}
							if (event.migration === void 0) report("Update the Boxscast server to migrate your settings.");
						}
						if (event.type === "ready" || event.type === "migrated") {
							clearTimeout(responseTimeout);
							status = "Connected";
							sync(true);
							checkUpdates();
						}
						if (pairing && (event.type === "pair.granted" || event.type === "pair.error")) {
							clearTimeout(responseTimeout);
							pairing = false;
							if (event.type === "pair.error") report("Could not pair. Try again in a few seconds.");
							else {
								const path = "/dashboard/" + active.id + "#" + event.grant;
								if (!navigator.userActivation.isActive) {
									pendingPath = path;
									responseTimeout = setTimeout(() => {
										pendingPath = "";
										refresh();
									}, 4e4);
									refresh();
								} else openDashboard(path);
							}
						}
					},
					disconnected(terminal, expired) {
						if (pairing || pendingPath) pairingInterrupted = true;
						pendingPath = "";
						clearTimeout(responseTimeout);
						pairing = false;
						if (!terminal) {
							reconnecting();
							return;
						}
						setEnabled(false, true);
						if (expired && session?.id === active.id) {
							localStorage.removeItem(key);
							session = void 0;
							report("Boxscast room expired. Reconnect and copy the new URL from the dashboard.");
							return;
						}
						report("Boxscast session ended. Choose Retry to reconnect.");
					}
				});
			} catch {
				if (current.signal.aborted) return;
				setEnabled(false, true);
				report("Could not start Boxscast. Check your connection and try again.");
			}
		};
		const toggle = () => {
			if (status === "Off" || status === "Disconnected") broadcast();
			else setEnabled(false);
		};
		const dashboard = () => {
			if (pairing || status === "Connecting" || status === "Reconnecting") return;
			if (pendingPath) {
				const path = pendingPath;
				pendingPath = "";
				clearTimeout(responseTimeout);
				openDashboard(path);
				return;
			}
			if (status !== "Connected") {
				openDashboard("/dashboard");
				return;
			}
			if (!supportsPairing) {
				report("Update the Boxscast server to enable dashboard pairing.");
				return;
			}
			if (!session || !socket?.pair(session.viewerToken)) {
				report("Could not start pairing. Try opening the dashboard again.");
				return;
			}
			error = "";
			pairing = true;
			responseTimeout = setTimeout(() => socket?.reconnect(), 15e3);
			refresh();
		};
		const menu = new Menu.Item("Boxscast", false, () => {
			render = showSettings(modal, toggle, dashboard);
			refresh();
			checkUpdates();
		}, menuIcon);
		window.addEventListener("online", () => {
			if (status === "Reconnecting") reconnecting();
		});
		menu.register();
		refresh();
		player.addEventListener("songchange", () => sync());
		player.addEventListener("onplaypause", () => sync());
		player.addEventListener("onprogress", () => sync());
		setInterval(() => sync(), 1e3);
		if (localStorage.getItem(key + ":enabled") === "true") broadcast();
	}
	start();
})();
