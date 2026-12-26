#!/usr/bin/env python3
"""Build the luci-app-xiaomi-mi-router-ax3000t-nfc IPK package.

The output uses the gzip-wrapped tar IPK layout used by OpenWrt 24.10
(outer gzip tar containing ./debian-binary, ./control.tar.gz and
./data.tar.gz). No OpenWrt SDK is needed.

Usage:
    python build_ipk.py
Output:
    dist/luci-app-xiaomi-mi-router-ax3000t-nfc_<version>_all.ipk
"""
import gzip
import io
import os
import sys
import tarfile
import time

BASE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(BASE, "data")
CONTROL = os.path.join(BASE, "control")

EXECUTABLE_PATHS = {
    "usr/sbin/nfc",
    "etc/init.d/nfc",
    "etc/uci-defaults/luci-app-xiaomi-mi-router-ax3000t-nfc",
}


def read_control_field(name):
    with open(os.path.join(CONTROL, "control"), encoding="utf-8") as f:
        for line in f:
            if line.lower().startswith(name.lower() + ":"):
                return line.split(":", 1)[1].strip()
    return ""


def collect_files(base):
    out = []
    for root, dirs, files in os.walk(base):
        dirs.sort()
        for fn in sorted(files):
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, base).replace(os.sep, "/")
            out.append(rel)
    return out


def tar_bytes(base, names, mode_for):
    buf = io.BytesIO()
    now = int(time.time())
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.GNU_FORMAT) as tf:
        seen_dirs = set()
        for rel in names:
            parts = rel.split("/")
            for i in range(1, len(parts)):
                d = "/".join(parts[:i])
                if d not in seen_dirs:
                    seen_dirs.add(d)
                    ti = tarfile.TarInfo("./" + d)
                    ti.type = tarfile.DIRTYPE
                    ti.mode = 0o755
                    ti.uid = ti.gid = 0
                    ti.uname = ti.gname = "root"
                    ti.mtime = now
                    tf.addfile(ti)
            data = open(os.path.join(base, rel), "rb").read()
            ti = tarfile.TarInfo("./" + rel)
            ti.size = len(data)
            ti.mode = mode_for(rel)
            ti.uid = ti.gid = 0
            ti.uname = ti.gname = "root"
            ti.mtime = now
            tf.addfile(ti, io.BytesIO(data))
    return buf.getvalue()


def gz(data):
    out = io.BytesIO()
    with gzip.GzipFile(fileobj=out, mode="wb", mtime=0) as g:
        g.write(data)
    return out.getvalue()


def main():
    version = read_control_field("Version")
    if not version:
        sys.exit("cannot read Version from control/control")

    data_names = collect_files(DATA)
    control_names = collect_files(CONTROL)

    data_tar = gz(tar_bytes(DATA, data_names, lambda rel: 0o755 if rel in EXECUTABLE_PATHS else 0o644))
    control_tar = gz(tar_bytes(CONTROL, control_names, lambda rel: 0o755 if rel in ("postinst", "prerm") else 0o644))

    outer = io.BytesIO()
    now = int(time.time())
    with tarfile.open(fileobj=outer, mode="w", format=tarfile.GNU_FORMAT) as tf:
        for name, blob in (
            ("./debian-binary", b"2.0\n"),
            ("./control.tar.gz", control_tar),
            ("./data.tar.gz", data_tar),
        ):
            ti = tarfile.TarInfo(name)
            ti.size = len(blob)
            ti.mode = 0o644
            ti.uid = ti.gid = 0
            ti.uname = ti.gname = "root"
            ti.mtime = now
            tf.addfile(ti, io.BytesIO(blob))

    os.makedirs(os.path.join(BASE, "dist"), exist_ok=True)
    out_path = os.path.join(BASE, "dist", "luci-app-xiaomi-mi-router-ax3000t-nfc_%s_all.ipk" % version)
    with open(out_path, "wb") as f:
        f.write(gz(outer.getvalue()))
    print("built", out_path, "(%d bytes)" % os.path.getsize(out_path))


if __name__ == "__main__":
    main()
