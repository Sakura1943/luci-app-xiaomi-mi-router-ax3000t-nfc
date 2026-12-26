# luci-app-xiaomi-mi-router-ax3000t-nfc

**English** | [简体中文](README-zh.md)

LuCI plugin for OpenWrt that manages the built-in NFC tag of the **Xiaomi Mi Router AX3000T (MediaTek / Filogic)**.

The router's NT082C NFC tag is written over I2C by stock MiWiFi to share the active Wi-Fi network ("tap to join"). After flashing OpenWrt the tag keeps the old stock credentials. This plugin adds a **Services → NFC Tag** page to inspect and rewrite the tag.

## Features

- Status card: UID, current content (Wi-Fi / URI / text / empty), security type and key length, whether the tag matches the configuration; auto refresh every 10 s, manual "Refresh" and "Write now" buttons
- Modes: `off` (leave untouched), `clear`, share a router Wi-Fi AP (`iface=auto` prefers an enabled 5 GHz AP, then 2.4 GHz), custom Wi-Fi (SSID / encryption / key), URI record, text record
- Automatic background sync at boot and on `wireless` / `nfc` config changes (procd reload trigger)
- Safe writes: verifies the tag header (UID vendor byte `0x1d`, capability container `e1 10 6d`), only writes 4-byte blocks inside the NDEF area `0x0010–0x0377`, skips unchanged blocks, clears the TLV length first and verifies by reading back

## Compatibility

| Item | Value |
|---|---|
| Router | Xiaomi AX3000T (MediaTek MT7981B; OpenWrt target `mediatek/filogic`, device id `xiaomi_mi-router-ax3000t`, board `xiaomi,mi-router-ax3000t`, images named `openwrt-24.10.1-mediatek-filogic-xiaomi_mi-router-ax3000t-...`) |
| System | OpenWrt 24.10.1 (LuCI 24.10 JS views) |
| NFC chip | Fudan FM11NT08x class (`nt082c`), I2C bus `i2c-0`, address `0x57` |
| Dependencies | `i2c-tools` (with `libi2c`), `luci-base` |
| Package arch | `all` |

Other models (including the Qualcomm-based AX3000T v2) are not supported.

## Build & Install

```sh
python build_ipk.py
# -> dist/luci-app-xiaomi-mi-router-ax3000t-nfc_1.0.0-1_all.ipk
```

On the router:

```sh
opkg update
opkg install i2c-tools
opkg install /tmp/luci-app-xiaomi-mi-router-ax3000t-nfc_1.0.0-1_all.ipk
```

The menu appears under **Services → NFC Tag** (`/cgi-bin/luci/admin/services/nfc`). If it does not show up, clear the LuCI cache and reload rpcd:

```sh
rm -f /tmp/luci-indexcache.*; rm -rf /tmp/luci-modulecache; /etc/init.d/rpcd reload
```

Then force-refresh the browser (`Ctrl+F5`).

## Usage

Open **Services → NFC Tag**, choose a mode, fill in the fields, click **Save & Apply**. The tag is updated automatically by the init script. Use `Write now` to re-apply the saved config manually.

CLI on the router:

```sh
/usr/sbin/nfc status   # show tag content and whether it matches the config
/usr/sbin/nfc update   # apply /etc/config/nfc
/usr/sbin/nfc clear    # empty the tag now
/usr/sbin/nfc dump     # hex dump 0x000-0x3ff
logread -e nfc         # logs
```

Notes: the NFC tag is inherently open — any phone can read it by tapping the router, even when powered off (stock firmware also stores the Wi-Fi password on it). Use a guest network when sharing Wi-Fi, or clear/disable the tag when not needed. WSC has no WPA3-SAE auth type and Android's WSC parser does not recognise SAE, so pure WPA3 (`sae`) networks cannot auto-connect via NFC (stock writes WPA2-Personal as well); WPA2 and WPA2/WPA3 mixed networks work as WPA2. iOS does not act on WSC records.

See [README-zh.md](README-zh.md) for the full Chinese documentation, and `AGENTS.md` / `MEMORY.md` / `HANDOFF.md` / `CHANGELOGS.md` for development notes.

## License

MIT (see [LICENSE](LICENSE))
