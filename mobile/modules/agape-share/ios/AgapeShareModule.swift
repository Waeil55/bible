import ExpoModulesCore
import Photos
import Social
import UIKit

// Sends the verse picture to another app on iPhone.
// Facebook: Facebook's own post screen (Apple's Social composer) with the picture. X, Telegram and TikTok go through
// the share sheet with the picture already in it (the reader taps the app). WhatsApp and Instagram have their own
// documented ways in, which open only that app with the picture.
// Every function answers true when the picture was handed over, false when the caller should fall back.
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

  private func topController() -> UIViewController? {
    return self.appContext?.utilities?.currentViewController()
  }

  public func definition() -> ModuleDefinition {
    Name("AgapeShare")

    // Is this app on the phone? (its scheme must be in LSApplicationQueriesSchemes)
    Function("isInstalled") { (scheme: String) -> Bool in
      return self.canOpen("\(scheme)://")
    }

    // The share sheet with the picture itself in it (not a file link), plus the words when there are any.
    // Answers once the reader has picked an app (true) or closed the sheet (false).
    AsyncFunction("sheet") { (uri: String, text: String, promise: Promise) in
      guard let file = self.fileURL(uri),
            let image = UIImage(contentsOfFile: file.path),
            let top = self.topController() else {
        promise.resolve(false)
        return
      }
      var items: [Any] = [image]
      if !text.isEmpty { items.append(text) }
      let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
      sheet.excludedActivityTypes = [.assignToContact, .addToReadingList, .openInIBooks]
      if let pop = sheet.popoverPresentationController {
        pop.sourceView = top.view
        pop.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 0, height: 0)
        pop.permittedArrowDirections = []
      }
      var answered = false
      sheet.completionWithItemsHandler = { _, completed, _, _ in
        if answered { return }
        answered = true
        promise.resolve(completed)
      }
      top.present(sheet, animated: true)
    }
    .runOnQueue(.main)

    // Facebook: the Facebook app's own post screen with the picture in it, and nothing else.
    // Build 21 (iPhone, iOS 27, 2026-11-11) opened this screen with the picture AND the App Store link: Facebook made
    // a link post and the picture was gone. So no link and no words here (Facebook drops words put in for the reader;
    // they wait on the clipboard). False when the Facebook app is not on the phone or the screen did not open.
    AsyncFunction("facebook") { (uri: String, promise: Promise) in
      guard SLComposeViewController.isAvailable(forServiceType: SLServiceTypeFacebook),
            let composer = SLComposeViewController(forServiceType: SLServiceTypeFacebook),
            let file = self.fileURL(uri),
            let image = UIImage(contentsOfFile: file.path),
            composer.add(image),
            let top = self.topController() else {
        promise.resolve(false)
        return
      }
      top.present(composer, animated: true)
      // presentingViewController is set at once when the screen is going up; nil when UIKit refused to show it
      promise.resolve(composer.presentingViewController != nil)
    }
    .runOnQueue(.main)

    // WhatsApp: its own picture type (WhatsApp's documented way), so the menu offers only WhatsApp.
    AsyncFunction("whatsapp") { (uri: String, promise: Promise) in
      guard self.canOpen("whatsapp://"),
            let file = self.fileURL(uri),
            let top = self.topController() else {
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

    // Instagram: the picture goes into Photos, then Instagram opens on that photo (Instagram's documented
    // instagram://library link). Asks for "add to Photos" first; false when that is refused.
    AsyncFunction("instagram") { (uri: String, promise: Promise) in
      guard let file = self.fileURL(uri) else { promise.resolve(false); return }
      let save = {
        var id: String?
        PHPhotoLibrary.shared().performChanges({
          id = PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: file)?.placeholderForCreatedAsset?.localIdentifier
        }) { ok, _ in
          DispatchQueue.main.async {
            guard ok, let saved = id,
                  self.canOpen("instagram://"),
                  let url = URL(string: "instagram://library?LocalIdentifier=\(saved)") else {
              promise.resolve(false)
              return
            }
            UIApplication.shared.open(url, options: [:]) { opened in promise.resolve(opened) }
          }
        }
      }
      PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
        if status == .authorized || status == .limited { save() } else { promise.resolve(false) }
      }
    }
  }
}
