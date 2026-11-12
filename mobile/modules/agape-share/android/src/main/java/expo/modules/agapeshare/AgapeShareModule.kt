package expo.modules.agapeshare

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Sends the verse picture straight into one app on Android: a real SEND intent with the picture as a content://
// stream (EXTRA_STREAM must be a Uri, not text, or the other app gets no picture), read permission granted, and
// the app's package set so no chooser shows.
class AgapeShareModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)

  private fun installed(pkg: String): Boolean =
    try {
      context.packageManager.getPackageInfo(pkg, 0)
      true
    } catch (e: PackageManager.NameNotFoundException) {
      false
    }

  override fun definition() = ModuleDefinition {
    Name("AgapeShare")

    // The first of these packages that is installed, or null (e.g. Facebook or Facebook Lite).
    Function("installedPackage") { packages: List<String> ->
      packages.firstOrNull { installed(it) }
    }

    Function("isInstalled") { pkg: String -> installed(pkg) }

    // `uri` is a content:// link to the picture (FileSystem.getContentUriAsync). False when the app is missing.
    AsyncFunction("sendTo") { pkg: String, uri: String, text: String ->
      val stream = Uri.parse(uri)
      val intent = Intent(Intent.ACTION_SEND).apply {
        type = "image/png"
        putExtra(Intent.EXTRA_STREAM, stream)
        if (text.isNotEmpty()) putExtra(Intent.EXTRA_TEXT, text)
        clipData = ClipData.newRawUri("verse", stream)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        setPackage(pkg)
      }
      context.grantUriPermission(pkg, stream, Intent.FLAG_GRANT_READ_URI_PERMISSION)
      val activity = appContext.currentActivity
      try {
        if (activity != null) activity.startActivity(intent) else context.startActivity(intent)
        true
      } catch (e: ActivityNotFoundException) {
        false
      } catch (e: SecurityException) {
        false
      }
    }
  }
}
