"""Cross-check GoveeProtocol.swift against smokkelaar's Python (the H70B3 reference).

Usage: check.py <smokkelaar clone>/custom_components/govee_led_control <dir with swift.txt, orient*.png, effect*.bin>
Run it through run.sh, which builds the Swift side first.
"""
import sys, importlib.util, re, struct, zlib
comp = sys.argv[1]; d = sys.argv[2]
def load(name):
    spec = importlib.util.spec_from_file_location(name, f"{comp}/{name}.py")
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
crypto = load("crypto")
swift = dict(l.split(" ", 1) if " " in l else (l.strip(), "") for l in open(f"{d}/swift.txt").read().splitlines())
bad = 0
def eq(k, v):
    global bad
    ok = swift.get(k, "").strip() == v
    bad += not ok
    print(("OK  " if ok else "BAD ") + k)
for n in [0, 1, 4, 15, 16, 17, 20, 32, 137, 509]:
    plain = bytes((i * 37 + 11) % 256 for i in range(n))
    eq(f"protect{n}", crypto.protect(plain, crypto.PAIRING_KEY).hex())
# The replayed session commands live in h70b3_ble.py, which imports Home Assistant and bleak, so
# read them from its source instead of importing it.
ble = open(f"{comp}/h70b3_ble.py").read()
def captured(name):
    m = re.search(name + r'\s*=\s*bytes\.fromhex\(\s*"([0-9A-Fa-f ]+)"', ble)
    assert m, f"{name} not found in h70b3_ble.py"
    return bytes.fromhex(m.group(1))
hs1 = captured("HANDSHAKE_1")
eq("hs1", crypto.protect(hs1, crypto.PAIRING_KEY).hex())
eq("plain_hs1", hs1.hex())
eq("plain_hs2", captured("HANDSHAKE_2").hex())
eq("plain_devinfo", captured("DEVICE_INFO_REQUEST").hex())
eq("plain_capability", captured("CAPABILITY_REQUEST").hex())
assert 'checked_frame(b"\\xAA\\x60\\x01")' in ble, "session start AA 60 01 changed upstream"
# protocol module uses relative import of .const: emulate
import types
pkg = types.ModuleType("pkg"); pkg.__path__ = [comp]; sys.modules["pkg"] = pkg
spec = importlib.util.spec_from_file_location("pkg.const", f"{comp}/const.py"); c = importlib.util.module_from_spec(spec); sys.modules["pkg.const"] = c; spec.loader.exec_module(c)
spec = importlib.util.spec_from_file_location("pkg.h70b3_protocol", f"{comp}/h70b3_protocol.py"); p = importlib.util.module_from_spec(spec); sys.modules["pkg.h70b3_protocol"] = p; spec.loader.exec_module(p)
eq("plain_session", p.checked_frame(b"\xAA\x60\x01").hex())
eq("keepalive", p.checked_frame(b"\xAA").hex())
eq("activate", p.checked_frame(bytes((0x33, 0x05, 0x0A, 0xFE))).hex())
# decode swift PNGs and compare pixels to the python orientation demo / generic corners
for w in (20, 60):
    png = open(f"{d}/orient{w}.png", "rb").read()
    assert png[:8] == b"\x89PNG\r\n\x1a\n"
    pos, idat = 8, b""
    while pos < len(png):
        ln, = struct.unpack(">I", png[pos:pos+4]); kind = png[pos+4:pos+8]; data = png[pos+8:pos+8+ln]
        crc, = struct.unpack(">I", png[pos+8+ln:pos+12+ln]); assert crc == zlib.crc32(kind + data), kind
        if kind == b"IHDR": print("IHDR", struct.unpack(">IIBBBBB", data))
        if kind == b"IDAT": idat += data
        pos += 12 + ln
    raw = zlib.decompress(idat)  # checks zlib header + adler32
    h = 26; rows = [raw[y*(1+w*3)+1:(y+1)*(1+w*3)] for y in range(h)]
    px = [tuple(rows[y][x*3:x*3+3]) for y in range(h) for x in range(w)]
    if w == 20:
        ok = px == list(p.make_orientation_demo()); bad += not ok; print(("OK  " if ok else "BAD ") + "png20 pixels == make_orientation_demo")
    print(f"png{w}: corners", px[0], px[w-1], px[(h-1)*w], px[h*w-1], "lit", sum(1 for q in px if q != (0,0,0)))
    # python packetizer over swift's effect bytes, compare packets
    effect = open(f"{d}/effect{w}.bin", "rb").read()
    # rebuild effect with python from the same PNG bytes
    pre = bytes((0x5F,)) + bytes((1,1,1,100,0,0,1))
    inner = bytes((0,)) + struct.pack("<H", len(png)) + png + bytes.fromhex("00 00 64 01 F4 01 00 00")
    pyeffect = pre + struct.pack("<H", len(inner)) + inner + bytes((0,))
    ok = pyeffect == effect; bad += not ok; print(("OK  " if ok else "BAD ") + f"effect{w}")
    orig = p.build_effect_bytes
    p.build_effect_bytes = lambda colors, brightness=100: effect
    for size in (137, 20):
        pk = p.build_upload_packets([(0,0,0)]*520, packet_size=size)
        eq(f"packets{w}_{size}", ",".join(x.hex() for x in pk))
    p.build_effect_bytes = orig
# The lightmoji#5 brightness pattern must match tools/brightness-test/make.ts's layout.json exactly.
import json, os
layout_path = os.path.join(d, "layout.json")
if os.path.exists(layout_path):
    grid = json.load(open(layout_path))["pixels"]
    expected = "".join("%02x%02x%02x" % tuple(px) for row in grid for px in row)
    eq("brightness", expected)
else:
    print("SKIP brightness (no layout.json)")
print("FAILURES", bad)
sys.exit(1 if bad else 0)
