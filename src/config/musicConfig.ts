import type { MusicPlayerConfig } from "../types/musicConfig";

// 音乐播放器配置
export const musicPlayerConfig: MusicPlayerConfig = {
	// 是否在导航栏显示音乐播放器入口
	showInNavbar: true,

	// 是否在侧边栏显示音乐播放器组件
	showInSidebar: true,

	// 使用方式："meting" 使用 Meting API，"local" 使用本地音乐列表
	mode: "local",

	// 默认音量 (0-1)
	volume: 0.7,

	// 播放模式：'list'=列表循环, 'one'=单曲循环, 'random'=随机播放
	playMode: "list",

	// 是否显启用歌词
	showLyrics: false,

	// 是否启用底部悬浮歌词（桌面端为三行歌词，移动端为一行歌词，播放时显示允许手动关闭，重新播放后会再次展示）
	showFloatingLyrics: true,

	// Meting API 配置
	meting: {
		// Meting API 地址
		// 默认使用官方 API，也可以使用自定义 API
		api: "https://api.i-meto.com/meting/api?server=:server&type=:type&id=:id&r=:r",
		// 音乐平台：netease=网易云音乐, tencent=QQ音乐, kugou=酷狗音乐, xiami=虾米音乐, baidu=百度音乐
		server: "netease",
		// 类型：song=单曲, playlist=歌单, album=专辑, search=搜索, artist=艺术家
		type: "playlist",
		// 歌单/专辑/单曲 ID 或搜索关键词
		id: "10046455237",
		// 认证 token（可选）
		auth: "",
		// 备用 API 配置（当主 API 失败时使用）
		fallbackApis: [
			"https://api.injahow.cn/meting/?server=:server&type=:type&id=:id",
			"https://api.moeyao.cn/meting/?server=:server&type=:type&id=:id",
		],
	},

	// 本地音乐配置（当 mode 为 'local' 时使用）
	// 1. 支持传入歌词文件的路径
	// lrc: "/assets/music/lrc/使一颗心免于哀伤-哼唱.lrc",
	// 2. 或者直接填入歌词字符串内容
	// lrc: "[00:00.00]歌词内容...",
	local: {
		playlist: [
			// ── Avril Lavigne ───────────────────────────────
			{
				name: "Complicated",
				artist: "Avril Lavigne",
				url: "/assets/music/avril/complicated.mp3",
				cover: "/assets/music/cover/avril.webp",
				lrc: "",
				category: "Avril Lavigne",
			},
			{
				name: "Girlfriend",
				artist: "Avril Lavigne",
				url: "/assets/music/avril/girlfriend.mp3",
				cover: "/assets/music/cover/avril.webp",
				lrc: "",
				category: "Avril Lavigne",
			},
			{
				name: "Innocence",
				artist: "Avril Lavigne",
				url: "/assets/music/avril/innocence.mp3",
				cover: "/assets/music/cover/avril.webp",
				lrc: "",
				category: "Avril Lavigne",
			},
			{
				name: "My Happy Ending",
				artist: "Avril Lavigne",
				url: "/assets/music/avril/my-happy-ending.mp3",
				cover: "/assets/music/cover/avril.webp",
				lrc: "",
				category: "Avril Lavigne",
			},
			{
				name: "When You're Gone",
				artist: "Avril Lavigne",
				url: "/assets/music/avril/when-youre-gone.mp3",
				cover: "/assets/music/cover/avril.webp",
				lrc: "",
				category: "Avril Lavigne",
			},
			{
				name: "Wish You Were Here",
				artist: "Avril Lavigne",
				url: "/assets/music/avril/wish-you-were-here.mp3",
				cover: "/assets/music/cover/avril.webp",
				lrc: "",
				category: "Avril Lavigne",
			},

			// ── Attack on Titan ─────────────────────────────
			{
				name: "悪魔の子",
				artist: "ヒグチアイ",
				url: "/assets/music/aot/akuma-no-ko.mp3",
				cover: "/assets/music/cover/aot.webp",
				lrc: "",
				category: "Attack on Titan",
			},
			{
				name: "Call of Silence",
				artist: "澤野弘之",
				url: "/assets/music/aot/call-of-silence.mp3",
				cover: "/assets/music/cover/aot.webp",
				lrc: "",
				category: "Attack on Titan",
			},
			{
				name: "Call Your Name",
				artist: "澤野弘之",
				url: "/assets/music/aot/call-your-name.mp3",
				cover: "/assets/music/cover/aot.webp",
				lrc: "",
				category: "Attack on Titan",
			},
			{
				name: "So Ist Es Immer",
				artist: "澤野弘之",
				url: "/assets/music/aot/so-ist-es-immer.mp3",
				cover: "/assets/music/cover/aot.webp",
				lrc: "",
				category: "Attack on Titan",
			},
			{
				name: "The Reluctant Heroes",
				artist: "澤野弘之",
				url: "/assets/music/aot/the-reluctant-heroes.mp3",
				cover: "/assets/music/cover/aot.webp",
				lrc: "",
				category: "Attack on Titan",
			},
			{
				name: "Under the Tree",
				artist: "澤野弘之",
				url: "/assets/music/aot/under-the-tree.mp3",
				cover: "/assets/music/cover/aot.webp",
				lrc: "",
				category: "Attack on Titan",
			},

			// ── 洛克王国 ─────────────────────────────────────
			{
				name: "信仰不曾随着岁月变迁",
				artist: "洛克王国",
				url: "/assets/music/rock-kingdom/xinyang-buzeng-suizhe-suiyue-bianqian.mp3",
				cover: "/assets/music/cover/rock-kingdom.webp",
				lrc: "",
				category: "洛克王国",
			},
			{
				name: "快乐洛克",
				artist: "洛克王国",
				url: "/assets/music/rock-kingdom/kuaile-luoke.mp3",
				cover: "/assets/music/cover/rock-kingdom.webp",
				lrc: "",
				category: "洛克王国",
			},
			{
				name: "月光祝福商店街",
				artist: "洛克王国",
				url: "/assets/music/rock-kingdom/yueguang-zhufu-shangdianjie.mp3",
				cover: "/assets/music/cover/rock-kingdom.webp",
				lrc: "",
				category: "洛克王国",
			},
			{
				name: "神宠传说",
				artist: "洛克王国",
				url: "/assets/music/rock-kingdom/shenchong-chuanshuo.mp3",
				cover: "/assets/music/cover/rock-kingdom.webp",
				lrc: "",
				category: "洛克王国",
			},
			{
				name: "魔法学院星辰高悬",
				artist: "洛克王国",
				url: "/assets/music/rock-kingdom/mofa-xueyuan-xingchen-gaoxuan.mp3",
				cover: "/assets/music/cover/rock-kingdom.webp",
				lrc: "",
				category: "洛克王国",
			},
		],
	},
};
