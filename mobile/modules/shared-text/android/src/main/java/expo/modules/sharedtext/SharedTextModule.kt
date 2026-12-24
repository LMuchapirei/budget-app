package expo.modules.sharedtext

import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Text sent to the app from the share menu or the text selection menu. */
class SharedTextModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SharedText")

    Events("onSharedText")

    /** The text that started the app, once. */
    Function("takeInitialText") {
      take(appContext.currentActivity?.intent)
    }

    OnNewIntent { intent ->
      take(intent)?.let { sendEvent("onSharedText", mapOf("text" to it)) }
    }
  }

  private fun take(intent: Intent?): String? {
    if (intent == null) return null
    // Android repeats the last intent when the app is reopened from recent apps.
    if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return null
    val extra = when (intent.action) {
      Intent.ACTION_SEND -> Intent.EXTRA_TEXT
      Intent.ACTION_PROCESS_TEXT -> Intent.EXTRA_PROCESS_TEXT
      else -> return null
    }
    val text = intent.getCharSequenceExtra(extra)?.toString()
    intent.action = Intent.ACTION_MAIN
    intent.removeExtra(extra)
    return text?.take(MAX_CHARS)?.takeIf { it.isNotBlank() }
  }

  private companion object {
    const val MAX_CHARS = 100_000
  }
}
