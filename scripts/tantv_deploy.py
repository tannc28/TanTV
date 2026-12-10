#!/usr/bin/env python3
"""
TanTV Deploy — install / update TanTV on a Samsung TV in one go (macOS, no extra software).

  python3 scripts/tantv_deploy.py            # find the TV, install the newest GitHub Release
  python3 scripts/tantv_deploy.py --check    # only show TV / Developer Mode status
  python3 scripts/tantv_deploy.py --file X.wgt
  python3 scripts/tantv_deploy.py --tv 192.168.1.50

What it does:
  1. finds the TV on the network the Mac is on (home Wi-Fi or phone hotspot) and remembers it
  2. checks Developer Mode and that "Host PC IP" on the TV is this Mac; if not, tells you exactly
     what to type on the TV and waits until it is done
  3. downloads the newest TanTV-x.y.z.wgt from GitHub Releases
  4. installs it OVER the existing app (watch history and favourites are kept) and starts it
Installed apps keep updating themselves from Cloudflare (Worker "tantv"); this is only needed for a new package.
"""
import contextlib
import io
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tv_ctl import FastSDB, PKG_ID, APP_ID  # noqa: E402

REPO = "tannc28/TanTV"
HOME_DIR = os.path.expanduser("~/.tantv")
STATE_FILE = os.path.join(HOME_DIR, "deploy.json")
REMOTE_WGT = "/home/owner/share/tmp/sdk_tools/tantv.wgt"


def say(msg=""):
    print(msg, flush=True)


def quiet():
    """Hide the low-level SDB chatter printed by tv_ctl."""
    return contextlib.redirect_stdout(io.StringIO())


def load_state():
    try:
        with open(STATE_FILE) as f:
            return json.load(f)
    except Exception:
        return {}


def save_state(st):
    os.makedirs(HOME_DIR, exist_ok=True)
    with open(STATE_FILE, "w") as f:
        json.dump(st, f)


def mac_ips():
    """IPv4 addresses of this Mac on its active networks (Wi-Fi / Ethernet / hotspot)."""
    ips = []
    try:
        out = subprocess.run(["ifconfig"], capture_output=True, text=True, timeout=5).stdout
        for ip in re.findall(r"inet (\d+\.\d+\.\d+\.\d+) netmask", out):
            if not ip.startswith("127.") and not ip.startswith("169.254."):
                ips.append(ip)
    except Exception:
        pass
    if not ips:
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.connect(("8.8.8.8", 80))
            ips.append(s.getsockname()[0])
            s.close()
        except Exception:
            pass
    return ips


def tv_info(ip, timeout=2.5):
    """Samsung TVs answer on :8001/api/v2/ with their name and Developer Mode settings."""
    try:
        with urllib.request.urlopen("http://%s:8001/api/v2/" % ip, timeout=timeout) as r:
            dev = json.loads(r.read().decode("utf-8", "ignore")).get("device", {})
            if dev.get("OS") == "Tizen" or "TV" in str(dev.get("type", "")):
                return {"ip": ip, "name": dev.get("name"), "model": dev.get("modelName"),
                        "devMode": str(dev.get("developerMode")) == "1", "devIP": dev.get("developerIP")}
    except Exception:
        pass
    return None


def find_tv(prefer=None):
    if prefer:
        info = tv_info(prefer)
        if info:
            return info
    candidates = []
    for ip in mac_ips():
        base = ".".join(ip.split(".")[:3])
        candidates += ["%s.%d" % (base, i) for i in range(1, 255) if "%s.%d" % (base, i) != ip]
    if not candidates:
        return None

    def probe(ip):
        try:
            socket.create_connection((ip, 8001), timeout=0.8).close()
        except Exception:
            return None
        return tv_info(ip)

    with ThreadPoolExecutor(64) as ex:
        for res in ex.map(probe, candidates):
            if res:
                return res
    return None


def sdb_ok(ip):
    try:
        with quiet():
            c = FastSDB(ip, timeout=8)
            c.connect()
            c.close()
        return True
    except Exception:
        return False


def latest_release_wgt():
    req = urllib.request.Request("https://api.github.com/repos/%s/releases/latest" % REPO,
                                 headers={"Accept": "application/vnd.github+json", "User-Agent": "tantv-deploy"})
    with urllib.request.urlopen(req, timeout=20) as r:
        rel = json.loads(r.read().decode("utf-8"))
    for a in rel.get("assets", []):
        if a.get("name", "").endswith(".wgt"):
            return rel.get("tag_name"), a["name"], a["browser_download_url"]
    raise SystemExit("Không tìm thấy file .wgt trong bản phát hành mới nhất.")


def download(url, name):
    os.makedirs(os.path.join(HOME_DIR, "downloads"), exist_ok=True)
    path = os.path.join(HOME_DIR, "downloads", name)
    if os.path.exists(path) and os.path.getsize(path) > 100000:
        return path
    req = urllib.request.Request(url, headers={"User-Agent": "tantv-deploy"})
    with urllib.request.urlopen(req, timeout=120) as r, open(path + ".part", "wb") as f:
        f.write(r.read())
    os.replace(path + ".part", path)
    return path


def sdb_shell(ip, cmd, timeout=120):
    with quiet():
        c = FastSDB(ip)
        c.connect()
        try:
            return c.shell(cmd, timeout=timeout)
        finally:
            c.close()


def push(ip, wgt):
    with quiet():
        c = FastSDB(ip)
        c.connect()
        c.push(wgt, REMOTE_WGT)
        c.close()


def install(ip, wgt):
    push(ip, wgt)
    time.sleep(1.5)
    out = sdb_shell(ip, "0 vd_appinstall %s %s" % (PKG_ID, REMOTE_WGT))
    if "install completed" in out:
        return True
    say("")
    say("Không cài đè được (gói được ký bằng chứng chỉ khác với bản đang có trên TV).")
    ans = input("Gỡ TanTV rồi cài lại? Lịch sử xem và yêu thích trên TV sẽ bị XÓA. Gõ 'co' để đồng ý: ").strip().lower()
    if ans not in ("co", "có", "y", "yes"):
        return False
    sdb_shell(ip, "0 vd_appuninstall %s" % PKG_ID, timeout=60)
    time.sleep(1.5)
    push(ip, wgt)
    time.sleep(1.5)
    return "install completed" in sdb_shell(ip, "0 vd_appinstall %s %s" % (PKG_ID, REMOTE_WGT))


def main():
    args = sys.argv[1:]
    check_only = "--check" in args
    local_file = args[args.index("--file") + 1] if "--file" in args else None
    forced_tv = args[args.index("--tv") + 1] if "--tv" in args else None

    say("=== TanTV Deploy ===")
    st = load_state()
    my_ips = mac_ips()
    say("Máy Mac: %s" % (", ".join(my_ips) or "chưa kết nối mạng"))
    if not my_ips:
        raise SystemExit("Hãy kết nối Mac vào cùng mạng Wi-Fi với TV rồi chạy lại.")

    say("Đang tìm TV Samsung trên mạng...")
    tv = find_tv(forced_tv or st.get("tv_ip"))
    if not tv:
        raise SystemExit("Không thấy TV. Hãy bật TV (không để chế độ chờ) và cho TV cùng mạng với Mac.")
    st["tv_ip"] = tv["ip"]
    save_state(st)
    say("TV: %s (%s) tại %s" % (tv["name"], tv["model"], tv["ip"]))

    # Developer Mode + Host PC IP
    waited = 0
    while True:
        tv = tv_info(tv["ip"]) or tv
        if tv["devMode"] and tv["devIP"] in my_ips and sdb_ok(tv["ip"]):
            break
        if waited == 0:
            say("")
            if not tv["devMode"]:
                say("TV chưa bật Developer Mode.")
            else:
                say("TV đang chỉ nhận máy có IP %s, máy Mac bây giờ là %s." % (tv["devIP"], my_ips[0]))
            say("Làm trên TV:")
            say("  1. Mở Apps, bấm lần lượt 1 2 3 4 5 trên remote")
            say("  2. Developer mode: On, Host PC IP: %s, bấm OK" % my_ips[0])
            say("  3. Giữ nút nguồn remote ~5 giây để TV khởi động lại")
            say("Đang chờ TV... (Ctrl+C để thoát)")
        if check_only:
            raise SystemExit(1)
        time.sleep(10)
        waited += 10
        if waited > 600:
            raise SystemExit("Hết thời gian chờ. Chạy lại sau khi đã sửa trên TV.")
    say("Developer Mode: OK (Host PC IP = %s)" % tv["devIP"])
    if check_only:
        say("TV sẵn sàng để cài.")
        return

    if local_file:
        wgt, label = os.path.abspath(local_file), os.path.basename(local_file)
    else:
        say("Đang lấy bản phát hành mới nhất trên GitHub...")
        tag, name, url = latest_release_wgt()
        wgt, label = download(url, name), "%s (%s)" % (name, tag)
    say("Cài %s lên TV..." % label)
    if not install(tv["ip"], wgt):
        raise SystemExit("Chưa cài. Không có gì thay đổi trên TV.")
    time.sleep(1)
    sdb_shell(tv["ip"], "0 was_execute %s" % APP_ID, timeout=20)
    say("")
    say("XONG: đã cài %s và mở TanTV trên TV." % label)
    say("Từ giờ app tự cập nhật qua mạng; chỉ cần chạy lại khi có gói mới.")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        say("\nĐã dừng.")
