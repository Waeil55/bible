import ExpoModulesCore
import Photos
import Social
import UIKit

// Sends the verse picture straight to one app on iPhone, instead of the system share sheet with every app in it.
// Every function answers true when that app took over, false when the caller should fall back to the share sheet.
public class AgapeShareModule: Module {
  private var documentController: UIDocumentInteractionController?

  private func fileURL(_ uri: String) -> URL? {
    if uri.hasPrefix("file://") { return URL(string: uri) }
    return URL(fileURLWithPath: uri)
  }

  private func canOpen(_ link: String) -> Bool {
    guard let url = URL(string: link) else { return false }
    return UIApplication.shared.canOpenURL(url)
  }

  private func open(_ link: String, _ promise: Promise) {
    guard let url = URL(string: link) else { promise.resolve(false); return }
    UIApplication.shared.open(url, options: [:]) { ok in promise.resolve(ok) }
  }

  public func definition() -> ModuleDefinition {
    Name("AgapeShare")

    // Is this app on the phone? (its scheme must be in LSApplicationQueriesSchemes)
    Function("isInstalled") { (scheme: String) -> Bool in
      return self.canOpen("\(scheme)://")
    }

    // The app's own share screen (the one it shows in the share sheet), opened directly with the picture in it.
    // `service` is that app's share extension id; false when the app or its extension is missing.
    AsyncFunction("compose") { (service: String, uri: String, text: String, link: String, promise: Promise) in
      guard let composer = SLComposeViewController(forServiceType: service),
            let file = self.fileURL(uri),
            let image = UIImage(contentsOfFile: file.path),
            let top = self.appContext?.utilities?.currentViewController() else {
        promise.resolve(false)
        return
      }
      if !text.isEmpty { composer.setInitialText(text) }
      composer.add(image)
      if !link.isEmpty, let url = URL(string: link) { composer.add(url) }
      top.present(composer, animated: true)
      promise.resolve(true)
    }
    .runOnQueue(.main)

    // Facebook: the Facebook app's own post screen, with the picture and the link already in it.
    AsyncFunction("facebook") { (uri: String, link: String, promise: Promise) in
      guard self.canOpen("fb://"),
            SLComposeViewController.isAvailable(forServiceType: SLServiceTypeFacebook),
            let composer = SLComposeViewController(forServiceType: SLServiceTypeFacebook),
            let file = self.fileURL(uri),
            let image = UIImage(contentsOfFile: file.path),
            let top = self.appContext?.utilities?.currentViewController() else {
        promise.resolve(false)
        return
      }
      composer.add(image)
      if let url = URL(string: link) { composer.add(url) }
      top.present(composer, animated: true)
      promise.resolve(true)
    }
    .runOnQueue(.main)

    // WhatsApp: its own picture type, so only WhatsApp is offered.
    AsyncFunction("whatsapp") { (uri: String, promise: Promise) in
      guard self.canOpen("whatsapp://"),
            let file = self.fileURL(uri),
            let top = self.appContext?.utilities?.currentViewController() else {
        promise.resolve(false)
        return
      }
      let copy = FileManager.default.temporaryDirectory.appendingPathComponent("verse.wai")
      try? FileManager.default.removeItem(at: copy)
      do { try FileManager.default.copyItem(at: file, to: copy) } catch { promise.resolve(false); return }
      let controller = UIDocumentInteractionController(url: copy)
      controller.uti = "net.whatsapp.image"
      self.documentController = controller
      promise.resolve(controller.presentOpenInMenu(from: top.view.bounds, in: top.view, animated: true))
    }
    .runOnQueue(.main)

    // Instagram, TikTok: the picture goes into Photos, then the app opens on it.
    // "{id}" in the link becomes the new photo's identifier.
    AsyncFunction("saveAndOpen") { (uri: String, link: String, promise: Promise) in
      // runs off the main thread: saving waits for Photos
      guard let file = self.fileURL(uri) else { promise.resolve(false); return }
      var id: String?
      do {
        try PHPhotoLibrary.shared().performChangesAndWait {
          id = PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: file)?.placeholderForCreatedAsset?.localIdentifier
        }
      } catch {
        promise.resolve(false)
        return
      }
      guard let saved = id else { promise.resolve(false); return }
      // as Instagram expects it: the identifier as it is (letters, digits, - and /)
      let target = link.replacingOccurrences(of: "{id}", with: saved)
      let scheme = (link.components(separatedBy: "://").first ?? "") + "://"
      DispatchQueue.main.async {
        guard self.canOpen(scheme) else { promise.resolve(false); return }
        self.open(target, promise)
      }
    }

    // X, Telegram: the picture is put on the clipboard (to paste into the post) and the app opens with the words.
    AsyncFunction("copyAndOpen") { (uri: String, link: String, promise: Promise) in
      guard let first = link.components(separatedBy: "://").first, self.canOpen("\(first)://"),
            let file = self.fileURL(uri),
            let image = UIImage(contentsOfFile: file.path) else {
        promise.resolve(false)
        return
      }
      UIPasteboard.general.image = image
      self.open(link, promise)
    }
    .runOnQueue(.main)
  }
}
