import Foundation
let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
for n in [0, 1, 4, 15, 16, 17, 20, 32, 137, 509] {
  let plain = Data((0..<n).map { UInt8(($0 * 37 + 11) % 256) })
  let c = Govee.protect(plain, key: Govee.pairingKey)
  precondition(Govee.unprotect(c, key: Govee.pairingKey) == plain)
  print("protect\(n) \(c.map { String(format: "%02x", $0) }.joined())")
}
print("hs1 \(Govee.protect(Govee.handshake1, key: Govee.pairingKey).map { String(format: "%02x", $0) }.joined())")
for (name, frame) in [("plain_hs1", Govee.handshake1), ("plain_hs2", Govee.handshake2), ("plain_session", Govee.sessionStart), ("plain_devinfo", Govee.deviceInfoRequest), ("plain_capability", Govee.capabilityRequest)] {
  print("\(name) \(frame.map { String(format: "%02x", $0) }.joined())")
}
print("keepalive \(Govee.keepalive.map { String(format: "%02x", $0) }.joined())")
print("activate \(Govee.activate.map { String(format: "%02x", $0) }.joined())")
for (w, h) in [(20, 26), (60, 26)] {
  let png = Govee.png(width: w, height: h, colors: Govee.orientationFrame(width: w, height: h))
  try! png.write(to: URL(fileURLWithPath: "\(out)/orient\(w).png"))
  let effect = Govee.effectBytes(png: png, brightness: 100)
  try! effect.write(to: URL(fileURLWithPath: "\(out)/effect\(w).bin"))
  for size in [137, 20] {
    let packets = Govee.uploadPackets(effect: effect, packetSize: size)
    print("packets\(w)_\(size) " + packets.map { $0.map { String(format: "%02x", $0) }.joined() }.joined(separator: ","))
  }
}
let bright = Govee.brightnessFrame()
print("brightness " + bright.map { String(format: "%02x%02x%02x", $0.0, $0.1, $0.2) }.joined())
