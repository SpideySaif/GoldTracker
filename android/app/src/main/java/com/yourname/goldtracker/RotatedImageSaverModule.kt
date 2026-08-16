package com.yourname.goldtracker

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.FileOutputStream

/** Creates a JPEG with the selected rotation applied before it is shared/saved. */
class RotatedImageSaverModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  override fun getName() = "RotatedImageSaver"

  @ReactMethod
  fun saveRotatedImage(sourceUri: String, rotation: Double, promise: Promise) {
    try {
      val uri = Uri.parse(sourceUri)
      val input = reactApplicationContext.contentResolver.openInputStream(uri)
        ?: throw IllegalArgumentException("Could not read image")
      val original = input.use { BitmapFactory.decodeStream(it) }
        ?: throw IllegalArgumentException("Could not decode image")

      val matrix = Matrix().apply { postRotate(rotation.toFloat()) }
      val rotated = Bitmap.createBitmap(original, 0, 0, original.width, original.height, matrix, true)
      if (rotated !== original) original.recycle()

      val output = File(reactApplicationContext.cacheDir, "goldvault-rotated-${System.currentTimeMillis()}.jpg")
      FileOutputStream(output).use { stream ->
        if (!rotated.compress(Bitmap.CompressFormat.JPEG, 95, stream)) {
          throw IllegalStateException("Could not write rotated image")
        }
      }
      rotated.recycle()
      promise.resolve(Uri.fromFile(output).toString())
    } catch (error: Exception) {
      promise.reject("ROTATED_IMAGE_SAVE_FAILED", error.message, error)
    }
  }
}
