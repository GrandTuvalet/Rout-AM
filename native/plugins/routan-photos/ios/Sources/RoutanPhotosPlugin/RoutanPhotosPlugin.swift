import Foundation
import Capacitor
import Photos

/// RoutAN'ın ürettiği videoyu doğrudan Fotoğraflar uygulamasına (Film Rulosu) kaydeder.
/// JS: Capacitor.Plugins.RoutanPhotos.saveVideo({ path: 'file:///…/video.mp4' })
@objc(RoutanPhotosPlugin)
public class RoutanPhotosPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RoutanPhotosPlugin"
    public let jsName = "RoutanPhotos"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveVideo", returnType: CAPPluginReturnPromise)
    ]

    @objc func saveVideo(_ call: CAPPluginCall) {
        guard let path = call.getString("path"), !path.isEmpty else {
            call.reject("path gerekli", "NO_PATH")
            return
        }
        let url: URL = path.hasPrefix("file://") ? (URL(string: path) ?? URL(fileURLWithPath: path)) : URL(fileURLWithPath: path)
        guard FileManager.default.fileExists(atPath: url.path) else {
            call.reject("dosya yok", "NO_FILE")
            return
        }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                call.reject("Fotoğraflar izni yok", "DENIED")
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url)
            }) { ok, err in
                if ok { call.resolve(["saved": true]) }
                else { call.reject(err?.localizedDescription ?? "kaydedilemedi", "SAVE_FAILED") }
            }
        }
    }
}
