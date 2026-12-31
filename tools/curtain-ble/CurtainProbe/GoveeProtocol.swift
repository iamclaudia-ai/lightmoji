import CommonCrypto
import Compression
import Foundation

/// The H70B3 Bluetooth protocol as reverse-engineered by smokkelaar/govee-individual-led-control
/// (custom_components/govee_led_control: crypto.py, h70b3_protocol.py, h70b3_ble.py).
/// Ported byte for byte so we can find out whether the H70B5 speaks it too.
enum Govee {
  static let writeUUID = "00010203-0405-0607-0809-0A0B0C0D2B11"
  static let notifyUUID = "00010203-0405-0607-0809-0A0B0C0D2B10"

  /// Key for the two E7 handshake frames; the device answers the first with a session key.
  static let pairingKey = Data("MakingLifeSmarte".utf8)

  // Captured from Govee Home by smokkelaar and replayed in fresh sessions there.
  static let handshake1 = hex("E7 01 A0 75 49 61 24 4E 6A 32 19 A7 FF F4 A6 10 E0 CA FF FF")
  static let handshake2 = hex("E7 02 EF 85 BB AE 5D 1E 94 5C 37 13 8B ED AB 9F B0 44 32 A1")
  static let deviceInfoRequest = hex("33 09 08 38 0A 06 01 02 00 1D 08 EA 07 8A 82 92 6A 00 00 0D")
  static let capabilityRequest = hex("AC 03 03 41 39 40 00 00 00 00 00 00 00 00 00 00 00 00 00 94")
  static let sessionStart = checkedFrame([0xAA, 0x60, 0x01])
  static let keepalive = checkedFrame([0xAA])
  /// Shows the uploaded DIY image (sent after the device acknowledges the upload with A4 58).
  static let activate = checkedFrame([0x33, 0x05, 0x0A, 0xFE])

  // MARK: Framing

  static func hex(_ string: String) -> Data {
    Data(string.split(separator: " ").map { UInt8($0, radix: 16)! })
  }

  static func xor(_ bytes: some Sequence<UInt8>) -> UInt8 {
    bytes.reduce(0, ^)
  }

  static func withChecksum(_ body: [UInt8]) -> Data {
    Data(body + [xor(body)])
  }

  /// A 20-byte command: the body padded with zeros to 19 bytes, then its XOR checksum.
  static func checkedFrame(_ body: [UInt8]) -> Data {
    precondition(body.count <= 19)
    return withChecksum(body + [UInt8](repeating: 0, count: 19 - body.count))
  }

  static func checksumValid(_ frame: Data) -> Bool {
    guard let last = frame.last else { return false }
    return xor(frame.dropLast()) == last
  }

  // MARK: Transport protection

  /// AES-128-ECB over the whole 16-byte blocks, RC4 over the tail, with fresh state per write.
  static func crypt(_ data: Data, key: Data, encrypt: Bool) -> Data {
    precondition(key.count == 16)
    let full = data.count - data.count % 16
    var out = Data()
    if full > 0 {
      out.append(aesECB(data.prefix(full), key: key, encrypt: encrypt))
    }
    if full < data.count {
      out.append(rc4(data.suffix(from: data.startIndex + full), key: key))
    }
    return out
  }

  static func protect(_ data: Data, key: Data) -> Data { crypt(data, key: key, encrypt: true) }
  static func unprotect(_ data: Data, key: Data) -> Data { crypt(data, key: key, encrypt: false) }

  static func rc4(_ data: Data, key: Data) -> Data {
    let k = [UInt8](key)
    var s = [UInt8](0...255)
    var j = 0
    for i in 0..<256 {
      j = (j + Int(s[i]) + Int(k[i % k.count])) & 0xFF
      s.swapAt(i, j)
    }
    var i = 0
    j = 0
    return Data(data.map { byte in
      i = (i + 1) & 0xFF
      j = (j + Int(s[i])) & 0xFF
      s.swapAt(i, j)
      return byte ^ s[(Int(s[i]) + Int(s[j])) & 0xFF]
    })
  }

  static func aesECB(_ data: Data, key: Data, encrypt: Bool) -> Data {
    var out = Data(count: data.count)
    var moved = 0
    let input = [UInt8](data)
    let keyBytes = [UInt8](key)
    let status = out.withUnsafeMutableBytes { outPtr in
      CCCrypt(
        CCOperation(encrypt ? kCCEncrypt : kCCDecrypt),
        CCAlgorithm(kCCAlgorithmAES),
        CCOptions(kCCOptionECBMode),
        keyBytes, keyBytes.count, nil,
        input, input.count,
        outPtr.baseAddress, data.count, &moved)
    }
    precondition(status == kCCSuccess, "CCCrypt failed: \(status)")
    return out
  }

  // MARK: DIY image (h70b3_protocol.py)

  /// A minimal RGB8 PNG of `width`×`height`, row-major colors.
  static func png(width: Int, height: Int, colors: [(UInt8, UInt8, UInt8)]) -> Data {
    precondition(colors.count == width * height)
    var raw = [UInt8]()
    for y in 0..<height {
      raw.append(0)  // filter: none
      for x in 0..<width {
        let c = colors[y * width + x]
        raw += [c.0, c.1, c.2]
      }
    }
    var ihdr = Data()
    ihdr.appendBE32(UInt32(width))
    ihdr.appendBE32(UInt32(height))
    ihdr.append(contentsOf: [8, 2, 0, 0, 0])  // 8 bits, truecolor, deflate, no filter, no interlace
    var out = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
    out.append(pngChunk("IHDR", ihdr))
    out.append(pngChunk("IDAT", zlib(Data(raw))))
    out.append(pngChunk("IEND", Data()))
    return out
  }

  static func pngChunk(_ kind: String, _ data: Data) -> Data {
    let kindBytes = Data(kind.utf8)
    var out = Data()
    out.appendBE32(UInt32(data.count))
    out.append(kindBytes)
    out.append(data)
    out.appendBE32(crc32(kindBytes + data))
    return out
  }

  /// A zlib stream: header, raw deflate from the Compression framework, Adler-32.
  static func zlib(_ data: Data) -> Data {
    let capacity = data.count + 1024
    var deflated = [UInt8](repeating: 0, count: capacity)
    let size = data.withUnsafeBytes { src in
      compression_encode_buffer(
        &deflated, capacity, src.bindMemory(to: UInt8.self).baseAddress!, data.count, nil,
        COMPRESSION_ZLIB)
    }
    precondition(size > 0, "deflate failed")
    var out = Data([0x78, 0x9C])
    out.append(contentsOf: deflated.prefix(size))
    out.appendBE32(adler32(data))
    return out
  }

  static func adler32(_ data: Data) -> UInt32 {
    var a: UInt32 = 1
    var b: UInt32 = 0
    for byte in data {
      a = (a + UInt32(byte)) % 65521
      b = (b + a) % 65521
    }
    return b << 16 | a
  }

  static let crcTable: [UInt32] = (0..<256).map { n in
    var c = UInt32(n)
    for _ in 0..<8 { c = c & 1 != 0 ? 0xEDB8_8320 ^ (c >> 1) : c >> 1 }
    return c
  }

  static func crc32(_ data: Data) -> UInt32 {
    var c: UInt32 = 0xFFFF_FFFF
    for byte in data { c = crcTable[Int((c ^ UInt32(byte)) & 0xFF)] ^ (c >> 8) }
    return c ^ 0xFFFF_FFFF
  }

  /// Protocol 0x5F static painting: one PNG layer plus the fixed trailer from the capture.
  static func effectBytes(png: Data, brightness: UInt8) -> Data {
    precondition((1...100).contains(brightness))
    var inner = Data([0x00])  // layer type: painting
    inner.appendLE16(UInt16(png.count))
    inner.append(png)
    inner.append(contentsOf: [0x00, 0x00, 0x64, 0x01, 0xF4, 0x01, 0x00, 0x00])
    var layer = Data()
    layer.appendLE16(UInt16(inner.count))
    layer.append(inner)
    var effect = Data([0x5F, 1, 1, 1, brightness, 0, 0, 1])
    effect.append(layer)
    effect.append(0)
    return effect
  }

  /// An animation: 0x5D and then the whole GIF file, which the curtain loops by itself (reported
  /// for the H70B6 on lightmoji#12, proven on ours Dec 31, 2026). Nil unless it's a 60×26 GIF89a under 15 KB.
  static func gifEffect(_ gif: Data) -> Data? {
    let b = [UInt8](gif)
    guard b.count > 13, b.count < 15_000, b.starts(with: Array("GIF89a".utf8)), b.last == 0x3B,
      b[6] == 60, b[7] == 0, b[8] == 26, b[9] == 0
    else { return nil }
    return Data([0x5D]) + gif
  }

  /// Splits the effect into A4/58 packets like Govee's makeSendBytesMtu, each with an XOR checksum.
  static func uploadPackets(effect: Data, packetSize: Int) -> [Data] {
    precondition(packetSize >= 20)
    let e = [UInt8](effect)
    let firstCapacity = packetSize - 8
    let nextCapacity = packetSize - 4
    if e.count <= firstCapacity {
      return [
        withChecksum([0xA4, 0, 0, 1, 2, 0, 0x58] + e),
        withChecksum([0xA4, 0xFF, 0xFF]),
      ]
    }
    let remaining = e.count - firstCapacity
    let remainder = remaining % nextCapacity
    let count = remaining / nextCapacity + 1 + (remainder > 0 ? 1 : 0)
    var packets = [
      withChecksum(
        [0xA4, 0, 0, 1, UInt8(count & 0xFF), UInt8(count >> 8), 0x58] + e[0..<firstCapacity])
    ]
    for index in 1..<count {
      let start = firstCapacity + (index - 1) * nextCapacity
      if index == count - 1 {
        let length = remainder > 0 ? remainder : nextCapacity
        packets.append(withChecksum([0xA4, 0xFF, 0xFF] + e[start..<(start + length)]))
      } else {
        packets.append(
          withChecksum(
            [0xA4, UInt8(index & 0xFF), UInt8(index >> 8)] + e[start..<(start + nextCapacity)]))
      }
    }
    return packets
  }

  /// smokkelaar's orientation demo, sized to any grid: 3×3 corner blocks, red top left,
  /// green top right, blue bottom left, white bottom right, everything else off.
  static func orientationFrame(width: Int, height: Int) -> [(UInt8, UInt8, UInt8)] {
    var colors = [(UInt8, UInt8, UInt8)](repeating: (0, 0, 0), count: width * height)
    let corners: [(Int, Int, (UInt8, UInt8, UInt8))] = [
      (0, 0, (255, 0, 0)),
      (width - 3, 0, (0, 255, 0)),
      (0, height - 3, (0, 0, 255)),
      (width - 3, height - 3, (255, 255, 255)),
    ]
    for (sx, sy, color) in corners {
      for y in sy..<(sy + 3) {
        for x in sx..<(sx + 3) { colors[y * width + x] = color }
      }
    }
    return colors
  }
}

extension Data {
  mutating func appendBE32(_ v: UInt32) {
    append(contentsOf: [UInt8(v >> 24), UInt8(v >> 16 & 0xFF), UInt8(v >> 8 & 0xFF), UInt8(v & 0xFF)])
  }

  mutating func appendLE16(_ v: UInt16) {
    append(contentsOf: [UInt8(v & 0xFF), UInt8(v >> 8)])
  }

  var hex: String { map { String(format: "%02X", $0) }.joined(separator: " ") }
}

extension Govee {
  /// The lightmoji#5 brightness test (tools/brightness-test/make.ts), pixel for pixel: 16 bands,
  /// stripes red, green, blue, white at 0,17…255 and dark white at 0,2…30, ticks under bands 4/8/12/16.
  static func brightnessFrame() -> [(UInt8, UInt8, UInt8)] {
    let width = 60
    let height = 26
    var colors = [(UInt8, UInt8, UInt8)](repeating: (0, 0, 0), count: width * height)
    func bandStart(_ i: Int) -> Int { i * width / 16 }
    let stripes: [(Int) -> (UInt8, UInt8, UInt8)] = [
      { (UInt8($0 * 17), 0, 0) },
      { (0, UInt8($0 * 17), 0) },
      { (0, 0, UInt8($0 * 17)) },
      { (UInt8($0 * 17), UInt8($0 * 17), UInt8($0 * 17)) },
      { (UInt8($0 * 2), UInt8($0 * 2), UInt8($0 * 2)) },
    ]
    for (s, color) in stripes.enumerated() {
      for band in 0..<16 {
        for x in bandStart(band)..<bandStart(band + 1) {
          for y in (s * 5)..<(s * 5 + 4) { colors[y * width + x] = color(band) }
        }
      }
    }
    for band in [3, 7, 11, 15] {
      let x = bandStart(band) + (bandStart(band + 1) - bandStart(band) - 1) / 2
      colors[25 * width + x] = (68, 68, 68)
    }
    return colors
  }
}
