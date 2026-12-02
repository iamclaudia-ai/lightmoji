import SwiftUI

@main
struct CurtainProbeApp: App {
  @StateObject private var probe = Probe(options: .fromLaunchArguments())

  var body: some Scene {
    WindowGroup {
      VStack(alignment: .leading, spacing: 8) {
        Text("Curtain probe").font(.headline)
        Text(probe.state).font(.subheadline).foregroundStyle(.secondary)
        ScrollViewReader { proxy in
          ScrollView {
            LazyVStack(alignment: .leading, spacing: 2) {
              ForEach(Array(probe.lines.enumerated()), id: \.offset) { index, line in
                Text(line).font(.system(size: 10, design: .monospaced)).id(index)
              }
            }
          }
          .onChange(of: probe.lines.count) { _, count in proxy.scrollTo(count - 1) }
        }
      }
      .padding()
      .task { await probe.run() }
    }
  }
}
