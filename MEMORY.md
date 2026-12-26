# MEMORY.md — 长期记忆

> 只记录跨任务仍然有效的硬件事实、协议约定、踩坑与长期决策。任务进度与验收写 `CHANGELOGS.md`。

## 1. 硬件与协议（实测）

| 项 | 定稿内容 |
|---|---|
| 目标路由器 | 小米 AX3000T 联发科版（MediaTek MT7981B，OpenWrt target `mediatek/filogic`，设备 profile `xiaomi_mi-router-ax3000t`，board_name `xiaomi,mi-router-ax3000t`，OpenWrt 24.10.1；固件镜像名 `openwrt-24.10.1-mediatek-filogic-xiaomi_mi-router-ax3000t[-ubootmod]-squashfs-sysupgrade.itb`） |
| NFC 芯片 | Fudan FM11NT08x 系列双接口 NFC Forum Type 2 标签；sysfs：`/sys/bus/i2c/devices/0-0057/name` = `nt082c`；总线 `i2c-0`（`i2c-mt65xx`），`/dev/i2c-0` 由内核内置 `i2c-dev` 提供，无需额外 kmod |
| 标签头部（实测） | 16 字节：`1d cd 74 2c 28 0b 00 10 33 b0 ff ff e1 10 6d 00`；UID 取字节 0,1,2,4,5,6,7（跳过 BCC0），第 1 字节 `0x1d`（复旦微），第 12–15 字节 CC = `e1 10 6d 00` → NDEF 数据区 872 字节（`0x0010–0x0377`），`0x378–0x3ff` 为芯片配置区 |
| I2C 读写 | 2 字节地址（大端）+ 数据。读：`i2ctransfer -y 0 w2@0x57 hi lo rN`（实测一次 `r872` 正常）。写：一次一个 4 字节对齐块 `i2ctransfer -y 0 w6@0x57 hi lo b0 b1 b2 b3`；写完芯片编程期间会 NACK，需要重试（脚本 `xfer` 最多 10 次，>2 次后每次 sleep 1）。路由器 busybox `sleep` 不支持小数 |
| 旧原厂数据 | OpenWrt 不写标签，标签保留原厂写入的旧 Wi-Fi 记录（实测为旧 SSID 的 WSC 记录，末尾还有 10 字节旧数据残留）；写入时脚本管理整个数据区（记录+终止符 0xfe+补零），可清掉残留 |
| 可用工具 | 路由器有 `hexdump`、`flock`、`logger`、`awk`；`od` 不存在；`i2ctransfer` 位于 `/usr/sbin/i2ctransfer`（`opkg install i2c-tools` 4.3-r3 + `libi2c`，手动装时需两个 ipk） |

## 2. 标签内容格式（NDEF）

| 模式 | 记录格式 |
|---|---|
| `clear` | TLV `0x03 0x00 0xfe`（NDEF 区其余补 0） |
| `wifi` / `custom` | `0x03 len` + NDEF MIME 记录 `0xd2 0x17 <plen> "application/vnd.wfa.wsc"` + WSC Credential（属性 `0x100e` 包裹：`0x1026` Network Index=1、`0x1045` SSID、`0x1003` Auth、`0x100f` Enc、`0x1027` Key、`0x1020` MAC=ff×6）+ 终止符 `0xfe`。Auth/Enc 映射：`none→0001/0001`、`psk2*/psk3*/sae*→0020`（WPA2-Personal）、`psk-mixed*→0022`、`psk*→0002`；加密 `AES(CCMP/GCMP)=0008`、`TKIP=0004`、`TKIP+AES=000c`；不支持 `owe`/`wep`/`dpp`/企业 `wpa*`（生成失败时清空标签） |
| `uri` | `0xd1 0x01 <len+1> 0x55 0x00 <url 字节>`（TNF=1 well-known, type 'U', prefix 0x00） |
| `text` | `0xd1 0x01 <len+3> 0x54 0x02 'z' 'h' <utf8 文本>`（type 'T'，语言 `zh`） |
| 长度限制 | 单字节 SR 长度：URI/文本 ≤240 字节；WSC 受 SSID 1–32 字节、密码 8–64 位约束；总数据区 872 字节 |

写入算法（`program`）：读整区 → `diff_blocks` 找差异块（want 不足处按 0 比较）→ 非首块变化时先把首块写成 `0x03 0x00 0xfe 0x00`，再写其它差异块，最后写新首块 → 读回比对，最多 3 轮。

## 3. LuCI / OpenWrt 踩坑

| 项 | 结论 |
|---|---|
| 下拉「自动」值 | LuCI 24.10 `form.ListValue` 用空字符串作值 + `rmempty=false` 会导致保存报错「选项不能为空」。必须用非空哨兵值（本项目用 `auto`），`rmempty=false` 才安全；脚本兼容旧空值/缺省 |
| 自定义区块内边距 | 自定义 `TypedSection.render` 不套 `.cbi-section-node`，内容会贴边；需自己包一层 `padding: 0 16px 16px`，并给按钮 `display:flex; gap:10px`、状态 `<pre>` 放在带边框背景的 div 里 |
| ACL 与 `fs.exec` | 页面 `fs.exec('/usr/sbin/nfc', [...])` 需要 ACL `read.file` 中 `"/usr/sbin/nfc": [ "exec" ]`，以及读 `uci: ["nfc","wireless"]`、写 `uci: ["nfc"]`；实测 `/ubus` 带 LuCI 登录 session 调用 `file.exec` 返回 stdout/stderr/code |
| 菜单 | `menu.d` 菜单依赖 `acl` 与 `uci: {nfc: true}`；`/etc/config/nfc` 存在才会显示。安装后清 `/tmp/luci-indexcache.*`、`/tmp/luci-modulecache/` 并 reload rpcd |
| 保存并应用 | LuCI 24.10 `uci.js`：`save()` 只做 `uci.set/delete/add` 暂存，`apply()` 调 ubus `uci.apply`（内部提交并运行 `reload_config`）。rpcd 里 `uci.commit` 直接调可能 Access denied，不要手动模拟 commit；保存+应用实测会触发 `config.change` → `reload_service` → `nfc update` |
| procd 触发器 | `/etc/init.d/nfc` 用 `USE_PROCD=1` + `reload_service` 后台跑 `/usr/sbin/nfc update &`，`service_triggers` 注册 `procd_add_reload_trigger wireless nfc`。`/var/run/config.md5` 基线首次 `reload_config` 只建立，之后改动才会发事件；`ubus call service event '{"type":"config.change","data":{"package":"nfc"}}'` 可手动触发（实测有效） |
| 安装包格式 | OpenWrt 24.10 ipk = 外层 gzip tar，内含 `./debian-binary`（`2.0\n`）、`./control.tar.gz`、`./data.tar.gz`（control/data 里文件带 `./` 前缀）；`build_ipk.py` 已实现 |
| uci-defaults | 文件需与包同名（`/etc/uci-defaults/luci-app-xiaomi-mi-router-ax3000t-nfc`）才会在安装时运行并被删除；里面启用 `/etc/init.d/nfc enable`、清 LuCI 缓存、`/etc/init.d/rpcd restart` |
| 页面缓存 | 更新 `nfc.js` 后浏览器需 `Ctrl+F5`；路由器侧清 `/tmp/luci-indexcache.*` 与 `/tmp/luci-modulecache/` 并 reload rpcd |

## 4. 本地环境与部署

| 项 | 值 |
|---|---|
| 仓库位置 | `C:\code\javascript\luci-app-xiaomi-mi-router-ax3000t-nfc`（与 vpart 同级，独立仓库，分支 `main`） |
| 构建命令 | `python build_ipk.py`（Windows 用 `python`），产物 `dist/luci-app-xiaomi-mi-router-ax3000t-nfc_1.0.0-1_all.ipk`（`dist/` 已 gitignore） |
| 语法检查 | `node --check data/www/luci-static/resources/view/nfc.js`；路由器上 `sh -n /usr/sbin/nfc` |
| 路由器系统 | OpenWrt 24.10.1（具体地址、账号与密码不记录在仓库或文档中） |
| 路由器已装依赖 | `i2c-tools` 4.3-r3、`libi2c` 4.3-r3（`opkg install` 即可，路由器可直连 downloads.openwrt.org） |
| 路由器文件 | `/usr/sbin/nfc`、`/etc/init.d/nfc`、`/etc/config/nfc`、`/www/luci-static/resources/view/nfc.js`、`/usr/share/luci/menu.d/luci-app-xiaomi-mi-router-ax3000t-nfc.json`、`/usr/share/rpcd/acl.d/luci-app-xiaomi-mi-router-ax3000t-nfc.json`；原厂 dump 备份只保存在路由器上（权限 600，不入库） |
| 当前配置（2026-12-26） | `/etc/config/nfc`：`mode 'wifi'`、`iface 'auto'`；标签持有当前 5G Wi-Fi 记录 |
| 手工覆盖单个文件 | 直接上传 `nfc.js`（644）或 `/usr/sbin/nfc`（755）后：清缓存、`/etc/init.d/rpcd reload`（JS），或 `/etc/init.d/nfc reload` / `/usr/sbin/nfc update`（脚本） |

## 4.1 GitHub 与 CI/CD

| 项 | 值 |
|---|---|
| GitHub 账号 | `Sakura1943`（用户口头写 Sakura943，SSH 认证返回实际用户名为 Sakura1943） |
| 仓库 | `Sakura1943/luci-app-xiaomi-mi-router-ax3000t-nfc`，分支 `main` |
| SSH 访问 | 本机到 `github.com:22` 连接被拒；必须走 `ssh.github.com:443`，remote 用 `ssh://git@ssh.github.com:443/Sakura1943/luci-app-xiaomi-mi-router-ax3000t-nfc.git`。SSH 密钥 `~/.ssh/id_rsa` 已配置 |
| 建仓能力 | 本机无 `gh` CLI、无 GitHub token；创建空仓库需用户在网页操作，之后可直接 SSH push |
| CI/CD | `.github/workflows/ci.yml`：push/PR 做语法检查 + `python build_ipk.py` + 上传 artifact；push `v*` tag 校验版本后，从 `CHANGELOGS.md` 提取对应 `## X.Y.Z` 小节写入 `release-notes.md`（找不到则失败；**不追加额外指引文字**），上传 `dist/*.ipk`；Release 已存在时用 `gh release edit` + `gh release upload --clobber` 幂等更新（强推 tag 也能成功） |
| 发版约定 | `control/control` 的 `Version` 为 `X.Y.Z-N`，tag 为 `vX.Y.Z`（去掉 `-N` 后匹配）；先推 main 再推 tag |
| 历史与隐私 | 仓库只保留单一干净初始提交；**任何提交、文档、脚本都不得写入路由器地址、账号、密码、SSID、备份路径等私有信息**。如需改写历史：本地 orphan 重做单提交 → `git push --force origin main` → 重建 tag 并 `git push --force origin refs/tags/vX.Y.Z`（workflow 会幂等更新 Release）；强推后本地 `git ls-remote` 核对 refs |

## 5. 限制与未验证

- NFC 标签开放可读（任何手机贴近可读，路由器断电也可读）是 NFC 一碰连的固有特性（原厂同样把密码写在标签上），不是插件故障；共享 Wi-Fi 建议用访客网络或清空/关闭标签。
- WSC 认证类型表没有 WPA3-SAE，Android 的 WSC 解析也不识别 SAE：纯 WPA3（`sae`）网络无法通过 NFC 自动连接（原厂同样按 WPA2-Personal 写入）；WPA2 与 WPA2/WPA3 混合（`sae-mixed`）可正常连接（按 WPA2 认证）。插件无法通过写其他认证类型解决，不要在文档里写成插件缺陷。
- iOS 不处理 WSC 记录（只对 Android 自动连 Wi-Fi 有效）；URI/文本记录已通过 `nfc status` 读回验证，尚未用真机贴近验证。
- 只针对 AX3000T（MTK）；其他机型/高通版（`nt082c` 以外的总线与地址）需重新确认硬件。
