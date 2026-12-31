# Curtain BLE probe

A tiny SwiftUI iOS app that answers "can we talk to the Govee curtain (H70B5, 60×26) over Bluetooth
without the Govee app?" (lightmoji#11). It does: yes, with the same protocol as the H70B3 that
[smokkelaar/govee-individual-led-control](https://github.com/smokkelaar/govee-individual-led-control)
reverse-engineered. The results are on #11.

It scans, logs every Govee device it hears, connects to the curtain and logs its whole GATT table.
Only when asked by launch argument does it run the session handshake and upload one picture.

## Build and run

Needs Xcode and [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`). The
Xcode project is generated, not committed.

```bash
cd tools/curtain-ble
xcodegen generate
D=00008120-000268DA26F3C01E   # the iPhone's UDID: xcrun devicectl list devices
xcodebuild -project CurtainProbe.xcodeproj -scheme CurtainProbe -destination id=$D \
  -derivedDataPath build -allowProvisioningUpdates -allowProvisioningDeviceRegistration -quiet build
xcrun devicectl device install app --device $D build/Build/Products/Debug-iphoneos/CurtainProbe.app

# scan + GATT dump (read only); the log comes back on stdout
timeout 90 xcrun devicectl device process launch --console --terminate-existing --device $D \
  ai.iamclaudia.curtainprobe -- -scanSeconds 30
```

The first launch asks for Bluetooth access: someone taps Allow on the phone (or WebDriverAgent does,
see the `driving-test-devices` skill). Every line also goes to os_log (subsystem
`ai.iamclaudia.curtainprobe`) and to `Documents/probe.log` in the app's container.

Signing uses the 3VOtech team (`6J89UB9G96`), whose wildcard profile already covers the test
phones. The personal team (`W5XVSBSUH2`) fails until its new Program License Agreement is accepted on
developer.apple.com.

## Launch arguments

Put them after `--`; they land in `UserDefaults`.

| Argument | Default | What it does |
| --- | --- | --- |
| `-target <name>` | `Govee_H70B5_5183` | advertised name to connect to |
| `-scanSeconds <s>` | `15` | how long to scan |
| `-connect NO` | `YES` | scan only, don't connect |
| `-handshake YES` | `NO` | run the authenticated session (changes nothing visible) |
| `-sendFrame YES` | `NO` | handshake, then upload and show one picture |
| `-pattern <name>` | `orientation` | `orientation`: 3×3 squares, red top left, green top right, blue bottom left, white bottom right. `brightness`: the lightmoji#5 test pattern (`tools/brightness-test`) |
| `-frameWidth` / `-frameHeight` | `60` / `26` | picture size (the H70B3 is 20×26) |
| `-brightness <1-100>` | `50` | whole-picture brightness byte in the upload |
| `-show <file>` | | handshake, then play a show file from the app's `Documents` (`tools/color-cycle/layout.json`, copied by `tools/color-cycle/play.sh`): each step uploaded, then held with a keepalive every second; quits when done |
| `-gif <file>` | | handshake, then upload a 60×26 GIF (under 15 KB) from the app's `Documents` once and show it; checks the curtain still answers, then quits. `gif.sh <name>.gif` copies the file and runs it. The curtain then loops it by itself |

## Safety

- It writes nothing unless `-handshake` or `-sendFrame` is given. Without them it only scans, reads
  readable characteristics and disconnects.
- **`-gif` works on the H70B5** (Dec 31, 2026, lightmoji#12): `5D` and then the whole GIF, in the same
  `A4` packets as a picture. The payload came from a report about another curtain, an H70B6. Proven
  with two GIFs of full, opaque frames and one global palette, up to 54 frames and 13.8 KB. The same
  report froze that curtain once with a wrongly packed PNG, so a GIF of another kind (partial frames,
  over 15 KB) gets its first try on a day when a frozen curtain costs nothing.
- Every other command it writes comes from smokkelaar's proven H70B3 code. The one difference is the
  picture's compression: Apple's deflate packs the PNG a few bytes differently from Python's zlib
  (97 vs 94 bytes for their 20×26 demo), so the pixels match but the PNG bytes don't. The curtain
  accepts it. Don't add commands that aren't understood there.
- **Never write to the second service (`02F00000-…-FE00`).** It looks like Govee's vendor/OTA
  service (its `FF02` reads `ntf_enable`).
- The curtain takes one central at a time and stops advertising while one is connected. Close the
  Govee app (or turn that phone's Bluetooth off), and disconnect nRF Connect, before running it.
- A picture replaces whatever scene was playing; pick the scene again in the Govee app afterwards.

## Protocol (from smokkelaar's `custom_components/govee_led_control`)

- Service `00010203-0405-0607-0809-0a0b0c0d1910`: write `…2b11` (write without response), notify
  `…2b10`.
- Every write is encrypted on its own: AES-128-ECB over the full 16-byte blocks, RC4 over the tail,
  fresh state each time (`crypto.py`).
- Session (`h70b3_ble.py`): `E7 01` with the fixed pairing key `MakingLifeSmarte`, whose answer
  carries a 16-byte session key, then `E7 02`, then with the session key `AA 60 01`, `33 09` device
  info, `AC 03` capability (answers `AC 00`…`AC FF`), and an `AA` keepalive.
- 20-byte commands are a body padded to 19 bytes plus an XOR checksum.
- A picture (`h70b3_protocol.py`) is an RGB8 PNG inside a "0x5F static painting" effect (with a
  brightness byte), split into `A4` packets of at most 137 bytes, each with an XOR checksum. The
  device acknowledges with `A4 58`; then `33 05 0A FE` shows it (answer `33 05`).

`GoveeProtocol.swift` ports all of it. `xcheck/run.sh <smokkelaar clone>` checks the port against
their Python (encryption at every block boundary, every command constant, the PNG's pixels and
CRCs, effect, packets) and the brightness pattern against `tools/brightness-test/make.ts`. It needs
Xcode's `swiftc`, `bun` and `uv`, plus a clone of
https://github.com/smokkelaar/govee-individual-led-control (last checked against commit `2f0dffa`).
