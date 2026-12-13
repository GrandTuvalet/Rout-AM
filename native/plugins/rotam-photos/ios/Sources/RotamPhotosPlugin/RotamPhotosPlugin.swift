import Foundation
import Capacitor
import Photos

/// Rotam'ın ürettiği videoyu doğrudan Fotoğraflar uygulamasına (Film Rulosu) kaydeder.
/// JS: Capacitor.Plugins.RotamPhotos.saveVideo({ path: 'file:///…/video.mp4' })
@objc(RotamPhotosPlugin)
public class RotamPhotosPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RotamPhotosPlugin"
    public let jsName = "RotamPhotos"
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
