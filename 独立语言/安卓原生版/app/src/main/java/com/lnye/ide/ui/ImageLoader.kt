package com.lnye.ide.ui

/* 界面图片加载：把 图片= 属性里的路径/网址变成 Bitmap
   支持顺序：http(s) 网址 → assets → 绝对路径 → 工作区相对路径 */

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.File
import java.net.URL
import java.net.URLConnection

object ImageLoader {
    fun load(ctx: Context, src: String): Bitmap? {
        val s = src.trim()
        if (s.isEmpty()) return null
        // 1) 网址
        if (s.startsWith("http://") || s.startsWith("https://")) {
            return download(s)
        }
        // 2) assets 里的图
        try {
            ctx.assets.open(s.removePrefix("assets/").removePrefix("/")).use { ins -> return BitmapFactory.decodeStream(ins) }
        } catch (_: Exception) {
        }
        // 3) 绝对路径
        val f = File(s)
        if (f.isFile) return decode(f)
        // 4) 工作区相对路径
        val base = File(ctx.filesDir, "workspace")
        val rel = File(base, s.removePrefix("/"))
        if (rel.isFile) return decode(rel)
        return null
    }

    private fun decode(f: File): Bitmap? = try {
        // 先探尺寸再按需缩放，避免大图直接把内存打爆
        val opts = BitmapFactory.Options()
        opts.inJustDecodeBounds = true
        BitmapFactory.decodeFile(f.absolutePath, opts)
        var scale = 1
        while (opts.outWidth / scale > 2000 || opts.outHeight / scale > 2000) scale *= 2
        val real = BitmapFactory.Options()
        real.inSampleSize = scale
        BitmapFactory.decodeFile(f.absolutePath, real)
    } catch (_: Throwable) {
        null
    }

    private fun download(url: String): Bitmap? = try {
        val conn: URLConnection = URL(url).openConnection()
        conn.connectTimeout = 8000
        conn.readTimeout = 12000
        conn.setRequestProperty("User-Agent", "LNYE/1.3")
        val bytes = conn.getInputStream().use { it.readBytes() }
        if (bytes.isEmpty()) null else decodeBytes(bytes)
    } catch (_: Throwable) {
        null
    }

    /** 网络图同样先探尺寸再降采样，避免一张大图就把内存打爆 */
    private fun decodeBytes(bytes: ByteArray): Bitmap? = try {
        val bounds = BitmapFactory.Options()
        bounds.inJustDecodeBounds = true
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var scale = 1
        while (bounds.outWidth / scale > 2000 || bounds.outHeight / scale > 2000) scale *= 2
        val real = BitmapFactory.Options()
        real.inSampleSize = scale
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, real)
    } catch (_: Throwable) {
        null
    }
}