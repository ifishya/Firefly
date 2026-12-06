const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const esc = (s) =>
	String(s ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");

// 说说里常见的 ![](url) 直接渲染成图片，别的保持纯文本
const renderText = (text) =>
	esc(text)
		.replace(
			/!\[[^\]]*\]\(([^)\s]+)\)/g,
			(_, url) => `<img class="inline-img" src="${url}" alt="" loading="lazy" />`,
		)
		.replace(/\n/g, "<br />");

async function api(path, opts = {}) {
	const res = await fetch(path, {
		headers: { "Content-Type": "application/json" },
		...opts,
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
	return data;
}

let toastTimer;
function toast(msg, isError = false) {
	const el = $("#toast");
	el.textContent = msg;
	el.classList.toggle("error", isError);
	el.classList.add("show");
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

const fmtBytes = (n) => {
	if (!n) return "0 B";
	const u = ["B", "KB", "MB", "GB"];
	let i = 0;
	while (n >= 1024 && i < u.length - 1) {
		n /= 1024;
		i++;
	}
	return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${u[i]}`;
};

/* ---------------- 导航 ---------------- */

const loaders = {
	dashboard: loadDashboard,
	moments: loadMoments,
	posts: loadPosts,
	albums: loadAlbums,
	publish: loadPublish,
};

$$(".nav-item").forEach((btn) => {
	btn.addEventListener("click", () => {
		$$(".nav-item").forEach((b) => b.classList.toggle("active", b === btn));
		const pane = btn.dataset.pane;
		$$(".pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${pane}`));
		loaders[pane]?.();
	});
});

/* ---------------- 看板 ---------------- */

async function loadDashboard() {
	try {
		const d = await api("/api/overview");
		$("#stats").innerHTML = [
			["文章", d.counts.posts],
			["说说", d.counts.moments],
			["相册", d.counts.albums],
			["照片", d.counts.photos],
		]
			.map(
				([label, num]) =>
					`<div class="stat"><div class="num">${num}</div><div class="label">${label}</div></div>`,
			)
			.join("");

		$("#git-info").innerHTML = `
			<dt>分支</dt><dd>${esc(d.git.branch || "-")}</dd>
			<dt>最近提交</dt><dd>${esc(d.git.lastCommit || "（还没有提交）")}</dd>
			<dt>未提交</dt><dd>${d.git.changed} 个文件</dd>
			<dt>图库占用</dt><dd>${fmtBytes(d.storage.galleryBytes)}</dd>
			<dt>文章配图</dt><dd>${fmtBytes(d.storage.assetBytes)}</dd>
		`;

		$("#changes").innerHTML = d.git.changes.length
			? d.git.changes.map((line) => `<div>${esc(line)}</div>`).join("")
			: `<div class="hint">工作区干净，没有待提交的改动</div>`;
	} catch (err) {
		toast(err.message, true);
	}
}

/* ---------------- 说说 ---------------- */

async function loadMoments() {
	try {
		const items = await api("/api/moments");
		$("#moments-list").innerHTML = items.length
			? items
					.map(
						(m) => `
				<div class="row">
					<div class="row-main">
						<div class="row-text">${renderText(m.text)}</div>
						<div class="meta">
							<span>${esc(m.published)}</span>
							${m.location ? `<span>📍 ${esc(m.location)}</span>` : ""}
							${m.pinned ? `<span class="tag">置顶</span>` : ""}
						</div>
					</div>
					<div class="actions">
						<button class="ghost" data-del-moment="${esc(m.file)}">删除</button>
					</div>
				</div>`,
					)
					.join("")
			: `<div class="hint">还没有说说</div>`;

		$$("[data-del-moment]").forEach((b) =>
			b.addEventListener("click", async () => {
				if (!confirm("删除这条说说？")) return;
				try {
					await api(`/api/moment?file=${encodeURIComponent(b.dataset.delMoment)}`, {
						method: "DELETE",
					});
					toast("已删除");
					loadMoments();
				} catch (err) {
					toast(err.message, true);
				}
			}),
		);
	} catch (err) {
		toast(err.message, true);
	}
}

$("#moment-submit").addEventListener("click", async () => {
	const text = $("#moment-text").value.trim();
	if (!text) return toast("说点什么吧", true);
	try {
		await api("/api/moments", {
			method: "POST",
			body: JSON.stringify({
				text,
				location: $("#moment-location").value.trim(),
				pinned: $("#moment-pinned").checked,
			}),
		});
		$("#moment-text").value = "";
		$("#moment-location").value = "";
		$("#moment-pinned").checked = false;
		toast("说说已保存");
		loadMoments();
	} catch (err) {
		toast(err.message, true);
	}
});

$("#moment-image").addEventListener("change", async (e) => {
	const file = e.target.files?.[0];
	if (!file) return;
	try {
		const data = await fileToBase64(file);
		const { url } = await api("/api/upload", {
			method: "POST",
			body: JSON.stringify({ kind: "moment", filename: file.name, data }),
		});
		const ta = $("#moment-text");
		ta.value = `${ta.value}${ta.value ? "\n\n" : ""}![](${url})`;
		toast("图片已插入");
	} catch (err) {
		toast(err.message, true);
	}
	e.target.value = "";
});

/* ---------------- 文章 ---------------- */

let currentPost = null;

async function loadPosts() {
	try {
		const posts = await api("/api/posts");
		$("#posts-list").innerHTML = posts.length
			? posts
					.map(
						(p) => `
				<div class="row">
					<div class="row-main">
						<div class="row-title">${esc(p.title)}</div>
						<div class="meta">
							<span>${esc(p.published)}</span>
							${p.category ? `<span>${esc(p.category)}</span>` : ""}
							<span>${p.words} 字</span>
							${p.draft ? `<span class="tag">草稿</span>` : ""}
							<span class="tag">${esc(p.file)}</span>
						</div>
					</div>
					<div class="actions">
						<button data-edit-post="${esc(p.file)}">编辑</button>
					</div>
				</div>`,
					)
					.join("")
			: `<div class="hint">还没有文章</div>`;

		$$("[data-edit-post]").forEach((b) =>
			b.addEventListener("click", () => openPost(b.dataset.editPost)),
		);
	} catch (err) {
		toast(err.message, true);
	}
}

async function openPost(file) {
	try {
		const p = await api(`/api/post?file=${encodeURIComponent(file)}`);
		currentPost = p;
		$("#post-editor").classList.remove("hidden");
		$("#editor-file").textContent = p.file;
		$("#edit-title").value = p.data.title ?? "";
		$("#edit-date").value = String(p.data.published ?? "").slice(0, 10);
		$("#edit-category").value = p.data.category ?? "";
		$("#edit-tags").value = Array.isArray(p.data.tags) ? p.data.tags.join(", ") : "";
		$("#edit-description").value = p.data.description ?? "";
		$("#edit-body").value = p.body;
		$("#edit-draft").checked = p.data.draft === true;
		$("#post-editor").scrollIntoView({ behavior: "smooth", block: "start" });
	} catch (err) {
		toast(err.message, true);
	}
}

$("#editor-close").addEventListener("click", () => {
	$("#post-editor").classList.add("hidden");
	currentPost = null;
});

$("#editor-save").addEventListener("click", async () => {
	if (!currentPost) return;
	try {
		await api("/api/post", {
			method: "PUT",
			body: JSON.stringify({
				file: currentPost.file,
				title: $("#edit-title").value,
				published: $("#edit-date").value,
				category: $("#edit-category").value,
				tags: $("#edit-tags").value
					.split(",")
					.map((s) => s.trim())
					.filter(Boolean),
				description: $("#edit-description").value,
				body: $("#edit-body").value,
				draft: $("#edit-draft").checked,
			}),
		});
		toast("已保存");
		loadPosts();
	} catch (err) {
		toast(err.message, true);
	}
});

$("#editor-delete").addEventListener("click", async () => {
	if (!currentPost || !confirm(`删除文章 ${currentPost.file}？`)) return;
	try {
		await api(`/api/post?file=${encodeURIComponent(currentPost.file)}`, { method: "DELETE" });
		$("#post-editor").classList.add("hidden");
		toast("已删除");
		loadPosts();
	} catch (err) {
		toast(err.message, true);
	}
});

/* ---------------- 相册 ---------------- */

let currentAlbum = null;

async function loadAlbums() {
	try {
		const albums = await api("/api/albums");
		$("#albums-list").innerHTML = albums.length
			? albums
					.map(
						(a) => `
				<div class="album ${currentAlbum === a.id ? "selected" : ""}" data-album="${esc(a.id)}">
					<div class="album-cover" style="${a.cover ? `background-image:url('${esc(a.cover)}')` : ""}">
						${a.cover ? "" : "空相册"}
					</div>
					<div class="album-info">
						<div class="album-name">${esc(a.name)}</div>
						<div class="meta"><span>${a.count} 张</span><span>${esc(a.id)}</span></div>
					</div>
				</div>`,
					)
					.join("")
			: `<div class="hint">还没有相册，先在上面新建一个</div>`;

		$$("[data-album]").forEach((el) =>
			el.addEventListener("click", () => openAlbum(el.dataset.album)),
		);
	} catch (err) {
		toast(err.message, true);
	}
}

async function openAlbum(id) {
	currentAlbum = id;
	$$("[data-album]").forEach((el) => el.classList.toggle("selected", el.dataset.album === id));
	$("#album-panel").classList.remove("hidden");
	$("#album-title").textContent = id;
	try {
		const photos = await api(`/api/album/photos?album=${encodeURIComponent(id)}`);
		$("#album-photos").innerHTML = photos.length
			? photos
					.map(
						(p) => `
				<div class="photo">
					<img src="${esc(p.url)}" alt="${esc(p.file)}" loading="lazy" />
					<button class="ghost" data-del-photo="${esc(p.file)}" data-album="${esc(id)}">×</button>
				</div>`,
					)
					.join("")
			: `<div class="hint">这个相册还是空的</div>`;

		$$("[data-del-photo]").forEach((b) =>
			b.addEventListener("click", async (e) => {
				e.stopPropagation();
				if (!confirm("删除这张照片？")) return;
				try {
					await api(
						`/api/photo?album=${encodeURIComponent(b.dataset.album)}&file=${encodeURIComponent(b.dataset.delPhoto)}`,
						{ method: "DELETE" },
					);
					toast("已删除");
					openAlbum(id);
					loadAlbums();
				} catch (err) {
					toast(err.message, true);
				}
			}),
		);
	} catch (err) {
		toast(err.message, true);
	}
}

$("#album-upload").addEventListener("change", async (e) => {
	const files = [...(e.target.files || [])];
	if (!files.length || !currentAlbum) return;
	let ok = 0;
	for (const file of files) {
		try {
			const data = await fileToBase64(file);
			await api("/api/upload", {
				method: "POST",
				body: JSON.stringify({ kind: "album", album: currentAlbum, filename: file.name, data }),
			});
			ok++;
		} catch (err) {
			toast(`${file.name}: ${err.message}`, true);
		}
	}
	e.target.value = "";
	if (ok) toast(`上传 ${ok} 张`);
	openAlbum(currentAlbum);
	loadAlbums();
});

$("#album-create").addEventListener("click", async () => {
	const name = $("#album-name").value.trim();
	if (!name) return toast("先填相册名称", true);
	try {
		const r = await api("/api/albums", {
			method: "POST",
			body: JSON.stringify({
				name,
				id: $("#album-id").value.trim(),
				date: $("#album-date").value.trim(),
			}),
		});
		$("#album-name").value = "";
		$("#album-id").value = "";
		$("#album-date").value = "";
		toast(r.existed ? "相册已存在" : "相册已创建");
		loadAlbums();
		openAlbum(r.id);
	} catch (err) {
		toast(err.message, true);
	}
});

/* ---------------- 发布 ---------------- */

async function loadPublish() {
	try {
		const d = await api("/api/overview");
		$("#publish-changes").innerHTML = d.git.changes.length
			? d.git.changes
					.map((line) => {
						const cls = line.startsWith("??") || line.includes("A ") ? "add" : "";
						const del = line.includes("D ") ? "del" : "";
						return `<div class="${cls || del}">${esc(line)}</div>`;
					})
					.join("")
			: `<div class="hint">没有待提交的改动</div>`;
	} catch (err) {
		toast(err.message, true);
	}
}

$("#publish-btn").addEventListener("click", async () => {
	const btn = $("#publish-btn");
	btn.disabled = true;
	btn.textContent = "提交中…";
	const log = $("#publish-log");
	log.classList.remove("hidden");
	log.textContent = "运行中…";
	try {
		const r = await api("/api/publish", {
			method: "POST",
			body: JSON.stringify({ message: $("#publish-message").value.trim() }),
		});
		log.textContent = r.log || (r.ok ? "完成" : "失败");
		toast(r.ok ? (r.changed ? "已推送" : "没有改动") : "提交或推送失败", !r.ok);
		loadPublish();
	} catch (err) {
		log.textContent = err.message;
		toast(err.message, true);
	} finally {
		btn.disabled = false;
		btn.textContent = "提交并推送";
	}
});

/* ---------------- 工具 ---------------- */

function fileToBase64(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(new Error("读取文件失败"));
		reader.readAsDataURL(file);
	});
}

["refresh-dashboard", "refresh-moments", "refresh-posts", "refresh-albums", "refresh-publish"].forEach(
	(id) => {
		$(`#${id}`)?.addEventListener("click", () => {
			const map = {
				"refresh-dashboard": loadDashboard,
				"refresh-moments": loadMoments,
				"refresh-posts": loadPosts,
				"refresh-albums": loadAlbums,
				"refresh-publish": loadPublish,
			};
			map[id]();
		});
	},
);

loadDashboard();
