package expo.modules.smsinbox

import android.content.ContentResolver
import android.provider.Telephony
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Reads received SMS messages. JavaScript asks for READ_SMS before calling. */
class SmsInboxModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SmsInbox")

    AsyncFunction("readInbox") { sinceMs: Double, limit: Int ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      readInbox(context.contentResolver, sinceMs.toLong(), limit)
    }
  }

  private fun readInbox(resolver: ContentResolver, since: Long, limit: Int): List<Map<String, Any>> {
    val messages = mutableListOf<Map<String, Any>>()
    resolver.query(
      Telephony.Sms.Inbox.CONTENT_URI,
      arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE),
      "${Telephony.Sms.DATE} >= ?",
      arrayOf(since.toString()),
      "${Telephony.Sms.DATE} DESC"
    )?.use { cursor ->
      // Counted here because some phones reject LIMIT in the sort order.
      while (messages.size < limit && cursor.moveToNext()) {
        messages.add(
          mapOf(
            "sender" to (cursor.getString(0) ?: ""),
            "body" to (cursor.getString(1) ?: ""),
            "receivedAt" to cursor.getLong(2).toDouble()
          )
        )
      }
    }
    return messages
  }
}
