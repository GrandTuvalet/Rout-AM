// RoutAN: Live Activity (kilit ekranı kartı) ortak tanımları.
// Bu dosya hem uygulamaya hem RoutanLive widget eklentisine derlenir.
import Foundation
import AppIntents
#if canImport(ActivityKit)
import ActivityKit
#endif

extension Notification.Name {
    static let routanLiveAction = Notification.Name("RoutanLiveAction")
}

enum RoutanLiveBus {
    static func send(_ action: String) {
        DispatchQueue.main.async {
            NotificationCenter.default.post(name: .routanLiveAction, object: action)
        }
    }
}

@available(iOS 16.1, *)
struct RoutanLiveAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var status: String
        var km: String
        var unit: String
        var stops: Int
        var stopsLabel: String
        var paused: Bool
        var timerStart: Date
        var elapsed: String
        var prompt: String?
        var lPause: String
        var lResume: String
        var lMark: String
        var lStop: String
        var lAdd: String
        var lSkip: String
    }
    var title: String
}

@available(iOS 17.0, *)
struct RoutanToggleIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Duraklat / Devam et"
    init() {}
    func perform() async throws -> some IntentResult { RoutanLiveBus.send("toggle"); return .result() }
}

@available(iOS 17.0, *)
struct RoutanMarkIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Durak ekle"
    init() {}
    func perform() async throws -> some IntentResult { RoutanLiveBus.send("mark"); return .result() }
}

@available(iOS 17.0, *)
struct RoutanStopIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Kaydı bitir"
    static var openAppWhenRun: Bool = true
    init() {}
    func perform() async throws -> some IntentResult { RoutanLiveBus.send("stop"); return .result() }
}

@available(iOS 17.0, *)
struct RoutanAddIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Durak olarak ekle"
    init() {}
    func perform() async throws -> some IntentResult { RoutanLiveBus.send("add"); return .result() }
}

@available(iOS 17.0, *)
struct RoutanSkipIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Yoksay"
    init() {}
    func perform() async throws -> some IntentResult { RoutanLiveBus.send("skip"); return .result() }
}
