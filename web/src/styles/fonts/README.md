# 自托管字体：Noto Sans SC（OFL 1.1）

本目录是阶段 3 界面模块的静态字体落盘位置。`web/src/styles/tokens.css` 顶部以 `@font-face` 引用这里的 `woff2` 子集，并把 `'Noto Sans SC'` 放在 `--font-sans` 首位；离线可用，不引用任何外网 CDN。

## 来源与许可

| 项目 | 值 |
| --- | --- |
| 字体名 | Noto Sans SC（简体中文黑体 / sans-serif） |
| 来源包 | `@fontsource/noto-sans-sc@5.3.2`（npm，`https://registry.npmjs.org/@fontsource/noto-sans-sc/-/noto-sans-sc-5.3.2.tgz`） |
| 包内元数据 | `metadata.json`：family `Noto Sans SC`、version `v41`、license `OFL-1.1`、attribution `Google Inc.`、source `https://github.com/google/fonts` |
| 许可 | SIL Open Font License 1.1（OFL-1.1），许可全文见 [LICENSE](./LICENSE)（取自包内 `LICENSE`，未改动） |
| 上游 | Google Noto Fonts（Noto Sans SC），经 Fontsource 打包分发 |
| 引入依据 | 负责人 2026-12-23 结论 #84（黑体字族；静态字体文件须有明确许可后经 `@font-face` 自托管）；阶段 3 立项固化于 `docs/design/03-non-electrical-business.md` §3.9 |

取得方式（只读来源，不在仓库内安装依赖）：将 `@fontsource/noto-sans-sc@5.3.2` 用 `npm pack` 下载到仓库外或 `.plan/` 下的临时目录，解包后只复制下列 3 个 `files/noto-sans-sc-chinese-simplified-*-normal.woff2` 与包内 `LICENSE`；临时目录不入库。未复制其它字重、其它子集、包内 CSS 或依赖目录。

## 文件清单

| 文件 | 字重 | 字节数 | SHA-256 |
| --- | --- | --- | --- |
| `noto-sans-sc-chinese-simplified-400-normal.woff2` | 400（regular） | 1142552 | `95e3633b6a98f764ba3adfb54504a0cd4799328c009adf9081d6c1850f9c4c78` |
| `noto-sans-sc-chinese-simplified-500-normal.woff2` | 500（medium） | 1159128 | `885f52ca6a25fddde7641eaf9cf6d6fd9e8f1a454f99f77f0f1be1be0c6470a5` |
| `noto-sans-sc-chinese-simplified-700-normal.woff2` | 700（bold） | 1172244 | `e1df51edc00bce27b58044e829fb8ec6accc8a5daece475413de90d52818845c` |
| `LICENSE` | — | 4314 | `18aabf190848725e2576eefb5c29ba06aac1029d02132252a7f312eac2e50cf3` |

说明：

- 子集为 Fontsource 的 `chinese-simplified` 切分（未再加 `unicode-range` 切片）。实测该子集同时覆盖界面中的简体中文与拉丁字母/数字；等宽读数仍由 `--font-mono`（系统等宽栈）渲染。
- `tokens.css` 中三组 `@font-face` 的 `font-family` 均为 `'Noto Sans SC'`，`font-weight` 分别为 400 / 500 / 700，`font-style: normal`，`font-display: swap`；`src` 只为相对 `./fonts/...woff2`。
- 回退栈保留系统黑体：`'Noto Sans SC', 'Microsoft YaHei', 'Heiti SC', 'PingFang SC', 'Noto Sans CJK SC', 'SimHei', 'Segoe UI', system-ui, -apple-system, sans-serif`。令牌变量名未改，仅按 #84 完成占位 `@font-face` 的替换与 `--font-sans` 首位调整。
- 未复制、未引用阶段 2 样张里的 `FrameworkHei` 占位（样张已冻存，保持原样）。本目录字体只随 `web/src/styles/` 进入产品样式，不进入 `docs/design/mockups/`。
- 许可全文必须与本目录字体同批保留；再分发时遵循 OFL 1.1（不得单独出售字体，保留版权与许可声明）。

## 验证方式（本地）

- 无头 Chrome 打开 `http://127.0.0.1:4173/?state=welcome&theme=dark`，`document.fonts` 中 `Noto Sans SC` 的 400/500/700 三个 face 均为 `loaded`。
- 网络请求只出现 `http://127.0.0.1:4173/src/styles/fonts/noto-sans-sc-chinese-simplified-*.woff2`，无外网请求（Chrome 以 `--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"` 断掉外网解析后仍正常）。
- CDP `CSS.getPlatformFontsForNode` 对中文标题、正文与拉丁品牌文字的 `isCustomFont=true`，字体即 Noto Sans SC。

详细验证记录见 [web/src/ui/README.md](../../ui/README.md)。

---

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
