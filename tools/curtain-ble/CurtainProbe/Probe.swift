import CoreBluetooth
import Foundation
import os

/// Scans for Govee devices, dumps the curtain's GATT table, and (only when asked) runs the
/// H70B3 session handshake and sends one test frame. Every line goes to stdout (devicectl
/// --console), os_log (subsystem ai.iamclaudia.curtainprobe) and Documents/probe.log.
@MainActor
final class Probe: NSObject, ObservableObject {
  @Published var lines: [String] = []
  @Published var state = "idle"

  let options: Options
  private var central: CBCentralManager!
  private var target: CBPeripheral?
  private var seen: [UUID: String] = [:]
  private var others: [UUID: String] = [:]
  private var pendingDiscovery = 0
  private var gattDone: CheckedContinuation<Void, Never>?
  private var poweredOn: CheckedContinuation<Void, Never>?
  private var writeChar: CBCharacteristic?
  private var notifyChar: CBCharacteristic?
  private var inbox: [Data] = []
  private var inboxWaiter: CheckedContinuation<Data?, Never>?
  private let logger = Logger(subsystem: "ai.iamclaudia.curtainprobe", category: "probe")
  private let logURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    .appendingPathComponent("probe.log")

  struct Options {
    var target = "Govee_H70B5_5183"
    var scanSeconds = 15.0
    var connect = true
    var handshake = false
    var sendFrame = false
    var frameWidth = 60
    var frameHeight = 26
    var brightness: UInt8 = 50
    var pattern = "orientation"
    /// A show file (tools/color-cycle/layout.json) in the app's Documents: play every step in order.
    var show: String?
    /// A 60×26 GIF in the app's Documents: upload it once and leave it looping on the curtain.
    var gif: String?
    /// One command (a show or a GIF): start as soon as the curtain is heard, and quit when done.
    var oneShot: Bool { show != nil || gif != nil }

    static func fromLaunchArguments() -> Options {
      let d = UserDefaults.standard
      var o = Options()
      if let t = d.string(forKey: "target") { o.target = t }
      if d.object(forKey: "scanSeconds") != nil { o.scanSeconds = d.double(forKey: "scanSeconds") }
      if d.object(forKey: "connect") != nil { o.connect = d.bool(forKey: "connect") }
      o.handshake = d.bool(forKey: "handshake")
      o.sendFrame = d.bool(forKey: "sendFrame")
      if let p = d.string(forKey: "pattern") { o.pattern = p }
      o.show = d.string(forKey: "show")
      o.gif = d.string(forKey: "gif")
      if d.object(forKey: "frameWidth") != nil { o.frameWidth = d.integer(forKey: "frameWidth") }
      if d.object(forKey: "frameHeight") != nil { o.frameHeight = d.integer(forKey: "frameHeight") }
      if d.object(forKey: "brightness") != nil {
        o.brightness = UInt8(max(1, min(100, d.integer(forKey: "brightness"))))
      }
      return o
    }
  }

  init(options: Options) {
    self.options = options
    super.init()
    try? Data().write(to: logURL)
  }

  func log(_ message: String) {
    let stamp = ISO8601DateFormatter.string(
      from: Date(), timeZone: .current, formatOptions: [.withTime, .withColonSeparatorInTime])
    let line = "\(stamp) \(message)"
    lines.append(line)
    print("[probe] \(line)")
    logger.log("\(message, privacy: .public)")
    if let handle = try? FileHandle(forWritingTo: logURL) {
      handle.seekToEndOfFile()
      handle.write(Data((line + "\n").utf8))
      try? handle.close()
    }
  }

  // MARK: Run

  func run() async {
    log(
      "options: target=\(options.target) scan=\(options.scanSeconds)s connect=\(options.connect) handshake=\(options.handshake) sendFrame=\(options.sendFrame) show=\(options.show ?? "-") gif=\(options.gif ?? "-") frame=\(options.frameWidth)x\(options.frameHeight) brightness=\(options.brightness)"
    )
    state = "waiting for Bluetooth"
    await withCheckedContinuation { c in
      poweredOn = c
      central = CBCentralManager(delegate: self, queue: .main)
    }

    state = "scanning"
    log("SCAN start (\(options.scanSeconds)s, all devices, Govee ones logged in full)")
    let connected = central.retrieveConnectedPeripherals(withServices: [
      CBUUID(string: "00010203-0405-0607-0809-0A0B0C0D1910"),
    ])
    for p in connected { log("already connected to this phone: \(p.name ?? "?") \(p.identifier)") }
    central.scanForPeripherals(
      withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
    // A show or a GIF stops scanning as soon as the curtain is heard, so it starts without waiting.
    let scanEnd = Date().addingTimeInterval(options.scanSeconds)
    while Date() < scanEnd && !(options.oneShot && target != nil) {
      try? await Task.sleep(for: .milliseconds(250))
    }
    central.stopScan()
    log("SCAN done: \(seen.count) Govee device(s), \(others.count) other device(s)")
    let named = others.values.filter { !$0.hasPrefix("-") }.sorted()
    log("OTHER named devices: \(named.joined(separator: " | "))")
    let unnamed = Dictionary(grouping: others.values.filter { $0.hasPrefix("-") }, by: { $0 }).map { "\($0.key)×\($0.value.count)" }.sorted()
    log("OTHER unnamed by company: \(unnamed.joined(separator: " "))")

    guard options.connect else { return finish("scan only") }
    guard let target else { return finish("target \(options.target) not seen: is another phone connected to it?") }

    state = "connecting"
    log("CONNECT \(target.identifier)")
    let timeout = Task { [weak self] in
      try? await Task.sleep(for: .seconds(30))
      guard let self, let c = self.gattDone else { return }
      self.log("CONNECT/DISCOVERY timed out after 30s (pending=\(self.pendingDiscovery))")
      self.gattDone = nil
      c.resume()
    }
    await withCheckedContinuation { c in
      gattDone = c
      target.delegate = self
      central.connect(target)
    }
    timeout.cancel()
    guard target.state == .connected else { return finish("connection failed") }
    log(
      "max write: withoutResponse=\(target.maximumWriteValueLength(for: .withoutResponse)) withResponse=\(target.maximumWriteValueLength(for: .withResponse))"
    )
    log("GATT DUMP DONE")

    if options.handshake || options.sendFrame || options.oneShot {
      await session(target)
    }
    central.cancelPeripheralConnection(target)
    finish("done")
    if options.oneShot {
      // Quit, so `devicectl … --console` returns when the show or the upload ends.
      try? await Task.sleep(for: .milliseconds(500))
      exit(0)
    }
  }

  private func finish(_ why: String) {
    state = why
    log("FINISHED: \(why)")
  }

  // MARK: H70B3 session

  private func session(_ p: CBPeripheral) async {
    guard let writeChar, let notifyChar else {
      log("SESSION skipped: no H70B3 write/notify characteristics on this device")
      return
    }
    state = "handshake"
    p.setNotifyValue(true, for: notifyChar)
    try? await Task.sleep(for: .milliseconds(500))

    log("SESSION E7 01 (pairing key)")
    write(Govee.handshake1, key: Govee.pairingKey, to: p, char: writeChar)
    guard let r1 = await nextPlain(key: Govee.pairingKey, prefix: [0xE7, 0x01]) else {
      return log("SESSION no E7 01 answer: protocol differs (or encryption key differs)")
    }
    let sessionKey = r1.subdata(in: r1.startIndex + 2..<r1.startIndex + 18)
    log("SESSION got session key (\(sessionKey.count) bytes)")

    write(Govee.handshake2, key: Govee.pairingKey, to: p, char: writeChar)
    guard await nextPlain(key: Govee.pairingKey, prefix: [0xE7, 0x02]) != nil else {
      return log("SESSION no E7 02 answer")
    }
    let steps: [(String, Data, [UInt8])] = [
      ("AA 60 01", Govee.sessionStart, [0xAA, 0x60, 0x01]),
      ("33 09 device info", Govee.deviceInfoRequest, [0x33, 0x09]),
    ]
    for (name, frame, prefix) in steps {
      log("SESSION \(name)")
      write(frame, key: sessionKey, to: p, char: writeChar)
      guard await nextPlain(key: sessionKey, prefix: prefix) != nil else {
        return log("SESSION no answer to \(name)")
      }
    }
    log("SESSION AC 03 capability")
    write(Govee.capabilityRequest, key: sessionKey, to: p, char: writeChar)
    while true {
      guard let cap = await nextPlain(key: sessionKey, prefix: [0xAC], timeout: 8) else {
        return log("SESSION capability answers stopped before AC FF")
      }
      if cap.starts(with: [0xAC, 0xFF]) { break }
    }
    write(Govee.keepalive, key: sessionKey, to: p, char: writeChar)
    guard await nextPlain(key: sessionKey, prefix: [0xAA, 0x00]) != nil else {
      return log("SESSION no keepalive answer")
    }
    log("SESSION ESTABLISHED: the H70B3 handshake works on this device")

    if let show = options.show {
      await playShow(named: show, p, char: writeChar, key: sessionKey)
    } else if let gif = options.gif {
      await sendGIF(named: gif, p, char: writeChar, key: sessionKey)
    } else if options.sendFrame {
      await sendFrame(p, char: writeChar, key: sessionKey)
    }
  }

  private func sendFrame(_ p: CBPeripheral, char: CBCharacteristic, key: Data) async {
    state = "sending frame"
    let w = options.frameWidth
    let h = options.frameHeight
    if options.pattern == "brightness" && (w, h) != (60, 26) {
      return log("FRAME skipped: the brightness pattern is 60x26 only (got \(w)x\(h))")
    }
    let colors = options.pattern == "brightness" ? Govee.brightnessFrame() : Govee.orientationFrame(width: w, height: h)
    guard await upload(colors, width: w, height: h, brightness: options.brightness, label: options.pattern, p, char: char, key: key) else { return }
    log("FRAME ACTIVATED: look at the curtain")
    try? await Task.sleep(for: .seconds(2))
  }

  /// Uploads one picture and shows it. True once the curtain has answered the activation.
  private func upload(
    _ colors: [(UInt8, UInt8, UInt8)], width w: Int, height h: Int, brightness: UInt8, label: String,
    _ p: CBPeripheral, char: CBCharacteristic, key: Data, quiet: Bool = false
  ) async -> Bool {
    let png = Govee.png(width: w, height: h, colors: colors)
    let effect = Govee.effectBytes(png: png, brightness: brightness)
    return await upload(
      effect: effect, label: "\(w)x\(h) \(label): png=\(png.count)B", p, char: char, key: key, quiet: quiet)
  }

  /// Uploads a GIF from Documents, shows it, and checks that the curtain still answers.
  private func sendGIF(named name: String, _ p: CBPeripheral, char: CBCharacteristic, key: Data) async {
    let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
      .appendingPathComponent(name)
    guard let data = try? Data(contentsOf: url), let effect = Govee.gifEffect(data) else {
      return log("GIF skipped: \(name) isn't a 60x26 GIF89a under 15 KB in Documents")
    }
    state = "sending GIF"
    guard await upload(effect: effect, label: "GIF \(name): \(data.count)B", p, char: char, key: key) else { return }
    log("GIF ACTIVATED: look at the curtain")
    try? await Task.sleep(for: .seconds(3))
    write(Govee.keepalive, key: key, to: p, char: char)
    let alive = await nextPlain(key: key, prefix: [0xAA, 0x00]) != nil
    log(alive ? "GIF DONE: the curtain still answers" : "GIF WARNING: no keepalive answer after the upload")
  }

  /// Uploads an effect in A4 packets and activates it. True once the curtain has answered both.
  private func upload(
    effect: Data, label: String, _ p: CBPeripheral, char: CBCharacteristic, key: Data, quiet: Bool = false
  ) async -> Bool {
    let size = min(137, p.maximumWriteValueLength(for: .withoutResponse))
    let packets = Govee.uploadPackets(effect: effect, packetSize: size)
    log("FRAME \(label) effect=\(effect.count)B \(packets.count) packets of ≤\(size)B")
    for packet in packets {
      while !p.canSendWriteWithoutResponse { try? await Task.sleep(for: .milliseconds(5)) }
      p.writeValue(Govee.protect(packet, key: key), for: char, type: .withoutResponse)
      try? await Task.sleep(for: .milliseconds(17))
    }
    guard await nextPlain(key: key, prefix: [0xA4, 0x58], timeout: 8, quiet: quiet) != nil else {
      log("FRAME no A4 58 upload acknowledgement")
      return false
    }
    if !quiet { log("FRAME upload acknowledged, activating") }
    write(Govee.activate, key: key, to: p, char: char, quiet: quiet)
    guard await nextPlain(key: key, prefix: [0x33, 0x05], timeout: 8, quiet: quiet) != nil else {
      log("FRAME no 33 05 activation answer")
      return false
    }
    return true
  }

  // MARK: Show

  struct Show: Decodable {
    struct Canvas: Decodable { let width: Int; let height: Int }
    struct Step: Decodable {
      let step: Int
      let label: String
      let holdMs: Int
      /// [x, y, w, h, r, g, b] rects drawn on black, in order.
      let paint: [[Int]]
    }
    let canvas: Canvas
    let brightness: Int
    let steps: [Step]

    func colors(_ step: Step) -> [(UInt8, UInt8, UInt8)] {
      var grid = [(UInt8, UInt8, UInt8)](repeating: (0, 0, 0), count: canvas.width * canvas.height)
      for rect in step.paint where rect.count == 7 {
        let c = (UInt8(clamping: rect[4]), UInt8(clamping: rect[5]), UInt8(clamping: rect[6]))
        for y in max(0, rect[1])..<min(canvas.height, rect[1] + rect[3]) {
          for x in max(0, rect[0])..<min(canvas.width, rect[0] + rect[2]) {
            grid[y * canvas.width + x] = c
          }
        }
      }
      return grid
    }
  }

  /// Plays a show file step by step: upload, show, hold (with a keepalive every second, as smokkelaar
  /// does), next. Each step logs SHOW STEP with the time it went up, for matching against a video.
  private func playShow(named name: String, _ p: CBPeripheral, char: CBCharacteristic, key: Data) async {
    let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
      .appendingPathComponent(name)
    let show: Show
    do {
      show = try JSONDecoder().decode(Show.self, from: Data(contentsOf: url))
    } catch {
      return log("SHOW can't read \(url.lastPathComponent): \(error)")
    }
    let brightness = UInt8(max(1, min(100, show.brightness)))
    log("SHOW \(name): \(show.steps.count) steps, \(show.canvas.width)x\(show.canvas.height), brightness \(brightness)")
    state = "playing show"
    let started = Date()
    for step in show.steps {
      inbox.removeAll()
      let sent = Date()
      guard await upload(
        show.colors(step), width: show.canvas.width, height: show.canvas.height, brightness: brightness,
        label: "step \(step.step)", p, char: char, key: key, quiet: true)
      else {
        return log("SHOW STOPPED at step \(step.step): the curtain didn't answer")
      }
      let took = Int(Date().timeIntervalSince(sent) * 1000)
      log(String(format: "SHOW STEP %02d up at +%.1fs (upload %dms): %@", step.step, Date().timeIntervalSince(started), took, step.label))
      state = "step \(step.step) of \(show.steps.count - 1)"
      let holdEnd = Date().addingTimeInterval(Double(step.holdMs) / 1000)
      while true {
        let left = holdEnd.timeIntervalSinceNow
        if left <= 0 { break }
        try? await Task.sleep(for: .seconds(min(1, left)))
        if holdEnd.timeIntervalSinceNow > 0.2 {
          write(Govee.keepalive, key: key, to: p, char: char, quiet: true)
        }
      }
      guard p.state == .connected else { return log("SHOW STOPPED after step \(step.step): disconnected") }
    }
    log(String(format: "SHOW DONE: %d steps in %.1fs", show.steps.count, Date().timeIntervalSince(started)))
  }

  private func write(_ plain: Data, key: Data, to p: CBPeripheral, char: CBCharacteristic, quiet: Bool = false) {
    if !quiet { log("  → \(plain.hex)") }
    p.writeValue(Govee.protect(plain, key: key), for: char, type: .withoutResponse)
  }

  /// Next notification that decrypts to `prefix`, skipping others (all are logged).
  private func nextPlain(key: Data, prefix: [UInt8], timeout: Double = 6, quiet: Bool = false) async -> Data? {
    let deadline = Date().addingTimeInterval(timeout)
    while Date() < deadline {
      guard let cipher = await nextNotification(until: deadline) else { break }
      let plain = Govee.unprotect(cipher, key: key)
      let ok = Govee.checksumValid(plain)
      if !quiet || !ok { log("  ← \(plain.hex)\(ok ? "" : "  (checksum BAD; raw \(cipher.hex))")") }
      if plain.starts(with: prefix) && ok { return plain }
    }
    log("  (timeout waiting for \(Data(prefix).hex))")
    return nil
  }

  private func nextNotification(until deadline: Date) async -> Data? {
    if !inbox.isEmpty { return inbox.removeFirst() }
    let timer = Task { [weak self] in
      // A cancelled sleep throws; without this check the stale timer would wake the next waiter.
      guard (try? await Task.sleep(for: .seconds(max(0, deadline.timeIntervalSinceNow)))) != nil
      else { return }
      self?.deliver(nil)
    }
    defer { timer.cancel() }
    return await withCheckedContinuation { inboxWaiter = $0 }
  }

  private func deliver(_ data: Data?) {
    if let waiter = inboxWaiter {
      inboxWaiter = nil
      waiter.resume(returning: data)
    } else if let data {
      inbox.append(data)
    }
  }

  // MARK: GATT dump helpers

  static func describe(_ props: CBCharacteristicProperties) -> String {
    let names: [(CBCharacteristicProperties, String)] = [
      (.broadcast, "broadcast"), (.read, "read"), (.writeWithoutResponse, "writeNoResp"),
      (.write, "write"), (.notify, "notify"), (.indicate, "indicate"),
      (.authenticatedSignedWrites, "signedWrite"), (.extendedProperties, "extended"),
      (.notifyEncryptionRequired, "notifyEncrypted"), (.indicateEncryptionRequired, "indicateEncrypted"),
    ]
    return names.filter { props.contains($0.0) }.map(\.1).joined(separator: ",")
  }

  static func printable(_ data: Data) -> String {
    let s = String(decoding: data, as: UTF8.self)
    return s.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0.isPunctuation || $0 == " ") })
      && !s.isEmpty ? " \"\(s)\"" : ""
  }

  private func discoveryStep(_ delta: Int) {
    pendingDiscovery += delta
    if pendingDiscovery == 0, let c = gattDone {
      gattDone = nil
      c.resume()
    }
  }
}

extension Probe: CBCentralManagerDelegate {
  nonisolated func centralManagerDidUpdateState(_ central: CBCentralManager) {
    MainActor.assumeIsolated {
      let names = ["unknown", "resetting", "unsupported", "unauthorized", "poweredOff", "poweredOn"]
      log("Bluetooth state: \(names[safe: central.state.rawValue] ?? "\(central.state.rawValue)")")
      if central.state == .poweredOn, let c = poweredOn {
        poweredOn = nil
        c.resume()
      }
    }
  }

  nonisolated func centralManager(
    _ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
    advertisementData: [String: Any], rssi RSSI: NSNumber
  ) {
    MainActor.assumeIsolated {
      let localName = advertisementData[CBAdvertisementDataLocalNameKey] as? String
      let name = localName ?? peripheral.name ?? ""
      let manufacturer = advertisementData[CBAdvertisementDataManufacturerDataKey] as? Data
      // Matched by name. The H70B5 advertises manufacturer data 43 88 EC 00 02 01 01 (company 0x8843).
      let looksGovee =
        name.localizedCaseInsensitiveContains("govee") || name.hasPrefix("ihoment")
        || name.hasPrefix("GBK_") || name.hasPrefix("H6") || name.hasPrefix("H7")
      guard looksGovee else {
        if others[peripheral.identifier]?.hasPrefix("-") ?? true {
          let company = manufacturer.flatMap { $0.count >= 2 ? String(format: "%04X", UInt16($0[$0.startIndex + 1]) << 8 | UInt16($0[$0.startIndex])) : nil }
          others[peripheral.identifier] = name.isEmpty ? "-\(company.map { "co=\($0)" } ?? "")" : "\(name) \(RSSI)\(company.map { " co=\($0)" } ?? "")"
        }
        return
      }
      guard seen[peripheral.identifier] == nil else { return }
      seen[peripheral.identifier] = name
      var parts = ["FOUND \(name)", "id=\(peripheral.identifier)", "rssi=\(RSSI)"]
      parts.append("peripheral.name=\(peripheral.name ?? "nil")")
      if let c = advertisementData[CBAdvertisementDataIsConnectable] as? NSNumber {
        parts.append("connectable=\(c.boolValue)")
      }
      if let s = advertisementData[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID] {
        parts.append("services=[\(s.map(\.uuidString).joined(separator: ","))]")
      }
      if let s = advertisementData[CBAdvertisementDataOverflowServiceUUIDsKey] as? [CBUUID] {
        parts.append("overflowServices=[\(s.map(\.uuidString).joined(separator: ","))]")
      }
      if let s = advertisementData[CBAdvertisementDataSolicitedServiceUUIDsKey] as? [CBUUID] {
        parts.append("solicited=[\(s.map(\.uuidString).joined(separator: ","))]")
      }
      if let m = manufacturer { parts.append("manufacturer=\(m.hex)") }
      if let sd = advertisementData[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data] {
        for (k, v) in sd { parts.append("serviceData[\(k.uuidString)]=\(v.hex)") }
      }
      if let tx = advertisementData[CBAdvertisementDataTxPowerLevelKey] as? NSNumber {
        parts.append("tx=\(tx)")
      }
      log(parts.joined(separator: " "))
      if name == options.target { target = peripheral }
    }
  }

  nonisolated func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    MainActor.assumeIsolated {
      log("CONNECTED \(peripheral.name ?? "?")")
      pendingDiscovery = 1
      peripheral.discoverServices(nil)
    }
  }

  nonisolated func centralManager(
    _ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?
  ) {
    MainActor.assumeIsolated {
      log("CONNECT FAILED: \(error?.localizedDescription ?? "?")")
      pendingDiscovery = 1
      discoveryStep(-1)
    }
  }

  nonisolated func centralManager(
    _ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?
  ) {
    MainActor.assumeIsolated {
      log("DISCONNECTED \(error.map { "error: \($0.localizedDescription)" } ?? "cleanly")")
      deliver(nil)
    }
  }
}

extension Probe: CBPeripheralDelegate {
  nonisolated func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    MainActor.assumeIsolated {
      if let error { log("discoverServices error: \(error.localizedDescription)") }
      let services = peripheral.services ?? []
      log("SERVICES (\(services.count))")
      for s in services {
        log("SERVICE \(s.uuid.uuidString) (\(s.uuid)) primary=\(s.isPrimary)")
        pendingDiscovery += 1
        peripheral.discoverCharacteristics(nil, for: s)
      }
      discoveryStep(-1)
    }
  }

  nonisolated func peripheral(
    _ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?
  ) {
    MainActor.assumeIsolated {
      if let error { log("discoverCharacteristics error: \(error.localizedDescription)") }
      for c in service.characteristics ?? [] {
        log(
          "CHAR \(service.uuid.uuidString) / \(c.uuid.uuidString) (\(c.uuid)) props=\(Probe.describe(c.properties))"
        )
        if c.uuid == CBUUID(string: Govee.writeUUID) { writeChar = c }
        if c.uuid == CBUUID(string: Govee.notifyUUID) { notifyChar = c }
        pendingDiscovery += 1
        peripheral.discoverDescriptors(for: c)
        if c.properties.contains(.read) {
          pendingDiscovery += 1
          peripheral.readValue(for: c)
        }
      }
      discoveryStep(-1)
    }
  }

  nonisolated func peripheral(
    _ peripheral: CBPeripheral, didDiscoverDescriptorsFor characteristic: CBCharacteristic,
    error: Error?
  ) {
    MainActor.assumeIsolated {
      for d in characteristic.descriptors ?? [] {
        log("DESC \(characteristic.uuid.uuidString) / \(d.uuid.uuidString) (\(d.uuid))")
      }
      discoveryStep(-1)
    }
  }

  nonisolated func peripheral(
    _ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?
  ) {
    MainActor.assumeIsolated {
      let value = characteristic.value ?? Data()
      if characteristic.uuid == CBUUID(string: Govee.notifyUUID), characteristic.isNotifying {
        deliver(value)
        return
      }
      if let error {
        log("READ \(characteristic.uuid.uuidString) error: \(error.localizedDescription)")
      } else {
        log("READ \(characteristic.uuid.uuidString) = \(value.hex)\(Probe.printable(value))")
      }
      discoveryStep(-1)
    }
  }

  nonisolated func peripheral(
    _ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic,
    error: Error?
  ) {
    MainActor.assumeIsolated {
      log(
        "NOTIFY \(characteristic.uuid.uuidString) on=\(characteristic.isNotifying)\(error.map { " error: \($0.localizedDescription)" } ?? "")"
      )
    }
  }
}

extension Array {
  subscript(safe index: Int) -> Element? { indices.contains(index) ? self[index] : nil }
}
