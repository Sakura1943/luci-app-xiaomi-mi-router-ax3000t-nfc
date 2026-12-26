# CHANGELOGS — luci-app-xiaomi-mi-router-ax3000t-nfc

## 1.0.0（2026-12-26）

首个公开版本。项目/包名 `luci-app-xiaomi-mi-router-ax3000t-nfc`（按 OpenWrt 设备标识 `xiaomi_mi-router-ax3000t` 命名）。

新增：
- LuCI 页面「服务 → NFC 标签」（`/cgi-bin/luci/admin/services/nfc`）：
  - 查看当前标签内容（UID、Wi-Fi SSID / 安全方式 / 密码长度、网址、文本）以及配置是否与标签一致
  - 模式：关闭（不改动标签）、清空标签、共享路由器的无线网络、自定义 Wi-Fi、打开网址、显示文本
  - 「刷新状态」「立即写入」按钮，页面打开时每 10 秒自动刷新状态
- `/usr/sbin/nfc`（POSIX sh）：通过 `i2ctransfer` 读写小米 AX3000T（MTK）内置 NT082C NFC 标签
  - 支持 `status`、`update`、`clear`、`dump`
  - 只写入 NDEF 数据区 `0x0010–0x0377` 内 4 字节对齐的块；写入前校验 UID 厂商字节 `0x1d` 与能力容器 `e1 10 6d`
  - 只写有差异的块；更新期间先清空 TLV 长度、最后写新首块，写完读回验证
  - 共享路由器无线网络时 `iface=auto` 自动优先选择已启用的 5 GHz AP，其次 2.4 GHz
  - Wi-Fi 记录使用 WSC（`application/vnd.wfa.wsc`）；`sae`/`psk3`/`*-mixed` 按 WPA2-Personal 写入；不支持的加密方式会清空标签
  - 另支持 NDEF URI 记录与文本记录（最长 240 字节）
- `/etc/init.d/nfc`：开机以及 `wireless` / `nfc` 配置变更时后台执行 `nfc update`，修改 Wi-Fi 名称或密码后标签自动跟随
- 中文 LuCI 页面与中文状态输出；ACL 授权 `/usr/sbin/nfc` 执行及 `nfc`、`wireless` 配置读取
- 打包脚本 `build_ipk.py`：无需 OpenWrt SDK，生成 OpenWrt 24.10 使用的 gzip ipk（架构 `all`）
- 依赖 `i2c-tools`（含 `libi2c`）、`luci-base`
- GitHub Actions CI/CD（`.github/workflows/ci.yml`）：push / PR 运行语法检查并构建 ipk artifact；推送 `v*` tag 校验版本后，从本文件提取对应版本说明创建 GitHub Release 并上传 ipk
- 文档：`README-zh.md`、`README.md`、`AGENTS.md`、`MEMORY.md`、`HANDOFF.md`、`CHANGELOGS.md`，MIT `LICENSE`
  - `README.md` / `README-zh.md` 顶部提供中英文切换入口（`English | 简体中文`），README 不包含 CI/Release 内部说明
  - 文档不记录具体路由器的地址、账号、密码、SSID 等私有信息

修复（开发过程中发现）：
- 「当前标签」区块缺少内边距、按钮和状态文字贴边：增加内容区内边距、按钮间距、圆角状态信息框与提示块
- 「无线网络」选择「自动选择」保存时报「选项不能为空」：改为显式 `auto` 值（`option iface 'auto'`），不再用空字符串当枚举值

已验证：
- 在小米 AX3000T（OpenWrt 24.10.1）实机测试清空、共享路由器 5G Wi-Fi（自动选择）、自定义 Wi-Fi、网址、文本模式，`nfc status` 读回一致
- LuCI 保存并应用（RPC）与 `reload_config` 触发器均能自动写入标签
- LuCI 页面加载、菜单显示与 ACL 执行 `/usr/sbin/nfc status` 正常

说明与限制：
- NFC 标签是开放可读的：任何手机靠近都能读取，路由器断电后仍可读。这是 NFC 一碰连的固有特性（原厂固件同样把 Wi-Fi 密码写在标签上），不是插件限制；共享 Wi-Fi 建议使用访客网络，或不用时清空/关闭标签
- iOS 不处理 WSC 记录，贴近自动连 Wi-Fi 仅 Android 支持（系统限制）
- Wi-Fi 一碰连写入 WSC（`application/vnd.wfa.wsc`）记录，WSC 认证类型表没有 WPA3-SAE，Android 的 WSC 解析也不识别 SAE，因此纯 WPA3（`sae`）网络无法通过 NFC 自动连接（原厂固件同样把 WPA3 按 WPA2-Personal 写入）；WPA2 或 WPA2/WPA3 混合（`sae-mixed`）网络可正常连接（按 WPA2 认证）。这是 WSC 协议与 Android 侧限制，插件无法通过写入其他认证类型解决
- 仅适配小米 AX3000T（MediaTek / Filogic 版，NT082C）；其他机型未适配
