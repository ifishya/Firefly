#!/usr/bin/env node
/**
 * Firefly 本地管理后台
 *
 * 只在你自己的电脑上跑：读写仓库里的 markdown / 图片，然后一键 git 提交推送。
 * 不依赖任何第三方服务，也没有数据库。
 *
 *   pnpm admin            → http://127.0.0.1:4322
 *   ADMIN_HOST=0.0.0.0 pnpm admin   → 同一 Wi-Fi 下手机也能访问
 */
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(__dirname, "public");

const HOST = process.env.ADMIN_HOST || "127.0.0.1";
const PORT = Number(process.env.ADMIN_PORT || 4322);

const POSTS_DIR = path.join(ROOT, "src", "content", "posts");
const DYNAMIC_DIR = path.join(ROOT, "src", "content", "dynamic");
const GALLERY_DIR = path.join(ROOT, "public", "gallery");
const MOMENT_IMG_DIR = path.join(ROOT, "public", "moments");
const GALLERY_CONFIG = path.join(ROOT, "src", "config", "galleryConfig.ts");

const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)$/i;

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

const MIME = {
	".html": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".avif": "image/avif",
	".gif": "image/gif",
	".ico": "image/x-icon",
};

function sendJson(res, status, data) {
	const body = JSON.stringify(data);
	res.writeHead(status, {
		"Content-Type": "application/json; charset=utf-8",
		"Content-Length": Buffer.byteLength(body),
		"Cache-Control": "no-store",
	});
	res.end(body);
}

function sendText(res, status, text) {
	res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
	res.end(text);
}

function readBody(req, limit = 25 * 1024 * 1024) {
	return new Promise((resolve, reject) => {
		const chunks = [];
		let size = 0;
		req.on("data", (c) => {
			size += c.length;
			if (size > limit) {
				reject(new Error("请求体太大（上限 25MB）"));
				req.destroy();
				return;
			}
			chunks.push(c);
		});
		req.on("end", () => resolve(Buffer.concat(chunks)));
		req.on("error", reject);
	});
}

const run = (cmd, args, opts = {}) =>
	new Promise((resolve) => {
		execFile(
			cmd,
			args,
			{ cwd: ROOT, maxBuffer: 8 * 1024 * 1024, ...opts },
			(err, stdout, stderr) => {
				resolve({ code: err ? (err.code ?? 1) : 0, stdout, stderr });
			},
		);
	});

const today = (d = new Date()) => {
	const p = (n) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const stamp = (d = new Date()) => {
	const p = (n) => String(n).padStart(2, "0");
	return `${today(d)} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

const safeName = (s) =>
	s
		.toLowerCase()
		.replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60) || "untitled";

async function listFiles(dir, ext) {
	try {
		const entries = await fsp.readdir(dir, { withFileTypes: true });
		return entries
			.filter((e) => e.isFile() && ext.test(e.name))
			.map((e) => e.name);
	} catch {
		return [];
	}
}

/* ------------------------------------------------------------------ */
/* frontmatter                                                         */
/* ------------------------------------------------------------------ */

function parseFrontmatter(text) {
	const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
	if (!m) return { data: {}, body: text };
	const data = {};
	for (const line of m[1].split(/\r?\n/)) {
		const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
		if (!kv) continue;
		let [, key, raw] = kv;
		raw = raw.trim();
		if (!raw) {
			data[key] = "";
		} else if (raw.startsWith("[") && raw.endsWith("]")) {
			data[key] = raw
				.slice(1, -1)
				.split(",")
				.map((s) => s.trim().replace(/^["']|["']$/g, ""))
				.filter(Boolean);
		} else if (raw === "true" || raw === "false") {
			data[key] = raw === "true";
		} else if (/^-?\d+(\.\d+)?$/.test(raw)) {
			data[key] = Number(raw);
		} else {
			data[key] = raw.replace(/^["']|["']$/g, "");
		}
	}
	return { data, body: text.slice(m[0].length) };
}

const yamlValue = (v) => {
	if (typeof v === "boolean" || typeof v === "number") return String(v);
	if (Array.isArray(v)) return `[${v.map((x) => JSON.stringify(String(x))).join(", ")}]`;
	if (v === null || v === undefined) return "";
	const s = String(v);
	return /[:#\-[\]{}]|^\s|\s$/.test(s) && !/^\d{4}-\d{2}-\d{2}/.test(s)
		? JSON.stringify(s)
		: s;
};

function buildFrontmatter(obj) {
	const lines = Object.entries(obj)
		.filter(([, v]) => v !== undefined)
		.map(([k, v]) => `${k}: ${yamlValue(v)}`);
	return `---\n${lines.join("\n")}\n---\n`;
}

/* ------------------------------------------------------------------ */
/* 数据读取                                                            */
/* ------------------------------------------------------------------ */

async function getMoments() {
	const files = await listFiles(DYNAMIC_DIR, /\.md$/);
	const items = [];
	for (const file of files) {
		const raw = await fsp.readFile(path.join(DYNAMIC_DIR, file), "utf-8");
		const { data, body } = parseFrontmatter(raw);
		items.push({
			file,
			published: String(data.published ?? ""),
			pinned: data.pinned === true,
			location: String(data.location ?? ""),
			text: body.trim(),
		});
	}
	return items.sort((a, b) => b.published.localeCompare(a.published));
}

async function getPosts() {
	const files = [];
	const walk = async (dir, prefix = "") => {
		const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
		for (const e of entries) {
			if (e.isDirectory()) {
				await walk(path.join(dir, e.name), `${prefix}${e.name}/`);
			} else if (/\.mdx?$/.test(e.name)) {
				files.push(`${prefix}${e.name}`);
			}
		}
	};
	await walk(POSTS_DIR);

	const items = [];
	for (const file of files) {
		const raw = await fsp.readFile(path.join(POSTS_DIR, file), "utf-8");
		const { data, body } = parseFrontmatter(raw);
		items.push({
			file,
			title: String(data.title ?? file),
			published: String(data.published ?? ""),
			category: String(data.category ?? ""),
			tags: data.tags ?? [],
			draft: data.draft === true,
			words: body.replace(/\s+/g, "").length,
		});
	}
	return items.sort((a, b) => b.published.localeCompare(a.published));
}

async function getAlbums() {
	const dirs = await fsp.readdir(GALLERY_DIR, { withFileTypes: true }).catch(() => []);
	const configText = await fsp.readFile(GALLERY_CONFIG, "utf-8").catch(() => "");

	const meta = new Map();
	for (const m of configText.matchAll(/id:\s*"([^"]+)"[\s\S]{0,400}?name:\s*"([^"]*)"/g)) {
		meta.set(m[1], m[2]);
	}

	const albums = [];
	for (const d of dirs) {
		if (!d.isDirectory()) continue;
		const files = await listFiles(path.join(GALLERY_DIR, d.name), IMAGE_EXT);
		albums.push({
			id: d.name,
			name: meta.get(d.name) ?? d.name,
			count: files.length,
			cover: files.length ? `/gallery/${d.name}/${files[0]}` : "",
			inConfig: meta.has(d.name),
		});
	}
	return albums.sort((a, b) => a.id.localeCompare(b.id));
}

async function dirSize(dir) {
	let total = 0;
	const walk = async (d) => {
		const entries = await fsp.readdir(d, { withFileTypes: true }).catch(() => []);
		for (const e of entries) {
			const p = path.join(d, e.name);
			if (e.isDirectory()) await walk(p);
			else total += (await fsp.stat(p).catch(() => ({ size: 0 }))).size;
		}
	};
	await walk(dir);
	return total;
}

async function git(args) {
	const r = await run("git", args);
	return {
		code: r.code,
		stdout: r.stdout.trim(),
		stderr: r.stderr.trim(),
	};
}

async function getOverview() {
	const [moments, posts, albums] = await Promise.all([getMoments(), getPosts(), getAlbums()]);
	const [galleryBytes, assetBytes, status, lastCommit] = await Promise.all([
		dirSize(GALLERY_DIR),
		dirSize(path.join(ROOT, "src", "assets", "images")),
		git(["status", "--porcelain"]),
		git(["log", "-1", "--pretty=format:%h %ad %s", "--date=format:%Y-%m-%d %H:%M"]),
	]);
	const changes = status.stdout ? status.stdout.split("\n").filter(Boolean) : [];
	return {
		counts: {
			posts: posts.length,
			moments: moments.length,
			albums: albums.length,
			photos: albums.reduce((n, a) => n + a.count, 0),
		},
		storage: { galleryBytes, assetBytes },
		git: {
			branch: (await git(["rev-parse", "--abbrev-ref", "HEAD"])).stdout,
			lastCommit: lastCommit.stdout,
			changes,
			changed: changes.length,
		},
	};
}

/* ------------------------------------------------------------------ */
/* 写入操作                                                            */
/* ------------------------------------------------------------------ */

async function createMoment({ text, location, pinned }) {
	if (!text || !text.trim()) throw new Error("说说内容不能为空");
	const now = new Date();
	const file = `${today(now)}-${String(now.getHours()).padStart(2, "0")}${String(
		now.getMinutes(),
	).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}.md`;
	const fm = buildFrontmatter({
		published: stamp(now),
		...(pinned ? { pinned: true } : {}),
		...(location ? { location } : {}),
	});
	await fsp.writeFile(path.join(DYNAMIC_DIR, file), `${fm}\n${text.trim()}\n`, "utf-8");
	return file;
}

async function saveUpload({ kind, album, filename, data }) {
	const buf = Buffer.from(String(data).replace(/^data:[^;]+;base64,/, ""), "base64");
	if (!buf.length) throw new Error("图片数据为空");
	if (buf.length > 20 * 1024 * 1024) throw new Error("图片超过 20MB");

	const ext = path.extname(filename || "").toLowerCase() || ".jpg";
	if (!IMAGE_EXT.test(ext)) throw new Error("只支持 jpg / png / webp / avif / gif");

	const base = safeName(path.basename(filename || "photo", ext) || "photo");
	const stampPart = `${Date.now().toString(36)}`;
	const name = `${base}-${stampPart}${ext}`;

	const dir = kind === "moment" ? MOMENT_IMG_DIR : path.join(GALLERY_DIR, safeName(album || ""));
	await fsp.mkdir(dir, { recursive: true });
	await fsp.writeFile(path.join(dir, name), buf);

	return kind === "moment"
		? `/moments/${name}`
		: `/gallery/${safeName(album)}/${name}`;
}

async function createAlbum({ id, name, description, date }) {
	const albumId = safeName(id || name);
	if (!albumId) throw new Error("相册 ID 不能为空");
	const dir = path.join(GALLERY_DIR, albumId);
	await fsp.mkdir(dir, { recursive: true });

	const config = await fsp.readFile(GALLERY_CONFIG, "utf-8");
	if (new RegExp(`id:\\s*"${albumId}"`).test(config)) {
		return { id: albumId, existed: true };
	}

	const start = config.indexOf("albums: [");
	if (start < 0) throw new Error("找不到 albums 数组，未修改配置");
	const close = config.indexOf("\n\t],", start);
	if (close < 0) throw new Error("找不到 albums 数组结尾，未修改配置");

	const entry = [
		"\t\t{",
		`\t\t\tid: ${JSON.stringify(albumId)},`,
		`\t\t\tname: ${JSON.stringify(name || albumId)},`,
		`\t\t\tdescription: ${JSON.stringify(description || "")},`,
		`\t\t\tlocation: "",`,
		`\t\t\tdate: ${JSON.stringify(date || today())},`,
		`\t\t\ttags: [],`,
		"\t\t},",
	].join("\n");

	await fsp.writeFile(GALLERY_CONFIG, config.slice(0, close) + "\n" + entry + config.slice(close), "utf-8");
	return { id: albumId, existed: false };
}

async function publish(message) {
	const status = await git(["status", "--porcelain"]);
	if (!status.stdout) return { ok: true, changed: false, log: "没有需要提交的改动" };

	await git(["add", "-A"]);
	const commit = await git(["commit", "-m", message || `chore(content): 管理后台更新 ${stamp()}`]);
	if (commit.code !== 0) {
		return { ok: false, changed: true, log: `${commit.stdout}\n${commit.stderr}` };
	}
	const push = await git(["push"]);
	return {
		ok: push.code === 0,
		changed: true,
		log: [commit.stdout, push.stdout, push.stderr].filter(Boolean).join("\n"),
	};
}

/* ------------------------------------------------------------------ */
/* 路由                                                                */
/* ------------------------------------------------------------------ */

async function handleApi(req, res, url) {
	const p = url.pathname;

	if (p === "/api/overview" && req.method === "GET") {
		return sendJson(res, 200, await getOverview());
	}
	if (p === "/api/moments" && req.method === "GET") {
		return sendJson(res, 200, await getMoments());
	}
	if (p === "/api/moments" && req.method === "POST") {
		const body = JSON.parse((await readBody(req)).toString("utf-8"));
		const file = await createMoment(body);
		return sendJson(res, 200, { ok: true, file });
	}
	if (p === "/api/moment" && req.method === "DELETE") {
		const file = url.searchParams.get("file") || "";
		if (!/^[\w\u4e00-\u9fa5.-]+\.md$/.test(file)) throw new Error("非法文件名");
		await fsp.unlink(path.join(DYNAMIC_DIR, file));
		return sendJson(res, 200, { ok: true });
	}
	if (p === "/api/posts" && req.method === "GET") {
		return sendJson(res, 200, await getPosts());
	}
	if (p === "/api/post" && req.method === "GET") {
		const file = url.searchParams.get("file") || "";
		if (!/^[\w\u4e00-\u9fa5./-]+\.mdx?$/.test(file)) throw new Error("非法文件名");
		const raw = await fsp.readFile(path.join(POSTS_DIR, file), "utf-8");
		const { data, body } = parseFrontmatter(raw);
		return sendJson(res, 200, { file, data, body });
	}
	if (p === "/api/post" && req.method === "PUT") {
		const body = JSON.parse((await readBody(req)).toString("utf-8"));
		const file = String(body.file || "");
		if (!/^[\w\u4e00-\u9fa5./-]+\.mdx?$/.test(file)) throw new Error("非法文件名");
		const fm = buildFrontmatter({
			title: body.title ?? "",
			published: body.published || today(),
			...(body.draft ? { draft: true } : {}),
			description: body.description ?? "",
			...(body.image ? { image: body.image } : {}),
			tags: Array.isArray(body.tags) ? body.tags : [],
			...(body.category ? { category: body.category } : {}),
		});
		await fsp.writeFile(path.join(POSTS_DIR, file), `${fm}\n${body.body ?? ""}\n`, "utf-8");
		return sendJson(res, 200, { ok: true });
	}
	if (p === "/api/post" && req.method === "DELETE") {
		const file = url.searchParams.get("file") || "";
		if (!/^[\w\u4e00-\u9fa5./-]+\.mdx?$/.test(file)) throw new Error("非法文件名");
		await fsp.unlink(path.join(POSTS_DIR, file));
		return sendJson(res, 200, { ok: true });
	}
	if (p === "/api/albums" && req.method === "GET") {
		return sendJson(res, 200, await getAlbums());
	}
	if (p === "/api/albums" && req.method === "POST") {
		const body = JSON.parse((await readBody(req)).toString("utf-8"));
		return sendJson(res, 200, await createAlbum(body));
	}
	if (p === "/api/album/photos" && req.method === "GET") {
		const album = url.searchParams.get("album") || "";
		if (!album) throw new Error("缺少 album 参数");
		const dir = path.join(GALLERY_DIR, album);
		const files = await listFiles(dir, IMAGE_EXT);
		return sendJson(
			res,
			200,
			files.sort().map((f) => ({ file: f, url: `/gallery/${album}/${f}` })),
		);
	}
	if (p === "/api/upload" && req.method === "POST") {
		const body = JSON.parse((await readBody(req)).toString("utf-8"));
		const src = await saveUpload(body);
		return sendJson(res, 200, { ok: true, url: src });
	}
	if (p === "/api/photo" && req.method === "DELETE") {
		const album = url.searchParams.get("album") || "";
		const file = url.searchParams.get("file") || "";
		if (!/^[\w\-. ]+$/.test(album) || !/^[\w\-. ]+$/.test(file)) throw new Error("非法参数");
		await fsp.unlink(path.join(GALLERY_DIR, album, file));
		return sendJson(res, 200, { ok: true });
	}
	if (p === "/api/publish" && req.method === "POST") {
		const body = JSON.parse((await readBody(req)).toString("utf-8"));
		return sendJson(res, 200, await publish(body.message));
	}
	return sendJson(res, 404, { error: "接口不存在" });
}

async function serveStatic(req, res, url) {
	let rel = decodeURIComponent(url.pathname);
	if (rel === "/" || rel === "") rel = "/index.html";

	let file = path.join(PUBLIC_DIR, rel);
	if (file.startsWith(PUBLIC_DIR) === false) return sendText(res, 403, "Forbidden");

	let data = await fsp.readFile(file).catch(() => null);

	// 管理界面里要预览相册/说说图片，回落到仓库的 public/
	if (!data) {
		file = path.join(ROOT, "public", rel);
		if (file.startsWith(path.join(ROOT, "public"))) {
			data = await fsp.readFile(file).catch(() => null);
		}
	}
	if (!data) return sendText(res, 404, "Not Found");

	res.writeHead(200, {
		"Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
		"Cache-Control": "no-store",
	});
	res.end(data);
}

const server = http.createServer(async (req, res) => {
	const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
	try {
		if (url.pathname.startsWith("/api/")) {
			await handleApi(req, res, url);
		} else {
			await serveStatic(req, res, url);
		}
	} catch (err) {
		console.error("[admin]", err);
		sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
	}
});

server.listen(PORT, HOST, () => {
	console.log(`\n  Firefly 管理后台  http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}\n`);
	console.log(`  仓库目录: ${ROOT}`);
	console.log("  按 Ctrl+C 退出\n");
});
