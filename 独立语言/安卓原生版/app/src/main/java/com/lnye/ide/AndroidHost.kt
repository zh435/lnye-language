package com.lnye.ide

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.location.LocationManager
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.DisplayMetrics
import android.view.WindowManager
import android.widget.EditText
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.lnye.ide.lang.ArrV
import com.lnye.ide.lang.BoolV
import com.lnye.ide.lang.Host
import com.lnye.ide.lang.MapV
import com.lnye.ide.lang.NumV
import com.lnye.ide.lang.StdError
import com.lnye.ide.lang.StrV
import com.lnye.ide.lang.Value
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/* 安卓宿主：把 系统.* 的原生桥接到真正的 Android 系统能力
   剪贴板 / 分享 / 震动 / Toast / 设备信息 / 网络状态 / 打开链接 / 拨号 / 发短信 / 打开外部 App / 读入弹窗 */
class AndroidHost(private val ctx: Context, private val activity: Activity, private val workDir: File) : Host {

    override fun write(s: String) { /* 输出通过 Interpreter.onOutput 推给界面 */ }

    override fun platform(): String = "android"
    override fun hostname(): String = "android-${Build.MODEL}"
    override fun cwd(): File = workDir
    override fun setArgs(list: List<String>) {}
    override fun args(): List<String> = emptyList()

    private fun <T> onMain(block: () -> T): T {
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) return block()
        val latch = CountDownLatch(1)
        var result: T? = null
        var err: Throwable? = null
        activity.runOnUiThread {
            try { result = block() } catch (t: Throwable) { err = t } finally { latch.countDown() }
        }
        latch.await(8, TimeUnit.SECONDS)
        err?.let { throw it }
        @Suppress("UNCHECKED_CAST")
        return result as T
    }

    /** 运行时危险权限申请（弹窗由 MainActivity 回调），脚本线程阻塞等待结果 */
    private fun requestRuntimePerm(perm: String): Boolean {
        if (ContextCompat.checkSelfPermission(ctx, perm) == PackageManager.PERMISSION_GRANTED) return true
        val latch = CountDownLatch(1)
        var ok = false
        activity.runOnUiThread {
            MainActivity.permissionCallback = { granted -> ok = granted; latch.countDown() }
            try {
                activity.requestPermissions(arrayOf(perm), MainActivity.REQ_PERMISSION)
            } catch (e: Exception) {
                latch.countDown()
            }
        }
        latch.await(60, TimeUnit.SECONDS)
        return ok
    }

    /** 「修改系统设置」特殊权限：跳系统设置页，返回后检查 */
    private fun ensureWriteSettings(): Boolean {
        if (Settings.System.canWrite(ctx)) return true
        val latch = CountDownLatch(1)
        activity.runOnUiThread {
            MainActivity.settingsCallback = { latch.countDown() }
            try {
                val intent = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:${ctx.packageName}"))
                activity.startActivityForResult(intent, MainActivity.REQ_WRITE_SETTINGS)
            } catch (e: Exception) {
                latch.countDown()
            }
        }
        latch.await(60, TimeUnit.SECONDS)
        return Settings.System.canWrite(ctx)
    }

    override fun readLine(prompt: String): String? {
        val latch = CountDownLatch(1)
        var result: String? = ""
        activity.runOnUiThread {
            val input = EditText(activity)
            input.hint = "在这里输入…"
            val title = prompt.trim().ifEmpty { "读入" }.let { if (it.length > 40) it.substring(0, 40) + "…" else it }
            try {
                AlertDialog.Builder(activity)
                    .setTitle(title)
                    .setView(input)
                    .setCancelable(false)
                    .setPositiveButton("确定") { _, _ -> result = input.text.toString(); latch.countDown() }
                    .setNegativeButton("取消") { _, _ -> result = ""; latch.countDown() }
                    .show()
            } catch (e: Exception) {
                result = ""; latch.countDown()
            }
        }
        latch.await()
        return result ?: ""
    }

    override fun bridge(name: String, args: List<Value>): Value? {
        return when (name) {
            "剪贴板读" -> onMain {
                val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                val clip = cm.primaryClip
                val text = if (clip != null && clip.itemCount > 0) clip.getItemAt(0).coerceToText(ctx).toString() else ""
                StrV(text)
            }
            "剪贴板写" -> onMain {
                val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("玲语言", args.getOrNull(0)?.let { (it as? StrV)?.v } ?: ""))
                BoolV(true)
            }
            "分享" -> onMain {
                val title = (args.getOrNull(0) as? StrV)?.v ?: ""
                val text = (args.getOrNull(1) as? StrV)?.v ?: ""
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title)
                    putExtra(Intent.EXTRA_TEXT, if (title.isNotEmpty()) "$title\n\n$text" else text)
                }
                activity.startActivity(Intent.createChooser(send, "分享自 玲语言"))
                BoolV(true)
            }
            "震动" -> onMain {
                val ms = ((args.getOrNull(0) as? NumV)?.v ?: 200.0).toLong().coerceIn(10, 5000)
                try {
                    if (Build.VERSION.SDK_INT >= 31) {
                        val vm = ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                        vm.defaultVibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
                    } else {
                        @Suppress("DEPRECATION")
                        val v = ctx.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                        v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
                    }
                    BoolV(true)
                } catch (e: Exception) { BoolV(false) }
            }
            "提示" -> onMain {
                Toast.makeText(ctx, (args.getOrNull(0) as? StrV)?.v ?: "", Toast.LENGTH_SHORT).show()
                BoolV(true)
            }
            "进程号" -> NumV(android.os.Process.myPid().toDouble())
            "设备信息" -> deviceInfo()
            "网络状态" -> networkState()
            "打开链接" -> {
                var url = (args.getOrNull(0) as? StrV)?.v ?: ""
                if (!url.startsWith("http://") && !url.startsWith("https://")) url = "https://$url"
                startIntent(Intent(Intent.ACTION_VIEW, Uri.parse(url)), "没有可以打开链接的应用")
                BoolV(true)
            }
            "拨号" -> {
                val num = (args.getOrNull(0) as? StrV)?.v ?: ""
                startIntent(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(num))), "没有可以拨号的应用")
                BoolV(true)
            }
            "发短信" -> {
                val num = (args.getOrNull(0) as? StrV)?.v ?: ""
                val body = (args.getOrNull(1) as? StrV)?.v ?: ""
                val it = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(num))).apply { putExtra("sms_body", body) }
                startIntent(it, "没有可以发短信的应用")
                BoolV(true)
            }
            "打开应用" -> {
                val pkg = (args.getOrNull(0) as? StrV)?.v ?: ""
                val launch = ctx.packageManager.getLaunchIntentForPackage(pkg) ?: throw StdError("没有找到这个应用：$pkg（包名要写对，例如 com.tencent.mm）")
                activity.startActivity(launch)
                BoolV(true)
            }
            "手电筒" -> torch((args.getOrNull(0) as? StrV)?.v ?: "切换")

            /* ---------------- 音量 / 铃声 ---------------- */
            "音量" -> volume(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "媒体", args.getOrNull(1))
            "铃声模式" -> ringerMode(args.getOrNull(0)?.let { (it as? StrV)?.v })

            /* ---------------- 亮度 ---------------- */
            "亮度" -> brightness(args.getOrNull(0) as? NumV)

            /* ---------------- 电池 ---------------- */
            "电池" -> battery()

            /* ---------------- 屏幕常亮 ---------------- */
            "保持常亮" -> onMain {
                val on = when (val v = args.getOrNull(0)) {
                    is BoolV -> v.v
                    is NumV -> v.v != 0.0
                    is StrV -> v.v in listOf("开", "打开", "true", "1", "是")
                    else -> true
                }
                val w = activity.window
                if (on) w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else w.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                BoolV(on)
            }

            /* ---------------- 通知 ---------------- */
            "通知" -> notify(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "玲语言", args.getOrNull(1)?.let { (it as? StrV)?.v } ?: "")

            /* ---------------- 定位 ---------------- */
            "定位" -> location()

            /* ---------------- 传感器 ---------------- */
            "传感器" -> sensor(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "光线")

            /* ---------------- 音频播放 ---------------- */
            "播放音频" -> playAudio(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "")
            "停止音频" -> onMain {
                try { mediaPlayer?.let { it.stop(); it.release() } } catch (_: Exception) {}
                mediaPlayer = null
                BoolV(true)
            }

            /* ---------------- 保存到下载 ---------------- */
            "保存到下载" -> saveToDownloads(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "未命名.txt", args.getOrNull(1)?.let { (it as? StrV)?.v } ?: "")

            else -> null
        }
    }

    /* ---------- 手电筒（CameraManager.setTorchMode，Android 6+ 无需 CAMERA 权限） ---------- */
    private var torchCamId: String? = null
    private var torchOn = false
    private var mediaPlayer: MediaPlayer? = null
    private val torchCallback = object : CameraManager.TorchCallback() {
        override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
            if (cameraId == torchCamId) torchOn = enabled
        }
    }

    private fun torch(actionRaw: String): Value {
        val action = actionRaw.trim()
        val cm = ctx.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        if (torchCamId == null) {
            val id = try {
                cm.cameraIdList.firstOrNull { cid ->
                    try { cm.getCameraCharacteristics(cid).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true } catch (_: Exception) { false }
                }
            } catch (_: Exception) { null }
            if (id == null) throw StdError("这台设备没有闪光灯（手电筒），无法控制")
            torchCamId = id
            try { cm.registerTorchCallback(torchCallback, Handler(Looper.getMainLooper())) } catch (_: Exception) {}
        }
        val camId = torchCamId!!
        return when (action) {
            "状态", "查询", "?" -> {
                val m = MapV()
                m.map["可用"] = BoolV(true)
                m.map["开启"] = BoolV(torchOn)
                m.map["相机"] = StrV(camId)
                m
            }
            "开", "打开", "on", "ON", "1", "真", "true" -> {
                try { cm.setTorchMode(camId, true) } catch (e: SecurityException) {
                    if (requestRuntimePerm(Manifest.permission.CAMERA)) {
                        try { cm.setTorchMode(camId, true) } catch (e2: Exception) {
                            throw StdError("打开手电筒失败：${e2.message}")
                        }
                    } else {
                        throw StdError("系统拒绝了手电筒控制：请在系统设置里给玲语言开启相机权限")
                    }
                } catch (e: Exception) {
                    throw StdError("打开手电筒失败（可能相机正被其他应用占用）：${e.message}")
                }
                torchOn = true
                StrV("手电筒已打开")
            }
            "关", "关闭", "off", "OFF", "0", "假", "false" -> {
                try { cm.setTorchMode(camId, false) } catch (e: Exception) {
                    throw StdError("关闭手电筒失败：${e.message}")
                }
                torchOn = false
                StrV("手电筒已关闭")
            }
            "切换", "toggle", "Toggle", "" -> {
                val next = !torchOn
                try { cm.setTorchMode(camId, next) } catch (e: Exception) {
                    throw StdError("切换手电筒失败（可能相机正被其他应用占用）：${e.message}")
                }
                torchOn = next
                StrV(if (next) "手电筒已打开" else "手电筒已关闭")
            }
            else -> throw StdError("手电筒参数只能是：开 / 关 / 切换 / 状态（当前收到：$actionRaw）")
        }
    }

    /* ============================================================ 音量 / 铃声 */

    private fun audioStream(kind: String): Int = when {
        kind.contains("铃") || kind.contains("来电") -> AudioManager.STREAM_RING
        kind.contains("通知") -> AudioManager.STREAM_NOTIFICATION
        kind.contains("闹钟") -> AudioManager.STREAM_ALARM
        kind.contains("通话") -> AudioManager.STREAM_VOICE_CALL
        else -> AudioManager.STREAM_MUSIC
    }

    private fun volume(kind: String, value: Value?): Value {
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val stream = audioStream(kind)
        if (value == null) {
            val max = am.getStreamMaxVolume(stream)
            val cur = am.getStreamVolume(stream)
            return NumV(if (max <= 0) 0.0 else Math.round(cur.toDouble() / max * 100).toDouble())
        }
        val pct = (value as? NumV)?.v ?: 0.0
        val max = am.getStreamMaxVolume(stream)
        val target = Math.round(pct.coerceIn(0.0, 100.0) / 100.0 * max).toInt()
        try {
            am.setStreamVolume(stream, target, 0)
        } catch (e: Exception) {
            throw StdError("设置音量失败：${e.message}")
        }
        return BoolV(true)
    }

    private fun ringerMode(want: String?): Value {
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (want == null) {
            return StrV(when (am.ringerMode) {
                AudioManager.RINGER_MODE_SILENT -> "静音"
                AudioManager.RINGER_MODE_VIBRATE -> "震动"
                else -> "响铃"
            })
        }
        val mode = when {
            want.contains("静") || want.equals("silent", true) -> AudioManager.RINGER_MODE_SILENT
            want.contains("震") || want.equals("vibrate", true) -> AudioManager.RINGER_MODE_VIBRATE
            else -> AudioManager.RINGER_MODE_NORMAL
        }
        try {
            am.ringerMode = mode
        } catch (e: Exception) {
            throw StdError("设置铃声模式失败（部分系统需要勿扰权限）：${e.message}")
        }
        return BoolV(true)
    }

    /* ============================================================ 亮度 */

    private fun brightness(value: NumV?): Value {
        if (!ensureWriteSettings()) throw StdError("没有「修改系统设置」权限：请在弹出的系统页面里允许玲语言修改系统设置，再运行一次")
        val resolver = ctx.contentResolver
        if (value == null) {
            val auto = try {
                Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, 0) == Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC
            } catch (_: Exception) { false }
            if (auto) return StrV("自动")
            val b = try { Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS, 128) } catch (_: Exception) { 128 }
            return NumV(Math.round(b / 255.0 * 100).toDouble())
        }
        val pct = value.v.coerceIn(0.0, 100.0)
        try {
            Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
            Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS, Math.round(pct / 100.0 * 255).toInt())
        } catch (e: Exception) {
            throw StdError("设置亮度失败：${e.message}")
        }
        return BoolV(true)
    }

    /* ============================================================ 电池 */

    private fun battery(): MapV {
        val m = MapV()
        try {
            val intent = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
            val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
            val status = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
            val plugged = intent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
            m.map["电量"] = NumV(if (level >= 0 && scale > 0) Math.round(level * 100.0 / scale).toDouble() else 0.0)
            m.map["充电中"] = BoolV(status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL)
            m.map["充满"] = BoolV(status == BatteryManager.BATTERY_STATUS_FULL)
            m.map["充电方式"] = StrV(when (plugged) {
                1 -> "交流电"; 2 -> "USB"; 4 -> "无线"; else -> "未充电"
            })
            m.map["温度"] = NumV((intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10.0)
        } catch (e: Exception) {
            throw StdError("读取电池信息失败：${e.message}")
        }
        return m
    }

    /* ============================================================ 通知 */

    private fun notify(title: String, content: String): Value {
        if (Build.VERSION.SDK_INT >= 33 && !requestRuntimePerm(Manifest.permission.POST_NOTIFICATIONS)) {
            throw StdError("没有通知权限：请在系统设置里允许玲语言发送通知")
        }
        onMain {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (Build.VERSION.SDK_INT >= 26) {
                val channel = NotificationChannel("lnye_main", "玲语言通知", NotificationManager.IMPORTANCE_DEFAULT)
                nm.createNotificationChannel(channel)
            }
            val n = NotificationCompat.Builder(ctx, "lnye_main")
                .setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle(title)
                .setContentText(content)
                .setAutoCancel(true)
                .build()
            nm.notify((System.currentTimeMillis() % 100000).toInt(), n)
        }
        return BoolV(true)
    }

    /* ============================================================ 定位 */

    private fun location(): Value {
        val fine = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) {
            if (!requestRuntimePerm(Manifest.permission.ACCESS_FINE_LOCATION) &&
                !requestRuntimePerm(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                throw StdError("没有定位权限：请在弹窗里允许玲语言获取位置")
            }
        }
        val lm = ctx.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val loc = try {
            lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)
                ?: lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
                ?: lm.getLastKnownLocation(LocationManager.PASSIVE_PROVIDER)
        } catch (e: SecurityException) {
            throw StdError("定位权限被拒绝：${e.message}")
        }
        if (loc == null) throw StdError("暂时拿不到位置：请先打开系统定位开关，并用地图类 App 定位一次后再试")
        val m = MapV()
        m.map["纬度"] = NumV(loc.latitude)
        m.map["经度"] = NumV(loc.longitude)
        m.map["精度"] = NumV(loc.accuracy.toDouble())
        m.map["海拔"] = NumV(if (loc.hasAltitude()) loc.altitude else 0.0)
        m.map["来源"] = StrV(loc.provider ?: "")
        m.map["时间"] = NumV(loc.time.toDouble())
        return m
    }

    /* ============================================================ 传感器（单次采样） */

    private fun sensor(kind: String): Value {
        val sm = ctx.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        val type = when {
            kind.contains("光") -> Sensor.TYPE_LIGHT
            kind.contains("距离") || kind.contains("接近") || kind.contains("靠近") -> Sensor.TYPE_PROXIMITY
            kind.contains("加速度") || kind.contains("加速") || kind.contains("重力") -> Sensor.TYPE_ACCELEROMETER
            kind.contains("陀螺") || kind.contains("旋转") -> Sensor.TYPE_GYROSCOPE
            else -> Sensor.TYPE_LIGHT
        }
        val sensor = sm.getDefaultSensor(type) ?: throw StdError("这台设备没有「$kind」传感器")
        val latch = CountDownLatch(1)
        val vals = doubleArrayOf(0.0, 0.0, 0.0)
        val listener = object : SensorEventListener {
            override fun onSensorChanged(e: SensorEvent) {
                val n = minOf(e.values.size, 3)
                for (i in 0 until n) vals[i] = e.values[i].toDouble()
                latch.countDown()
            }
            override fun onAccuracyChanged(s: Sensor?, accuracy: Int) {}
        }
        sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
        latch.await(2, TimeUnit.SECONDS)
        sm.unregisterListener(listener)
        return when {
            kind.contains("光") || kind.contains("距离") || kind.contains("接近") || kind.contains("靠近") -> NumV(vals[0])
            else -> ArrV().also { a -> vals.forEach { a.list.add(NumV(it)) } }
        }
    }

    /* ============================================================ 音频播放 */

    private fun playAudio(src: String): Value {
        if (src.isEmpty()) throw StdError("播放音频要给本地路径或网址")
        val latch = CountDownLatch(1)
        var err: String? = null
        activity.runOnUiThread {
            try {
                mediaPlayer?.release()
                val mp = MediaPlayer()
                mp.setDataSource(src)
                mp.setOnPreparedListener { it.start(); latch.countDown() }
                mp.setOnErrorListener { _, what, extra -> err = "播放器错误($what/$extra)"; latch.countDown(); true }
                mediaPlayer = mp
                mp.prepareAsync()
            } catch (e: Exception) {
                err = e.message ?: e.javaClass.simpleName
                latch.countDown()
            }
        }
        latch.await(15, TimeUnit.SECONDS)
        if (err != null) throw StdError("播放失败：$err")
        return BoolV(true)
    }

    /* ============================================================ 保存到下载 */

    private fun saveToDownloads(name: String, content: String): Value {
        val safeName = name.substringAfterLast('/').ifEmpty { "未命名.txt" }
        return if (Build.VERSION.SDK_INT >= 29) {
            saveToDownloadsQ(safeName, content)
        } else {
            if (!requestRuntimePerm(Manifest.permission.WRITE_EXTERNAL_STORAGE)) throw StdError("没有存储权限，无法保存到下载目录")
            val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "玲语言")
            if (!dir.exists()) dir.mkdirs()
            val f = File(dir, safeName)
            f.writeText(content, Charsets.UTF_8)
            StrV("已保存到：${f.absolutePath}")
        }
    }

    private fun saveToDownloadsQ(name: String, content: String): Value {
        val cv = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name)
            put(MediaStore.Downloads.MIME_TYPE, "text/plain")
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/玲语言")
        }
        val uri = ctx.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv)
            ?: throw StdError("创建下载文件失败")
        ctx.contentResolver.openOutputStream(uri)?.use { it.write(content.toByteArray(Charsets.UTF_8)) }
            ?: throw StdError("写入下载文件失败")
        return StrV("已保存到：下载/玲语言/$name")
    }

    private fun startIntent(intent: Intent, errMsg: String) {
        try {
            activity.startActivity(intent)
        } catch (e: Exception) {
            throw StdError("$errMsg：${e.message}")
        }
    }

    private fun deviceInfo(): MapV {
        val m = MapV()
        m.map["品牌"] = StrV(Build.BRAND)
        m.map["制造商"] = StrV(Build.MANUFACTURER)
        m.map["型号"] = StrV(Build.MODEL)
        m.map["设备"] = StrV(Build.DEVICE)
        m.map["系统"] = StrV("Android ${Build.VERSION.RELEASE}")
        m.map["SDK"] = NumV(Build.VERSION.SDK_INT.toDouble())
        try {
            val wm = ctx.getSystemService(Context.WINDOW_SERVICE) as android.view.WindowManager
            val dm = DisplayMetrics()
            @Suppress("DEPRECATION")
            wm.defaultDisplay.getRealMetrics(dm)
            m.map["宽"] = NumV(dm.widthPixels.toDouble())
            m.map["高"] = NumV(dm.heightPixels.toDouble())
            m.map["密度"] = NumV(dm.density.toDouble())
        } catch (_: Exception) {}
        try {
            val pi = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
            m.map["应用"] = StrV("玲语言")
            m.map["版本"] = StrV(pi.versionName ?: "1.3.0")
            m.map["包名"] = StrV(ctx.packageName)
        } catch (_: Exception) {}
        m.map["工作目录"] = StrV(workDir.absolutePath)
        return m
    }

    private fun networkState(): MapV {
        val m = MapV()
        var connected = false; var type = "无网络"; var validated = false
        try {
            val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val net = cm.activeNetwork
            val cap = if (net != null) cm.getNetworkCapabilities(net) else null
            if (cap != null) {
                connected = cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                validated = cap.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                type = when {
                    cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "WiFi"
                    cap.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "移动网络"
                    cap.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "有线网络"
                    cap.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
                    else -> "其他"
                }
            }
        } catch (_: Exception) {}
        m.map["已连接"] = BoolV(connected)
        m.map["可用"] = BoolV(connected && validated)
        m.map["类型"] = StrV(if (connected) type else "无网络")
        return m
    }
}