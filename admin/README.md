# 本地管理后台

给 Firefly 用的极简后台：写说说、传照片、改文章、看统计，最后一键提交推送。

不依赖数据库，也不依赖任何第三方服务 —— 它只是读写仓库里的 markdown 和图片，然后调用你本机的 git。

## 启动

```bash
pnpm admin
```

打开 <http://127.0.0.1:4322>。

可选环境变量：

| 变量 | 默认 | 说明 |
|---|---|---|
| `ADMIN_PORT` | `4322` | 端口 |
| `ADMIN_HOST` | `127.0.0.1` | 改成 `0.0.0.0` 后，同一 Wi-Fi 下的手机也能访问 |

```bash
# Windows PowerShell
$env:ADMIN_HOST="0.0.0.0"; pnpm admin
```

## 能做什么

- **看板** — 文章/说说/相册/照片数量、图库占用、git 分支与最近提交、待提交文件
- **说说** — 写一条（可带地点、置顶、图片），删一条；图片存到 `public/moments/`
- **文章** — 列表 + 编辑标题/日期/分类/标签/描述/正文（Markdown），可删
- **相册** — 新建相册（自动往 `galleryConfig.ts` 追加配置）、批量上传照片、删照片
- **发布** — 预览改动 → `git add -A && git commit && git push`

推送后 Cloudflare Pages 会自动构建，大约 1 分钟上线。

## 数据落在哪

| 操作 | 写入位置 |
|---|---|
| 说说 | `src/content/dynamic/YYYY-MM-DD-HHmmss.md` |
| 文章 | `src/content/posts/*.md` |
| 相册照片 | `public/gallery/<相册ID>/` |
| 说说图片 | `public/moments/` |
| 新建相册 | `src/config/galleryConfig.ts`（albums 数组） |

## 安全

服务只监听 `127.0.0.1`，没有登录态 —— 它的权限就等于你本机的 git 权限。不要把它暴露到公网；改成 `0.0.0.0` 时只建议在可信的家庭/宿舍 Wi-Fi 下临时使用。
