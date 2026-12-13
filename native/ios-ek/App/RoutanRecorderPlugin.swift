// RoutAN: telefon kilitliyken de çalışan rota kaydedici.
// Konumu doğrudan iOS'tan alır, durakları algılar, kilit ekranı kartını (Live Activity) günceller.
// Web tarafı (index.html) uygulama açıkken drain() ile birikmiş konumları ve olayları alır.
import Foundation
import UIKit
import Capacitor
import CoreLocation
import UserNotifications
#if canImport(ActivityKit)
import ActivityKit
#endif

@objc(RoutanRecorderPlugin)
public class RoutanRecorderPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "RoutanRecorderPlugin"
    public let jsName = "RoutanRecorder"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "drain", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise)
    ]

    private var lm: CLLocationManager?
    private var pts: [[Double]] = []
    private var evs: [[String: Any]] = []
    private var running = false
    private var paused = false
    private var startMs: Double = 0
    private var pausedMs: Double = 0
    private var pausedAt: Double = 0
    private var dist: Double = 0
    private var anchor: CLLocation?
    private var last: CLLocation?
    private var diam: Double = 100
    private var minSec: Double = 600
    private var stayLoc: CLLocation?
    private var stayT: Double = 0
    private var stayAsked = false
    private var stops = 0
    private var atStop = 0
    private var notify = true
    private var tx: [String: String] = [:]
    private var prompt: [String: Double]?
    private var activity: Any?
    private var lastPush: Double = 0
    private var observer: NSObjectProtocol?

    override public func load() {
        observer = NotificationCenter.default.addObserver(forName: .routanLiveAction, object: nil, queue: .main) { [weak self] n in
            self?.action(n.object as? String ?? "")
        }
    }

    private func now() -> Double { Date().timeIntervalSince1970 * 1000 }
    private func t(_ k: String, _ d: String = "") -> String { tx[k] ?? d }

    private func apply(_ call: CAPPluginCall) {
        if let v = call.getDouble("diam") { diam = v }
        if let v = call.getDouble("min") { minSec = v * 60 }
        if let v = call.getBool("notify") { notify = v }
        if let v = call.getInt("stops") { stops = v }
        if let v = call.getInt("atStop") { atStop = v }
        if let v = call.getDouble("dist") { dist = v }
        if let o = call.getObject("texts") {
            for (k, v) in o { if let s = v as? String { tx[k] = s } }
        }
    }

    // MARK: JS yöntemleri

    @objc func info(_ call: CAPPluginCall) {
        var live = false
        if #available(iOS 17.0, *) { live = ActivityAuthorizationInfo().areActivitiesEnabled }
        call.resolve(["live": live, "running": running])
    }

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.apply(call)
            self.startMs = call.getDouble("start") ?? self.now()
            self.pausedMs = call.getDouble("pausedMs") ?? 0
            let pa = call.getDouble("pausedAt") ?? 0
            self.paused = pa > 0
            self.pausedAt = pa
            self.pts = []
            self.evs = []
            self.anchor = nil
            self.stayLoc = nil
            self.stayAsked = false
            self.prompt = nil
            if self.lm == nil {
                let m = CLLocationManager()
                m.delegate = self
                self.lm = m
            }
            guard let m = self.lm else { call.reject("konum yok"); return }
            m.desiredAccuracy = kCLLocationAccuracyBest
            m.distanceFilter = kCLDistanceFilterNone
            m.activityType = .fitness
            m.pausesLocationUpdatesAutomatically = false
            m.allowsBackgroundLocationUpdates = true
            m.showsBackgroundLocationIndicator = true
            if m.authorizationStatus == .notDetermined { m.requestWhenInUseAuthorization() }
            m.startUpdatingLocation()
            self.running = true
            self.startActivity()
            call.resolve(["ok": true])
        }
    }

    @objc func update(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.apply(call)
            if let p = call.getBool("paused"), p != self.paused {
                self.paused = p
                if p { self.pausedAt = call.getDouble("pausedAt") ?? self.now() } else { self.pausedAt = 0; self.anchor = nil; self.stayLoc = nil }
            }
            if let v = call.getDouble("pausedMs") { self.pausedMs = v }
            if call.getBool("clearPrompt") == true { self.prompt = nil; self.stayAsked = true }
            self.push(force: true)
            call.resolve()
        }
    }

    @objc func drain(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let r: [String: Any] = ["points": self.pts, "events": self.evs, "dist": self.dist, "running": self.running]
            self.pts = []
            self.evs = []
            call.resolve(r)
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.running = false
            self.lm?.stopUpdatingLocation()
            self.lm?.allowsBackgroundLocationUpdates = false
            self.prompt = nil
            self.endActivity()
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["routan-stay"])
            UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["routan-stay"])
            call.resolve()
        }
    }

    // MARK: Konum

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard running else { return }
        for l in locations {
            if paused { continue }
            if l.horizontalAccuracy < 0 || l.horizontalAccuracy > 75 { continue }
            let ms = l.timestamp.timeIntervalSince1970 * 1000
            pts.append([l.coordinate.latitude, l.coordinate.longitude, ms, l.horizontalAccuracy, l.speed >= 0 ? l.speed : -1])
            if pts.count > 50000 { pts.removeFirst(pts.count - 50000) }
            last = l
            if let a = anchor {
                let d = l.distance(from: a)
                if d > 15 { dist += d; anchor = l }
            } else { anchor = l }
            if let s = stayLoc, l.distance(from: s) <= diam / 2 {
                if !stayAsked && ms - stayT >= minSec * 1000 {
                    stayAsked = true
                    askStay(s, t0: stayT)
                }
            } else {
                if stayLoc != nil && atStop > 0 { atStop = 0 }
                stayLoc = l
                stayT = ms
                stayAsked = false
                if prompt != nil { prompt = nil; push(force: true) }
            }
        }
        push(force: false)
        notifyListeners("changed", data: [:])
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}

    private func askStay(_ s: CLLocation, t0: Double) {
        let p: [String: Double] = ["lat": s.coordinate.latitude, "lng": s.coordinate.longitude, "t0": t0]
        prompt = p
        evs.append(["type": "ask", "lat": p["lat"]!, "lng": p["lng"]!, "t0": t0, "t": now()])
        push(force: true)
        if notify && UIApplication.shared.applicationState != .active {
            let c = UNMutableNotificationContent()
            c.title = t("stayT", "Burayı durak olarak ekleyelim mi?")
            let mins = Int(((now() - t0) / 60000).rounded())
            c.body = t("stayB").replacingOccurrences(of: "{min}", with: "\(mins)").replacingOccurrences(of: "{d}", with: "\(Int(diam))")
            c.sound = .default
            c.threadIdentifier = "routan-rec"
            let r = UNNotificationRequest(identifier: "routan-stay", content: c, trigger: nil)
            UNUserNotificationCenter.current().add(r, withCompletionHandler: nil)
        }
    }

    // MARK: Kilit ekranı düğmeleri

    private func setPaused(_ on: Bool) {
        if on == paused { return }
        if on {
            paused = true
            pausedAt = now()
            evs.append(["type": "pause", "t": pausedAt])
        } else {
            pausedMs += now() - pausedAt
            paused = false
            pausedAt = 0
            anchor = nil
            stayLoc = nil
            evs.append(["type": "resume", "t": now()])
        }
    }

    private func action(_ a: String) {
        guard running else { return }
        switch a {
        case "toggle":
            setPaused(!paused)
        case "mark":
            if let l = last {
                evs.append(["type": "mark", "lat": l.coordinate.latitude, "lng": l.coordinate.longitude, "t": l.timestamp.timeIntervalSince1970 * 1000])
                stops += 1
                atStop = stops
            }
        case "stop":
            // Uygulama açılıp "Kaydı bitir" sorusu gelene kadar konum alma; "Kayda devam" denirse uygulama devam ettirir
            if !paused { paused = true; pausedAt = now() }
            evs.append(["type": "stop", "t": now()])
        case "add", "skip":
            if let p = prompt {
                evs.append(["type": a, "lat": p["lat"] ?? 0, "lng": p["lng"] ?? 0, "t0": p["t0"] ?? 0, "t": now()])
                if a == "add" { stops += 1; atStop = stops }
            }
            prompt = nil
            UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["routan-stay"])
        default:
            return
        }
        push(force: true)
        notifyListeners("changed", data: ["action": a])
    }

    // MARK: Live Activity

    private func fmt(_ ms: Double) -> String {
        let s = Int(max(0, ms) / 1000)
        return s >= 3600 ? String(format: "%d:%02d:%02d", s / 3600, (s / 60) % 60, s % 60) : String(format: "%02d:%02d", s / 60, s % 60)
    }

    @available(iOS 16.1, *)
    private func makeState() -> RoutanLiveAttributes.ContentState {
        let elapsed = (paused ? pausedAt : now()) - startMs - pausedMs
        let unit = t("unit", "km")
        let km = t("miles") == "1" ? dist / 1609.344 : dist / 1000
        let status: String
        if prompt != nil { status = t("onWay", "") }
        else if paused { status = t("paused", "Duraklatıldı") }
        else if atStop > 0 { status = t("atStop", "{n}").replacingOccurrences(of: "{n}", with: "\(atStop)") }
        else { status = t("onWay", "Yoldasın") }
        return RoutanLiveAttributes.ContentState(
            status: status, km: String(format: "%.2f", km), unit: unit, stops: stops, stopsLabel: t("stopsL", "durak"),
            paused: paused, timerStart: Date(timeIntervalSince1970: (now() - max(0, elapsed)) / 1000), elapsed: fmt(elapsed),
            prompt: prompt != nil ? t("stayT", "Burayı durak olarak ekleyelim mi?") : nil,
            lPause: t("pause", "Duraklat"), lResume: t("resume", "Devam et"), lMark: t("mark", "Durak ekle"),
            lStop: t("stop", "Durdur"), lAdd: t("add", "Ekle"), lSkip: t("skip", "Yoksay"))
    }

    private func startActivity() {
        guard #available(iOS 17.0, *) else { return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        for a in Activity<RoutanLiveAttributes>.activities {
            Task { await a.end(nil, dismissalPolicy: .immediate) }
        }
        do {
            let a = try Activity.request(attributes: RoutanLiveAttributes(title: t("title", "RoutAN")),
                                         content: ActivityContent(state: makeState(), staleDate: nil), pushType: nil)
            activity = a
            lastPush = now()
        } catch {
            activity = nil
        }
    }

    private func push(force: Bool) {
        guard #available(iOS 17.0, *) else { return }
        guard let a = activity as? Activity<RoutanLiveAttributes> else { return }
        if !force && now() - lastPush < 10000 { return }
        lastPush = now()
        let st = makeState()
        Task { await a.update(ActivityContent(state: st, staleDate: nil)) }
    }

    private func endActivity() {
        guard #available(iOS 17.0, *) else { return }
        if let a = activity as? Activity<RoutanLiveAttributes> {
            let st = makeState()
            Task { await a.end(ActivityContent(state: st, staleDate: nil), dismissalPolicy: .immediate) }
        }
        activity = nil
    }
}
