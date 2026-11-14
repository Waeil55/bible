import ExpoModulesCore
import LinkPresentation
import Photos
import UIKit

// Sends the verse picture to another app on iPhone.
// Facebook, X, Telegram and TikTok go through the share sheet with the picture already in it (the reader taps the
// app). Apple's Facebook post screen (Social framework, "com.apple.social.facebook") is not offered on iOS 27: build
// 30 proved it on the user's iPhone (2026-11-14). WhatsApp and Instagram have their own documented ways in.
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
    // The sheet's preview shows the picture (PictureItem). Facebook gets the picture only (WordsItem): the words hold
    // the App Store link, and Facebook turned picture + link into a link post with no picture (user's screen
    // recording, build 30, 2026-11-14: Facebook's post screen showed only the apps.apple.com card).
    // Answers once the reader has picked an app (true) or closed the sheet (false).
    AsyncFunction("sheet") { (uri: String, text: String, promise: Promise) in
      guard let file = self.fileURL(uri),
            let image = UIImage(contentsOfFile: file.path),
            let top = self.topController() else {
        promise.resolve(false)
        return
      }
      var items: [Any] = [PictureItem(image)]
      if !text.isEmpty { items.append(WordsItem(text)) }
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

/// The verse picture in the share sheet, with the picture as the sheet's preview (it showed the words before).
final class PictureItem: NSObject, UIActivityItemSource {
  private let image: UIImage

  init(_ image: UIImage) {
    self.image = image
  }

  func activityViewControllerPlaceholderItem(_ activityViewController: UIActivityViewController) -> Any {
    return image
  }

  func activityViewController(_ activityViewController: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?) -> Any? {
    return image
  }

  func activityViewControllerLinkMetadata(_ activityViewController: UIActivityViewController) -> LPLinkMetadata? {
    let metadata = LPLinkMetadata()
    metadata.title = "Ask Holy Bible"
    metadata.imageProvider = NSItemProvider(object: image)
    metadata.iconProvider = NSItemProvider(object: image)
    return metadata
  }
}

/// The verse words (with the app's store links) in the share sheet, for every app except Facebook: Facebook's share
/// extension (com.facebook.Facebook.ShareExtension) makes a link post from them and leaves the picture out. Facebook
/// also drops words an app puts in for the reader, so the caller has them on the clipboard to paste.
final class WordsItem: NSObject, UIActivityItemSource {
  private let text: String

  init(_ text: String) {
    self.text = text
  }

  static func isFacebook(_ activityType: UIActivity.ActivityType?) -> Bool {
    return activityType?.rawValue.lowercased().hasPrefix("com.facebook.facebook") ?? false
  }

  func activityViewControllerPlaceholderItem(_ activityViewController: UIActivityViewController) -> Any {
    return text
  }

  func activityViewController(_ activityViewController: UIActivityViewController, itemForActivityType activityType: UIActivity.ActivityType?) -> Any? {
    return WordsItem.isFacebook(activityType) ? nil : text
  }
}
