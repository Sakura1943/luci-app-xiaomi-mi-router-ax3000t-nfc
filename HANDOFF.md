# HANDOFF.md — 当前工作快照

> 更新日期：2026-12-26

## 0. 新会话 / 压缩上下文后先看这里

1. 先读 `AGENTS.md`（硬约束：只写 NDEF 区 `0x0010–0x0377`、校验标签头、文档不得写路由器私有信息、发版规则）→ `MEMORY.md`（硬件/协议/踩坑/GitHub 与 CI 约定）→ 本文件（当前状态与待办）→ `CHANGELOGS.md`（版本变更，Release 说明来源）。
2. 当前状态：`luci-app-xiaomi-mi-router-ax3000t-nfc` v1.0.0 已完成；本地 `C:\code\javascript\luci-app-xiaomi-mi-router-ax3000t-nfc` 与 GitHub `Sakura1943/luci-app-xiaomi-mi-router-ax3000t-nfc` 同步；仓库为单一干净初始提交（旧历史中曾误写路由器私有信息，已重写并强推 `main` 与 `v1.0.0` tag）；GitHub Release `v1.0.0` 已发布 ipk。
3. 剩余唯一待办：路由器上仍安装旧包名 `luci-app-nfc`，需要时迁移到新包名（命令见 §5；当前无 SSH 访问凭据，需用户在路由器上执行或另行提供）。
4. 常用入口：页面 `服务 → NFC 标签`；CLI `/usr/sbin/nfc status|update|clear|dump`；本地打包 `python build_ipk.py`；发版见 AGENTS §5.1 与 MEMORY §4.1。

## 1. 当前状态

- 版本：**v1.0.0**（`control/control`：`1.0.0-1`，tag 应为 `v1.0.0`）
- 仓库：已推送到 GitHub `Sakura1943/luci-app-xiaomi-mi-router-ax3000t-nfc`（`main` 为最新；`v1.0.0` tag 与 Release 已发布，CI 通过）
- CI/CD：`.github/workflows/ci.yml`——push/PR 检查语法并构建 ipk artifact；推送 `v*` tag 校验版本、从 `CHANGELOGS.md` 提取 `## X.Y.Z` 小节作为 Release 说明并创建 Release 上传 ipk
- 功能：已完成并在路由器（小米 AX3000T MTK，OpenWrt 24.10.1）上安装、实测通过
  - LuCI 菜单「服务 → NFC 标签」：状态查看、刷新、立即写入
  - 模式：关闭 / 清空标签 / 共享路由器无线网络（`iface=auto` 或具体 wifi-iface 节名）/ 自定义 Wi-Fi / 打开网址 / 显示文本
  - 初始化/无线或 nfc 配置变更时自动后台同步（procd trigger）
  - 写入只操作 NDEF 区 `0x0010–0x0377`，校验标签头，逐块比对、读回验证
- 项目/包名：`luci-app-xiaomi-mi-router-ax3000t-nfc`（按 OpenWrt 设备标识 `xiaomi_mi-router-ax3000t` 命名）
- 路由器上已安装 opkg 包：**旧包名** `luci-app-nfc` 1.0.0-1（改名后的新包尚未重装，见 §5）、`i2c-tools` 4.3-r3、`libi2c` 4.3-r3

## 2. 路由器当前状态

- `/etc/config/nfc`：`option mode 'wifi'`、`option iface 'auto'`
- NFC 标签当前内容：当前 5G Wi-Fi 的 WSC 记录（`nfc status` 显示「标签内容与配置一致」）
- 原厂标签内容已备份在路由器上（权限 600，不入库）；原厂残留的旧 Wi-Fi 密码已从标签清除
- 路由器登录凭据不入库；当前无法远程操作路由器，需要用户在路由器上执行或另行提供访问方式

## 3. 常用命令

本地（`C:\code\javascript\luci-app-xiaomi-mi-router-ax3000t-nfc`）：

```powershell
node --check data/www/luci-static/resources/view/nfc.js
python build_ipk.py
# 产物：dist/luci-app-xiaomi-mi-router-ax3000t-nfc_1.0.0-1_all.ipk
```

路由器上：

```sh
/usr/sbin/nfc status        # 查看当前标签内容及与配置是否一致
/usr/sbin/nfc dump          # 0x000-0x3ff 十六进制转储
/etc/init.d/nfc reload      # 后台按 /etc/config/nfc 更新标签
/etc/init.d/nfc enabled     # 开机自启状态
logread -e nfc              # 查看 nfc 日志
```

安装 ipk：

```sh
opkg install /tmp/luci-app-xiaomi-mi-router-ax3000t-nfc_1.0.0-1_all.ipk
```

更新单个文件后：

```sh
# nfc.js 更新后：清缓存、刷新 rpcd；浏览器 Ctrl+F5
rm -f /tmp/luci-indexcache.*; rm -rf /tmp/luci-modulecache; /etc/init.d/rpcd reload
# /usr/sbin/nfc 更新后：语法检查并重载
sh -n /usr/sbin/nfc && /etc/init.d/nfc reload
```

LuCI「保存并应用」流程（已实测）：`uci.set/delete` 暂存 → `uci.apply`（内部 commit + `reload_config`）→ procd `config.change` 触发 `/etc/init.d/nfc reload` → 后台 `nfc update`。`/var/run/config.md5` 基线首次 `reload_config` 只建立；手动测试可 `ubus call service event '{"type":"config.change","data":{"package":"nfc"}}'`。

## 4. 已验证 / 未验证

已验证：
- 读取原厂标签、清空、写入路由器 5G Wi-Fi（自动选择）/ 自定义 Wi-Fi / URI / 文本，`nfc status` 读回全部一致
- LuCI 登录后页面加载、ACL `file.exec` 调用 `/usr/sbin/nfc status`、菜单缓存含「NFC 标签」
- 通过 LuCI RPC 模拟「保存并应用」（`mode=wifi` 无 `iface`）成功写入当前 5G Wi-Fi
- `reload_config` 与 `ubus call service event config.change nfc` 均触发自动写入
- 原厂旧记录清理后 `_acme-challenge` 等无关记录未受影响（标签仅操作 NDEF 区）

未验证：
- 真机（Android）贴近标签自动连 Wi-Fi / 打开网址 / 显示文本尚未由用户实测（用户可自测）
- iOS 不支持 WSC 记录（系统限制）
- 纯 WPA3（`sae`）网络无法通过 NFC 自动连接（WSC 没有 SAE 认证类型、Android WSC 解析不识别 SAE；WPA2 与 `sae-mixed` 可连，按 WPA2 认证），属协议与 Android 侧限制，原厂同样按 WPA2-Personal 写入
- 路由器重启后的开机自动执行未专门重启验证（`/etc/rc.d/S99nfc` 已启用，逻辑与手动 `reload` 相同）

## 5. 阻塞与待办

- 已完成（发布）：GitHub 仓库已建，remote `ssh://git@ssh.github.com:443/Sakura1943/luci-app-xiaomi-mi-router-ax3000t-nfc.git`（本机到 `github.com:22` 被拒，走 `ssh.github.com:443`）；`main` 已推送，tag `v1.0.0` → Actions（main 与 tag 两次均 success）→ Release `v1.0.0` 已生成，说明取自 `CHANGELOGS.md` 的 `## 1.0.0` 小节，资产 `luci-app-xiaomi-mi-router-ax3000t-nfc_1.0.0-1_all.ipk`
- 后续发版流程：更新 `control/control` 的 `Version` 与 `CHANGELOGS.md` 的 `## X.Y.Z` 小节 → 推送 `main` → `git tag vX.Y.Z && git push origin vX.Y.Z`
- 发版前务必在 `CHANGELOGS.md` 写好对应版本 `## X.Y.Z` 小节（workflow 找不到会失败）
- 待办（路由器包名迁移，需新密码或用户自行执行）：备份 `/etc/config/nfc` → `opkg remove luci-app-nfc` → `opkg install /tmp/luci-app-xiaomi-mi-router-ax3000t-nfc_1.0.0-1_all.ipk`（Release 下载）→ 若配置丢失从备份恢复 → `/etc/init.d/nfc enable && /etc/init.d/nfc reload` → 确认 `nfc status` 一致、旧 `menu.d/luci-app-nfc.json` / `acl.d/luci-app-nfc.json` 已删除
- 可选改进：
- 为 `nfc.js` 增加 `po/` 或 lmo 翻译（目前页面直接中文）
- 增加 OpenWrt SDK `Makefile` 以便进官方/自建 feed
- 若在其他机型（高通版 AX3000T v2 等）使用，需重新确认 I2C 总线名、芯片名与 NDEF 区大小
- 如需支持自定义 NDEF 长记录（>240 字节），需实现 4 字节长度字段（当前 SR 单字节长度）
