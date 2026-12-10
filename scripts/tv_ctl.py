#!/usr/bin/env python3
"""
Standalone Samsung Tizen TV SDB & CDP tool for TanTV (zero external Python deps).

Commands:
  python3 scripts/tv_ctl.py check   <TV_IP>
  python3 scripts/tv_ctl.py install <TV_IP> [dist/TanTV-signed.wgt]
  python3 scripts/tv_ctl.py debug   <TV_IP>
  python3 scripts/tv_ctl.py kill    <TV_IP>
  python3 scripts/tv_ctl.py test    <TV_IP>

Tizen 3.0 notes:
- Always uses ONE SDB socket at a time with 1-1.5s gaps between operations.
- Debug launch MUST pass trailing ' 0' (`0 debug TanTV00001.TanTV 0`).
- `install` installs over the existing app (keeps data) when the package is signed with the same
  author key; only if that fails it uninstalls first (Samsung error [118], wipes app data).
"""

import base64
import json
import os
import re
import socket
import struct
import sys
import time
import urllib.request

PKG_ID = "TanTV00001"
APP_ID = "TanTV00001.TanTV"
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DEFAULT_WGT = os.path.join(ROOT_DIR, "dist", "TanTV-signed.wgt")

A_CNXN = 0x4E584E43
A_OPEN = 0x4E45504F
A_OKAY = 0x59414B4F
A_CLSE = 0x45534C43
A_WRTE = 0x45545257


class FastSDB:
    def __init__(self, host, port=26101, timeout=30):
        self.sock = socket.create_connection((host, port), timeout=timeout)
        self.maxdata = 4096
        self.next_local_id = 1

    def send_pkt(self, cmd, arg0, arg1, data=b""):
        magic = cmd ^ 0xFFFFFFFF
        crc = sum(data) & 0xFFFFFFFF
        hdr = struct.pack("<6I", cmd, arg0, arg1, len(data), crc, magic)
        self.sock.sendall(hdr + data)

    def recv_exact(self, n):
        buf = bytearray()
        while len(buf) < n:
            chunk = self.sock.recv(n - len(buf))
            if not chunk:
                raise EOFError("SDB connection closed")
            buf.extend(chunk)
        return bytes(buf)

    def recv_pkt(self):
        hdr = self.recv_exact(24)
        cmd, arg0, arg1, data_len, _crc, _magic = struct.unpack("<6I", hdr)
        data = self.recv_exact(data_len) if data_len > 0 else b""
        return cmd, arg0, arg1, data

    def connect(self):
        self.send_pkt(A_CNXN, 0x01000000, 262144, b"host::\x00")
        cmd, _arg0, arg1, data = self.recv_pkt()
        if cmd != A_CNXN:
            raise RuntimeError("Expected CNXN, got %#x" % cmd)
        self.maxdata = arg1 if arg1 > 0 else 4096
        print("Connected:", data.decode("utf-8", errors="ignore").strip(), "maxdata=%d" % self.maxdata, flush=True)

    def open_stream(self, dest):
        lid = self.next_local_id
        self.next_local_id += 1
        self.send_pkt(A_OPEN, lid, 0, dest.encode("utf-8") + b"\x00")
        while True:
            cmd, arg0, arg1, _data = self.recv_pkt()
            if cmd == A_OKAY and arg1 == lid:
                return lid, arg0
            if cmd == A_CLSE and arg1 == lid:
                raise RuntimeError("Stream %s refused by TV" % dest)

    def write_stream(self, lid, rid, payload):
        self.send_pkt(A_WRTE, lid, rid, payload)
        while True:
            cmd, _arg0, arg1, _data = self.recv_pkt()
            if cmd == A_OKAY and arg1 == lid:
                return
            if cmd == A_WRTE and arg1 == lid:
                self.send_pkt(A_OKAY, lid, rid)
            elif cmd == A_CLSE and arg1 == lid:
                raise RuntimeError("Stream closed during write")

    def push(self, local_path, remote_path):
        with open(local_path, "rb") as f:
            data = f.read()
        t0 = time.time()
        print("Pushing %s (%d bytes) -> %s" % (local_path, len(data), remote_path), flush=True)
        lid, rid = self.open_stream("sync:")
        rp = remote_path.encode("utf-8")
        self.write_stream(lid, rid, b"STAT" + struct.pack("<I", len(rp)) + rp)
        send_arg = ("%s,33261" % remote_path).encode("utf-8")
        self.write_stream(lid, rid, b"SEND" + struct.pack("<I", len(send_arg)) + send_arg)

        chunk_size = min(32768, max(1420, self.maxdata - 64))
        for i in range(0, len(data), chunk_size):
            chunk = data[i : i + chunk_size]
            self.write_stream(lid, rid, b"DATA" + struct.pack("<I", len(chunk)) + chunk)
        self.write_stream(lid, rid, b"DONE" + struct.pack("<I", int(time.time())))

        while True:
            cmd, _arg0, arg1, resp = self.recv_pkt()
            if cmd == A_WRTE and arg1 == lid:
                self.send_pkt(A_OKAY, lid, rid)
                print("Push response:", resp, "in %.1fs" % (time.time() - t0), flush=True)
                if not resp.startswith(b"OKAY"):
                    raise RuntimeError("Push failed: %r" % resp)
                break
            if cmd == A_CLSE and arg1 == lid:
                break
        try:
            self.send_pkt(A_WRTE, lid, rid, b"QUIT" + struct.pack("<I", 0))
            self.send_pkt(A_CLSE, lid, rid)
        except Exception:
            pass

    def shell(self, cmd_str, timeout=90):
        print("Shell:", cmd_str, flush=True)
        lid, rid = self.open_stream("shell:%s" % cmd_str)
        self.sock.settimeout(timeout)
        out = bytearray()
        while True:
            try:
                cmd, _arg0, arg1, data = self.recv_pkt()
            except socket.timeout:
                break
            if cmd == A_WRTE and arg1 == lid:
                self.send_pkt(A_OKAY, lid, rid)
                out.extend(data)
                if b"spend time" in out or b"cmd_ret:" in out or b"port:" in out:
                    # Wait briefly in case trailing line follows
                    self.sock.settimeout(1.2)
            elif cmd == A_CLSE and arg1 == lid:
                self.send_pkt(A_CLSE, lid, rid)
                break
        return out.decode("utf-8", errors="ignore")

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


class TVWS:
    def __init__(self, url):
        m = url.replace("ws://", "")
        hp, path = m.split("/", 1)
        h, p = hp.split(":")
        self.sock = socket.create_connection((h, int(p)), timeout=25)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (
            "GET /%s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\n"
            "Connection: Upgrade\r\nSec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n"
        ) % (path, hp, key)
        self.sock.sendall(req.encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            buf += self.sock.recv(4096)
        self.mid = 1
        self.errors = []

    def _rx(self, n):
        b = bytearray()
        while len(b) < n:
            c = self.sock.recv(n - len(b))
            if not c:
                raise EOFError("WS EOF")
            b.extend(c)
        return bytes(b)

    def send(self, s):
        pl = s.encode("utf-8")
        mask = os.urandom(4)
        hdr = bytearray([0x81])
        length = len(pl)
        if length < 126:
            hdr.append(0x80 | length)
        elif length < 65536:
            hdr.append(0x80 | 126)
            hdr.extend(struct.pack("!H", length))
        else:
            hdr.append(0x80 | 127)
            hdr.extend(struct.pack("!Q", length))
        hdr.extend(mask)
        self.sock.sendall(bytes(hdr) + bytes(pl[i] ^ mask[i % 4] for i in range(length)))

    def recv(self):
        while True:
            b1, b2 = self._rx(2)
            op = b1 & 0x0F
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._rx(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._rx(8))[0]
            data = self._rx(length)
            if op == 1:
                return json.loads(data.decode("utf-8", "ignore"))
            if op == 8:
                raise EOFError("WS close")

    def call(self, method, params=None):
        cid = self.mid
        self.mid += 1
        self.send(json.dumps({"id": cid, "method": method, "params": params or {}}))
        while True:
            msg = self.recv()
            if msg.get("id") == cid:
                return msg.get("result", {})
            if msg.get("method") == "Runtime.exceptionThrown":
                self.errors.append(str(msg.get("params"))[:240])

    def ev(self, expr):
        r = self.call("Runtime.evaluate", {"expression": expr, "returnByValue": True})
        if "exceptionDetails" in r or r.get("wasThrown"):
            self.errors.append("EVAL_EX: " + str(r.get("exceptionDetails", r))[:240])
        return r.get("result", {}).get("value")


def cmd_check(tv_ip):
    print("Checking http://%s:8001/api/v2/ ..." % tv_ip)
    try:
        with urllib.request.urlopen("http://%s:8001/api/v2/" % tv_ip, timeout=6) as r:
            info = json.loads(r.read().decode("utf-8", "ignore"))
    except Exception as e:
        raise SystemExit("ERROR: Cannot reach TV %s:8001 (%s). Check TV power, Wi-Fi/LAN, or VPN." % (tv_ip, e))
    dev = info.get("device", {})
    print("  Name         :", dev.get("name"))
    print("  Model        :", dev.get("modelName"), "(%s)" % dev.get("model"))
    print("  OS           :", dev.get("OS"))
    print("  DeveloperMode:", dev.get("developerMode"))
    print("  DeveloperIP  :", dev.get("developerIP"))
    try:
        s = socket.create_connection((tv_ip, 26101), timeout=6)
        s.close()
    except Exception as e:
        raise SystemExit("ERROR: TV port 8001 OK, but SDB port 26101 refused/timed out (%s). Turn ON Developer Mode (Apps -> 12345), set Host PC IP to this Mac/PC, then cold-reboot TV." % e)
    print("  SDB Port 26101: OPEN")


def _push_and_install(tv_ip, wgt_path, remote):
    c1 = FastSDB(tv_ip)
    c1.connect()
    c1.push(wgt_path, remote)
    c1.close()
    time.sleep(1.5)
    c2 = FastSDB(tv_ip)
    c2.connect()
    out_i = c2.shell("0 vd_appinstall %s %s" % (PKG_ID, remote), timeout=120)
    c2.close()
    return out_i


def cmd_install(tv_ip, wgt_path):
    if not os.path.exists(wgt_path):
        raise SystemExit("WGT not found: %s (run `npm run build` first)" % wgt_path)
    remote = "/home/owner/share/tmp/sdk_tools/tantv.wgt"

    # 1. Install over the existing app: keeps watch history / favourites.
    #    Works whenever the package is signed with the same author key (scripts/build.js).
    out_i = _push_and_install(tv_ip, wgt_path, remote)
    if "install completed" not in out_i:
        # 2. Different author key (e.g. first install from another machine): uninstall, then install.
        print("Install over failed (author key changed?). Uninstalling first: this WIPES app data.")
        time.sleep(1.5)
        c0 = FastSDB(tv_ip)
        c0.connect()
        print(c0.shell("0 vd_appuninstall %s" % PKG_ID, timeout=60).strip())
        c0.close()
        time.sleep(1.5)
        out_i = _push_and_install(tv_ip, wgt_path, remote)
    if "install completed" not in out_i:
        print(out_i.strip())
        raise SystemExit("Install failed!")
    print("\nSUCCESS: %s installed on %s" % (APP_ID, tv_ip))


def cmd_kill(tv_ip):
    c = FastSDB(tv_ip)
    c.connect()
    print(c.shell("0 was_kill %s" % APP_ID, timeout=20).strip())
    c.close()


def cmd_debug(tv_ip):
    # Stop existing instance so debug always opens a fresh CDP port
    try:
        cmd_kill(tv_ip)
        time.sleep(1.2)
    except Exception:
        pass

    c = FastSDB(tv_ip)
    c.connect()
    out = c.shell("0 debug %s 0" % APP_ID, timeout=25)
    c.close()
    print(out.strip())
    m = re.search(r"port:\s*(\d+)", out)
    if not m:
        raise SystemExit("Failed to parse CDP port from TV response.")
    port = int(m.group(1))
    print("\nChrome DevTools Inspector:")
    print("  JSON targets : http://%s:%d/json" % (tv_ip, port))
    print("  Chrome hint  : open chrome://inspect and add %s:%d" % (tv_ip, port))
    return port


def cmd_test(tv_ip):
    port = cmd_debug(tv_ip)
    ws_url = None
    for _ in range(30):
        try:
            targets = json.loads(urllib.request.urlopen("http://%s:%d/json" % (tv_ip, port), timeout=4).read())
            for t in targets:
                if t.get("webSocketDebuggerUrl"):
                    ws_url = t["webSocketDebuggerUrl"]
                    break
            if ws_url:
                break
        except Exception:
            time.sleep(0.5)
    if not ws_url:
        raise SystemExit("No CDP WebSocket target on TV port %d" % port)

    ws = TVWS(ws_url)
    ws.call("Runtime.enable")

    print("\n=== TV Runtime Check ===")
    print("UA        :", ws.ev("navigator.userAgent"))
    print("Has AVPlay:", ws.ev("!!(window.webapis && window.webapis.avplay)"))
    print("TPIcons   :", ws.ev("window.TPIcons ? window.TPIcons.names().length : 0"))

    for _ in range(30):
        if ws.ev("window.TanTV && window.TanTV.getState().ready"):
            break
        time.sleep(0.5)
    time.sleep(2.0)

    home = ws.ev("window.TanTV.getState()")
    print("Home      :", json.dumps(home, ensure_ascii=False))
    posters = ws.ev("(function(){var a=document.querySelectorAll('#home-row-track-0 img.card-poster');var ok=0;for(var i=0;i<Math.min(8,a.length);i++)if(a[i].naturalWidth>0)ok++;return {checked:Math.min(8,a.length),loaded:ok};})()")
    print("Posters   :", posters)

    # Test Top 10 #1 AVPlay
    slug = ws.ev("document.querySelector('#view-home .card.focused') ? document.querySelector('#view-home .card.focused').getAttribute('data-slug') : ''")
    if slug:
        ws.ev("window.TanTV.openDetail('%s')" % slug)
        for _ in range(25):
            if ws.ev("window.TanTV.getState().detailServers.length > 0"):
                break
            time.sleep(0.4)
        ws.ev("window.TanTV.handleKeyCode(13)")
        ps = {}
        for _ in range(30):
            ps = ws.ev("TPPlayer.getState()")
            if ps.get("avState") == "PLAYING" and ps.get("currentMs", 0) > 1500:
                break
            time.sleep(0.5)
        print("VOD AVPlay:", json.dumps(ps, ensure_ascii=False))
        ws.ev("TPPlayer.close(); window.TanTV.closeDetail();")
        time.sleep(0.8)

    # Test Live TV VTV1 -> VTV2
    ws.ev("window.TanTV.switchNavById('livetv')")
    for _ in range(25):
        if ws.ev("window.TanTV.getState().liveFilteredCount > 0"):
            break
        time.sleep(0.4)
    ch10 = ws.ev("(function(){var a=document.querySelectorAll('#livetv-grid .channel-name');var r=[];for(var i=0;i<Math.min(10,a.length);i++)r.push(a[i].textContent);return r;})()")
    print("LiveTV Top:", ch10)
    ws.ev("window.TanTV.handleKeyCode(13)")
    for _ in range(25):
        pl = ws.ev("TPPlayer.getState()")
        if pl.get("avState") == "PLAYING":
            time.sleep(1.0)
            break
        time.sleep(0.5)
    print("Live VTV1 :", json.dumps(ws.ev("TPPlayer.getState()"), ensure_ascii=False))
    ws.ev("TPPlayer.close(); localStorage.removeItem('tantv.history.v1'); localStorage.removeItem('tantv.taste.v1'); window.TanTV.switchNavById('home');")

    print("JS Errors :", ws.errors)
    ws.sock.close()
    if ws.errors:
        raise SystemExit("Test failed due to JS runtime exceptions")
    print("\nALL TV SMOKE TESTS PASSED!")


def usage():
    print(__doc__.strip())
    sys.exit(1)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        usage()
    cmd = sys.argv[1]
    ip = sys.argv[2]
    if cmd == "check":
        cmd_check(ip)
    elif cmd == "install":
        wgt = sys.argv[3] if len(sys.argv) > 3 else DEFAULT_WGT
        cmd_install(ip, wgt)
    elif cmd == "kill":
        cmd_kill(ip)
    elif cmd == "debug":
        cmd_debug(ip)
    elif cmd == "test":
        cmd_test(ip)
    else:
        usage()
