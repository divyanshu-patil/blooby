package com.bloobynative

import android.content.Context
import android.net.Uri
import android.util.Base64
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/** Gets a .blooby from wherever it is. */
internal object BloobyFiles {
  /** More than the engine takes, so that it is the one to say no */
  private const val MOST = 24 shl 20

  val worker = Executors.newFixedThreadPool(2) { Thread(it, "blooby-files").apply { isDaemon = true } }

  fun read(context: Context, source: String): ByteArray = when {
    source.startsWith("data:") -> Base64.decode(source.substring(source.indexOf(',') + 1), Base64.DEFAULT)
    source.startsWith("http:") || source.startsWith("https:") -> {
      val from = URL(source).openConnection() as HttpURLConnection
      try {
        from.connectTimeout = 15_000; from.readTimeout = 15_000
        if (from.responseCode >= 300) throw IOException("the server answered ${from.responseCode}")
        from.inputStream.use(::all)
      } finally { from.disconnect() }
    }
    source.startsWith("file:///android_asset/") -> context.assets.open(source.removePrefix("file:///android_asset/")).use(::all)
    source.contains(":/") -> (context.contentResolver.openInputStream(Uri.parse(source)) ?: throw IOException("there is no such file")).use(::all)
    else -> {
      // the name of one in the app: res/raw, where React Native's bundler puts them
      val name = source.substringBeforeLast('.')
      val id = context.resources.getIdentifier(name, "raw", context.packageName)
      if (id == 0) throw IOException("there is no $name in res/raw")
      context.resources.openRawResource(id).use(::all)
    }
  }

  private fun all(from: InputStream): ByteArray {
    val to = java.io.ByteArrayOutputStream()
    val part = ByteArray(16384)
    while (to.size() < MOST) { val n = from.read(part); if (n < 0) break; to.write(part, 0, n) }
    return to.toByteArray()
  }
}
