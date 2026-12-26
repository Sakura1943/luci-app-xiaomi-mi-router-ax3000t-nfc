# AGENTS.md

本文件是本仓库所有 AI Agent 的工作约束。开始工作前请先阅读：

1. `AGENTS.md`（本文件）
2. `MEMORY.md`（长期记忆：硬件事实、协议约定、踩坑）
3. `HANDOFF.md`（当前状态与操作命令）
4. `CHANGELOGS.md`（变更日志）

---

## 1. 项目身份

| 项 | 值 |
|---|---|
| 产品名称 | luci-app-xiaomi-mi-router-ax3000t-nfc |
| 作用 | OpenWrt LuCI 插件，管理小米 AX3000T（MTK / Filogic）内置 NT082C NFC 标签的内容 |
| 语言 | POSIX Shell（`/usr/sbin/nfc`、init 脚本）+ JavaScript（LuCI 24.10 页面）+ Python（本地打包脚本） |
| 目标系统 | OpenWrt 24.10.x（LuCI 24.10 / JS 版视图），架构 `all`（依赖目标机 `i2c-tools`） |
| 依赖 | `i2c-tools`（含 `libi2c`）、`luci-base` |
| 文档语言 | 中文（README.md 为英文摘要） |

---

## 2. 语言约束

- 思考、推理、计划、总结、回复用户一律使用中文。
- 代码标识符、配置项、API 字段、包名保持英文；注释与文档使用中文。
- 面向使用者的页面文案（标题、说明、提示、状态文本）使用自然中文，不写调试口吻。

---

## 3. 硬件安全红线（必须遵守）

硬件：Fudan FM11NT08x 系列双接口 NFC Forum Type 2 标签（`nt082c`），I2C 地址 `0x57`，总线 `i2c-0`（`i2c-mt65xx`），NDEF 数据区 `0x0010–0x0377`（872 字节）。

1. **永远只写 NDEF 数据区** `0x0010–0x0377` 内、4 字节对齐的数据块（`w6@0x57 hi lo b0 b1 b2 b3`）。`0x000–0x00F`（UID/锁位/能力容器）与 `0x378–0x3FF`（芯片配置区）绝对不写；锁位是一次性可编程位，误写可能把标签永久锁死。
2. **写入前必须 `open_tag` 校验**：找到 `*-0057/name == nt082c` 的总线，读取 16 字节头，要求第 1 字节 `0x1d`、第 13–15 字节 `0xe1 0x10 0x6d`，不符立即中止，不碰标签。
3. **更新顺序**：先写首块为空消息 `0x03 0x00 0xfe 0x00`，再写其余变化的块，最后写新的首块（TLV 长度），写完读回校验；只写有差异的块。
4. **读**尽量一次 transfer 完成（`w2@0x57 hi lo rN`）；远离地址 0 的读若出现头行则视为掉地址重试。
5. 读写命令失败时不要输出/记录包含 Wi-Fi 密码的参数；日志只记录总线、地址、状态码。
6. 首次接触某台真机的标签前，先 `nfc dump` 备份（备份只保存在路由器上、权限 600，不入库、不提交）。
7. 文档、脚本、提交记录中不得出现任何具体路由器的地址、账号、密码、SSID、密钥等私有信息。

---

## 4. 代码约定

- `/usr/sbin/nfc`：POSIX sh / busybox ash；只用路由器已有工具（`i2ctransfer`、`hexdump`、`awk`、`flock`、`logger`、`sleep`）。`sleep` 不支持小数。
- 标签内容模式：`off` / `clear` / `wifi` / `custom` / `uri` / `text`，由 `/etc/config/nfc` 的 `main` 节驱动。
- `iface` 的「自动选择」使用显式值 `auto`（脚本同时兼容旧空值/未设置），不要再用空字符串当枚举值。
- LuCI 页面：
  - `data/www/luci-static/resources/view/nfc.js`，`'require view/form/uci/fs/poll/ui'`；
  - **踩坑**：`form.ListValue` 某项若用空字符串作为合法值，不能设 `rmempty = false`，否则保存报「选项不能为空」。统一用非空哨兵值（如 `auto`）。
  - 自定义 `TypedSection.render` 不会自动套 `.cbi-section-node` 的内边距，需自己加 `padding: 0 16px 16px` 及状态框、按钮间距的样式。
  - 调用 `/usr/sbin/nfc` 用 `fs.exec`，ACL 必须在 `data/usr/share/rpcd/acl.d/luci-app-xiaomi-mi-router-ax3000t-nfc.json` 的 `read.file` 里列出 `"/usr/sbin/nfc": ["exec"]`，并给 `uci` 读 `nfc`、`wireless` 与写 `nfc` 权限。
- 菜单：`data/usr/share/luci/menu.d/luci-app-xiaomi-mi-router-ax3000t-nfc.json`，挂 `admin/services/nfc`，标题「NFC 标签」，依赖 ACL `luci-app-xiaomi-mi-router-ax3000t-nfc` 与 `uci: {nfc: true}`。
- init 脚本：`START=99`、`USE_PROCD=1`，启动/重载都在后台执行 `/usr/sbin/nfc update`；触发器 `procd_add_reload_trigger wireless nfc`。
- 打包：`python build_ipk.py` 生成 OpenWrt 24.10 gzip ipk（`./debian-binary` + `./control.tar.gz` + `./data.tar.gz` 外层 gzip tar），输出 `dist/`（已 gitignore）。

---

## 5. 文档与记忆

- 行为、配置项、页面、脚本接口变化必须同次更新 `README-zh.md`、`README.md`、`MEMORY.md`（长期结论）、`HANDOFF.md` 与 `CHANGELOGS.md`。
- `MEMORY.md` 只写长期有效事实（硬件、协议、踩坑、约定），不写本次任务流水账。
- 页面/脚本改动后，路由器上部署要清 LuCI 缓存（`rm -f /tmp/luci-indexcache.*; rm -rf /tmp/luci-modulecache/`）并提醒浏览器 `Ctrl+F5`。

---

## 4.1 文档齐全要求

- 项目必须始终保持 `AGENTS.md`、`MEMORY.md`、`HANDOFF.md`、`CHANGELOGS.md`、`README.md`、`README-zh.md` 六份文档可用；目标是**只靠这些文档就能在新会话或上下文压缩后继续工作**。
- `HANDOFF.md` 的 §0「新会话 / 压缩上下文后先看这里」必须保持在最前面，包含：当前版本/仓库/发布状态、剩余待办、常用命令入口。
- `MEMORY.md` 记录长期事实（硬件、协议、踩坑、GitHub/CI 约定、隐私约束）；`HANDOFF.md` 记录当前快照与待办；两者不要混写流水账。
- README 面向使用者：保留中英文切换入口（`English | 简体中文`），不写 CI/Release 内部说明。

## 5.1 发版与 CI/CD

- 工作流：`.github/workflows/ci.yml`。push/PR 检查语法并构建 ipk artifact；`v*` tag 校验版本后创建 GitHub Release 并上传 ipk。
- Release 说明取自 `CHANGELOGS.md` 中对应版本的二级标题小节（如 `## 1.0.0（2026-12-26）`），workflow 用 `awk` 提取；**没有对应条目时发布步骤失败**。
- 发版必须同步 `control/control` 的 `Version`（格式 `X.Y.Z-N`，tag 为 `vX.Y.Z`），并更新 `CHANGELOGS.md`、`HANDOFF.md`、README 等文档；禁止跳过 CI。
- 版本校验逻辑在 workflow 的 `Check tag matches package version` 步骤：去掉 `Version` 的 `-N` 后缀应与 tag 去掉 `v` 后一致。

## 6. 提交前自检

- `node --check data/www/luci-static/resources/view/nfc.js`
- 路由器上 `sh -n /usr/sbin/nfc`
- `python build_ipk.py` 能正常生成 ipk
- 设备验证：`nfc status` 正常；写入测试先 `clear` 再恢复所需内容，最后确认「标签内容与配置一致」
- `git diff` 复核：无调试残留、无密码/密钥/个人信息
- 禁止把 `.ipk`、`dist/`、临时脚本、路由器密码、Wi-Fi 密码/密钥写入仓库

---

## 7. 禁止事项

- 禁止在 `0x0010–0x0377` 之外写入任何字节。
- 禁止跳过 `open_tag` 头部校验直接写标签。
- 禁止在仓库、脚本、文档中记录路由器密码、Wi-Fi 密码、API Key/Secret。
- 禁止把本项目文件放进 `vpart` 仓库或改动 `vpart` 项目。
- 禁止只改代码不更新文档/CHANGELOGS。
- 禁止用空字符串作为 LuCI 下拉的合法枚举值再配 `rmempty = false`。
