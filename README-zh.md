# luci-app-xiaomi-mi-router-ax3000t-nfc

[English](README.md) | **简体中文**

OpenWrt LuCI 插件：管理**小米 AX3000T（MediaTek / Filogic 版）**内置 NT082C NFC 标签的内容。

手机贴近路由器即可读取标签；原厂固件会在标签里写入当前 Wi-Fi 的「一碰连」记录。刷 OpenWrt 后该功能不再更新，标签会一直保留旧的原厂 Wi-Fi 信息。这个插件让你在 LuCI 的「服务 → NFC 标签」页面里查看并改写标签内容：共享路由器当前的无线网络、自定义 Wi-Fi、打开网址、显示文本，或清空标签。

## 功能

- 「当前标签」卡片：显示 UID、当前内容（Wi-Fi 网络 / 网址 / 文本 / 空）、安全类型与密码长度、配置是否与标签一致，每 10 秒自动刷新，也可点「刷新状态」
- 「立即写入」：按已保存的配置手动重写一次
- 标签内容模式：
  - **关闭（不修改标签）**
  - **清空标签**：写入空 NDEF 消息并清除旧数据尾部
  - **共享路由器的无线网络**：从 `/etc/config/wireless` 选 AP；`自动选择`（`iface=auto`）优先选已启用的 5 GHz AP，其次 2.4 GHz
  - **自定义 Wi-Fi**：手动填 SSID、加密方式、密码
  - **打开网址**：写入 NDEF URI 记录（手机贴近后打开网址）
  - **显示文本**：写入 NDEF Text 记录（UTF-8，语言 zh）
- 开机以及 `wireless` / `nfc` 配置变化时，后台自动同步标签（procd trigger）
- 写入前校验标签头（UID 厂商字节 `0x1d`、能力容器 `e1 10 6d`）；只写 NDEF 数据区 `0x0010–0x0377`，不碰 UID/锁位/芯片配置区；只写有变化的块并读回验证；更新期间先把 TLV 长度置空，避免手机读到半截记录

## 兼容性

| 项 | 值 |
|---|---|
| 路由器 | 小米 AX3000T 联发科版（MediaTek MT7981B；OpenWrt target `mediatek/filogic`，设备标识 `xiaomi_mi-router-ax3000t`，board `xiaomi,mi-router-ax3000t`，固件名形如 `openwrt-24.10.1-mediatek-filogic-xiaomi_mi-router-ax3000t-...`） |
| 系统 | OpenWrt 24.10.1（LuCI 24.10 / JS 视图） |
| NFC 芯片 | Fudan FM11NT08x 系列（`nt082c`），I2C `i2c-0`，地址 `0x57` |
| 依赖 | `i2c-tools`（含 `libi2c`）、`luci-base` |
| 包架构 | `all` |

> 其它机型（包括高通版 AX3000T v2）未适配：总线、芯片名、标签容量可能不同。

## 安装

从本仓库构建 ipk（需要本机 Python 3，不需要 OpenWrt SDK）：

```sh
python build_ipk.py
# 生成 dist/luci-app-xiaomi-mi-router-ax3000t-nfc_1.0.0-1_all.ipk
```

路由器上先装依赖，再装插件：

```sh
opkg update
opkg install i2c-tools
opkg install /tmp/luci-app-xiaomi-mi-router-ax3000t-nfc_1.0.0-1_all.ipk
```

安装后：
- 菜单出现在 **服务 → NFC 标签**（`/cgi-bin/luci/admin/services/nfc`）
- `/etc/init.d/nfc` 已设为开机自启
- 如果页面没出现，清一次 LuCI 缓存并刷新 rpcd：
  ```sh
  rm -f /tmp/luci-indexcache.*; rm -rf /tmp/luci-modulecache; /etc/init.d/rpcd reload
  ```
  浏览器再按 `Ctrl+F5`

也可以手动拷贝文件部署（不使用 opkg）：

```sh
# 将 data/ 下的文件按相同路径拷到路由器 / 下，保持权限：
#   /usr/sbin/nfc            755
#   /etc/init.d/nfc          755
#   /etc/config/nfc          644
#   /etc/uci-defaults/luci-app-xiaomi-mi-router-ax3000t-nfc 755（或直接手工执行其中命令）
#   /www/luci-static/resources/view/nfc.js 644
#   /usr/share/luci/menu.d/luci-app-xiaomi-mi-router-ax3000t-nfc.json 644
#   /usr/share/rpcd/acl.d/luci-app-xiaomi-mi-router-ax3000t-nfc.json  644
```

## 使用

1. 打开 LuCI → **服务 → NFC 标签**
2. 「当前标签」卡片会读出标签里现在的内容
3. 在「标签内容 → 模式」选择需要的模式并填参数
4. 点 **保存并应用**（会自动触发写入，约 1–3 秒后状态刷新为一致）；也可以保存后点「立即写入」手动应用
5. 用手机贴近路由器 NFC 区域测试

> 如果更新了 `nfc.js` 但页面看起来没变，请 `Ctrl+F5` 强制刷新（浏览器缓存）。

### 配置项（`/etc/config/nfc`）

```
config nfc 'main'
	option mode 'wifi'            # off | clear | wifi | custom | uri | text
	option iface 'auto'           # wifi 模式：auto 或无线配置里的 wifi-iface 节名（如 default_radio1）
	option ssid ''                # custom 模式
	option encryption 'psk2'      # custom 模式：psk2 | sae-mixed | sae | psk-mixed | psk | none
	option key ''                 # custom 模式（8–64 位；开放网络可不填）
	option url ''                 # uri 模式，需以 https:// 等协议开头
	option text ''                # text 模式
```

命令行操作：

```sh
/usr/sbin/nfc status    # 查看当前标签内容及配置是否一致
/usr/sbin/nfc update    # 应用 /etc/config/nfc（mode=off 时不访问 I2C）
/usr/sbin/nfc clear     # 立即清空标签
/usr/sbin/nfc dump      # 十六进制转储 0x000–0x3ff
logread -e nfc          # 查看日志
```

## 工作原理

- 标签为双接口 NFC Forum Type 2 标签（Fudan FM11NT08x / `nt082c`），手机通过 RF 只读；路由器通过 I2C 写入
- I2C 侧类似 EEPROM：2 字节地址 + 数据；写入每次一个 4 字节对齐块（`i2ctransfer -y 0 w6@0x57 hi lo b0 b1 b2 b3`），芯片编程期间 NACK 会重试
- 内存布局：`0x000–0x00F` UID/锁位/能力容器（`e1 10 6d 00`），`0x010–0x377` NDEF 数据区（872 字节），`0x378–0x3FF` 芯片配置区。**脚本只写 `0x010–0x377`**
- Wi-Fi 记录为 NDEF MIME 记录 `application/vnd.wfa.wsc`，内部为 WSC Credential（SSID/Auth/Enc/Key/MAC），Android 贴近后可自动连接
  - WSC 认证类型表没有 WPA3-SAE，Android 的 WSC 解析也不识别 SAE：纯 WPA3（`sae`）网络无法通过 NFC 自动连接（原厂固件同样按 WPA2-Personal 写入）；WPA2 或 WPA2/WPA3 混合（`sae-mixed`）网络可正常连接（按 WPA2 认证）
  - `sae`/`psk3`/`*-mixed` 统一按 WPA2-Personal 写入（与原厂一致）；`owe`/`wep`/企业网络不支持（会清空标签）
- 网址/文本为单条 well-known 记录（`U` / `T`），最多 240 字节
- 写入流程：读取整个数据区 → 计算差异块 → 需要时先把首块写成空消息 `0x03 0x00 0xfe 0x00` → 写其它差异块 → 最后写新首块 → 读回比对（最多 3 轮）

## 安全提示

- NFC 标签是开放可读的：任何手机靠近路由器都能读取标签内容，路由器断电后仍然可读。这是 NFC 一碰连的固有特性（原厂固件同样把 Wi-Fi 密码写在标签里），无法通过插件做到私密；共享 Wi-Fi 时建议选择**访客网络**，不用时可清空或关闭标签
- 首次在真机上改动前建议先 `nfc dump` 备份；安装时脚本会处理原厂遗留数据
- 插件不会把密码/密钥写入日志或仓库

## 目录结构

```
luci-app-xiaomi-mi-router-ax3000t-nfc/
├─ build_ipk.py                 # 本地生成 OpenWrt 24.10 ipk 的脚本
├─ control/                     # ipk control 文件（control/postinst/prerm/conffiles）
├─ data/                        # 安装到路由器的文件
│  ├─ etc/config/nfc
│  ├─ etc/init.d/nfc
│  ├─ etc/uci-defaults/luci-app-xiaomi-mi-router-ax3000t-nfc
│  ├─ usr/sbin/nfc              # 核心脚本（POSIX sh）
│  ├─ usr/share/luci/menu.d/luci-app-xiaomi-mi-router-ax3000t-nfc.json
│  ├─ usr/share/rpcd/acl.d/luci-app-xiaomi-mi-router-ax3000t-nfc.json
│  └─ www/luci-static/resources/view/nfc.js
├─ AGENTS.md / MEMORY.md / HANDOFF.md / CHANGELOGS.md
└─ README.md / README-zh.md
```

## 许可

MIT（见 [LICENSE](LICENSE)）
