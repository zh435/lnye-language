package com.lnye.ide

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ActivityNotFoundException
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
import androidx.core.content.FileProvider
import androidx.core.content.ContextCompat
import com.lnye.ide.lang.ArrV
import com.lnye.ide.lang.BoolV
import com.lnye.ide.lang.Host
import com.lnye.ide.lang.MapV
import com.lnye.ide.lang.NullV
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
        val done = latch.await(8, TimeUnit.SECONDS)
        err?.let { throw it }
        if (!done) throw StdError("等待界面线程执行超时（界面可能卡住或已关闭）")
        @Suppress("UNCHECKED_CAST")
        return result as T
    }

    /** 宿主销毁时统一清理：注销手电筒回调、释放播放器、唤醒卡在弹窗上的脚本线程 */
    fun release() {
        try { torchRegistered?.let { cm0?.unregisterTorchCallback(it) } } catch (_: Exception) {}
        torchRegistered = null
        try { mediaPlayer?.release() } catch (_: Exception) {}
        mediaPlayer = null
        uiGone.countDown()
    }

    private val uiGone = CountDownLatch(1)

    /** 运行时危险权限申请（弹窗由 MainActivity 回调），脚本线程阻塞等待结果。
        用互斥锁保证同一时刻只有一个挂起的授权请求，避免回调被覆盖后线程永久卡死。 */
    private fun requestRuntimePerm(perm: String): Boolean {
        if (ContextCompat.checkSelfPermission(ctx, perm) == PackageManager.PERMISSION_GRANTED) return true
        if (activity.isFinishing || activity.isDestroyed) throw StdError("界面已关闭，无法申请权限")
        val latch = CountDownLatch(1)
        var granted = false
        var reqErr: String? = null
        activity.runOnUiThread {
            synchronized(MainActivity.permLock) {
                MainActivity.permissionCallback = { ok -> granted = ok; latch.countDown() }
                try {
                    activity.requestPermissions(arrayOf(perm), MainActivity.REQ_PERMISSION)
                } catch (e: Exception) {
                    reqErr = e.message ?: e.javaClass.simpleName
                    MainActivity.permissionCallback = null
                    latch.countDown()
                }
            }
        }
        val done = latch.await(120, TimeUnit.SECONDS)
        MainActivity.permissionCallback = null
        if (reqErr != null) throw StdError("申请权限失败：$reqErr")
        if (!done) throw StdError("等待授权超时（约 2 分钟没有操作），请重新运行")
        return granted
    }

    /** 「修改系统设置」特殊权限：跳系统设置页，返回后检查。打不开或超时都给出明确错误，不静默失败。 */
    private fun ensureWriteSettings() {
        if (Settings.System.canWrite(ctx)) return
        if (activity.isFinishing || activity.isDestroyed) throw StdError("界面已关闭，无法打开系统设置页")
        val latch = CountDownLatch(1)
        var openErr: String? = null
        activity.runOnUiThread {
            synchronized(MainActivity.permLock) {
                MainActivity.settingsCallback = { latch.countDown() }
                try {
                    val intent = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:${ctx.packageName}"))
                    activity.startActivityForResult(intent, MainActivity.REQ_WRITE_SETTINGS)
                } catch (e: Exception) {
                    openErr = e.message ?: e.javaClass.simpleName
                    MainActivity.settingsCallback = null
                    latch.countDown()
                }
            }
        }
        val done = latch.await(180, TimeUnit.SECONDS)
        MainActivity.settingsCallback = null
        if (openErr != null) throw StdError("打不开「修改系统设置」页面（部分系统没有这个页面）：$openErr")
        if (!done) throw StdError("等待授权超时：请回到系统设置页把「允许修改系统设置」打开后再运行")
        if (!Settings.System.canWrite(ctx)) throw StdError("没有拿到「修改系统设置」权限：请在系统设置里打开LNYE Studio的该开关后重试")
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
        val done = latch.await(5, TimeUnit.MINUTES)
        if (!done) throw StdError("读入等待超时（5 分钟没有输入），程序已中止")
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
                cm.setPrimaryClip(ClipData.newPlainText("LNYE Studio", args.getOrNull(0)?.let { (it as? StrV)?.v } ?: ""))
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
                activity.startActivity(Intent.createChooser(send, "分享自 LNYE Studio"))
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
            "通知" -> notify(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "LNYE Studio", args.getOrNull(1)?.let { (it as? StrV)?.v } ?: "")

            /* ---------------- 定位 ---------------- */
            "定位" -> location()

            /* ---------------- 传感器 ---------------- */
            "传感器" -> sensor(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "光线")

            /* ---------------- 音频播放 ---------------- */
            "播放音频" -> playAudio(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "")
            "停止音频" -> onMain {
                val mp = mediaPlayer
                mediaPlayer = null
                if (mp != null) {
                    try { mp.stop() } catch (_: Exception) {}
                    try { mp.reset() } catch (_: Exception) {}
                    try { mp.release() } catch (_: Exception) {}
                }
                BoolV(true)
            }

            /* ---------------- 保存到下载 ---------------- */
            "保存到下载" -> saveToDownloads(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "未命名.txt", args.getOrNull(1)?.let { (it as? StrV)?.v } ?: "")

            /* ---------------- 系统相机拍照 ---------------- */
            "拍照" -> takePhoto(args.getOrNull(0)?.let { (it as? StrV)?.v } ?: "")

            else -> null
        }
    }

    /* ---------- 手电筒（CameraManager.setTorchMode，Android 6+ 无需 CAMERA 权限） ---------- */
    private var torchCamId: String? = null
    private var cm0: CameraManager? = null
    private var torchRegistered: CameraManager.TorchCallback? = null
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
        cm0 = cm
        if (torchCamId == null) {
            val id = try {
                cm.cameraIdList.firstOrNull { cid ->
                    try { cm.getCameraCharacteristics(cid).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true } catch (_: Exception) { false }
                }
            } catch (_: Exception) { null }
            if (id == null) throw StdError("这台设备没有闪光灯（手电筒），无法控制")
            torchCamId = id
            try {
                cm.registerTorchCallback(torchCallback, Handler(Looper.getMainLooper()))
                torchRegistered = torchCallback
            } catch (e: Exception) {
                // 注册不上不影响开关，只是状态不会跟随系统变化
            }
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
                        throw StdError("系统拒绝了手电筒控制：请在系统设置里给LNYE Studio开启相机权限")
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
        // 注意：LNYE Studio侧省略第二个参数时传进来的是 NullV（不是 Kotlin null），
        // 必须一起当成「只读」，否则会被当成 0% 而把音量调到静音。
        if (value == null || value is NullV) {
            val max = am.getStreamMaxVolume(stream)
            val cur = am.getStreamVolume(stream)
            return NumV(if (max <= 0) 0.0 else Math.round(cur.toDouble() / max * 100).toDouble())
        }
        val pct = (value as? NumV)?.v
            ?: throw StdError("设置音量需要数字（0-100），当前收到的是${when (value) {
                is StrV -> "文本「${value.v}」"; is BoolV -> "真假值"; is ArrV -> "数组"; is MapV -> "表"; else -> "空值"
            }}")
        val max = am.getStreamMaxVolume(stream)
        val target = Math.round(pct.coerceIn(0.0, 100.0) / 100.0 * max).toInt()
        try {
            am.setStreamVolume(stream, target, 0)
        } catch (e: SecurityException) {
            throw StdError("系统不允许改这个音量：可能处于勿扰模式或音量被固定，请先关闭勿扰")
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
        ensureWriteSettings()   // 已内置「打不开 / 超时 / 被拒绝」三种明确错误提示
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
            if (intent == null || level < 0 || scale <= 0) throw StdError("读不到电量信息（系统没有返回电池广播）")
            m.map["电量"] = NumV(Math.round(level * 100.0 / scale).toDouble())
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

    private val notifySeq = java.util.concurrent.atomic.AtomicInteger(1000)

    private fun notify(title: String, content: String): Value {
        if (Build.VERSION.SDK_INT >= 33 && !requestRuntimePerm(Manifest.permission.POST_NOTIFICATIONS)) {
            throw StdError("没有通知权限：请在系统设置里允许LNYE Studio发送通知")
        }
        onMain {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (Build.VERSION.SDK_INT >= 26) {
                val channel = NotificationChannel("lnye_main", "LNYE Studio通知", NotificationManager.IMPORTANCE_DEFAULT)
                nm.createNotificationChannel(channel)
            }
            val n = NotificationCompat.Builder(ctx, "lnye_main")
                .setSmallIcon(R.drawable.ic_launcher)
                .setContentTitle(title)
                .setContentText(content)
                .setAutoCancel(true)
                .build()
            try {
                nm.notify(notifySeq.incrementAndGet(), n)
            } catch (e: SecurityException) {
                throw StdError("发送通知被系统拒绝：通知权限可能已被关闭")
            }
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
                throw StdError("没有定位权限：请在弹窗里允许LNYE Studio获取位置")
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
        if (!latch.await(15, TimeUnit.SECONDS)) throw StdError("播放超时：这个地址 15 秒内没能加载，请检查路径或网络")
        if (err != null) {
            try { mediaPlayer?.release() } catch (_: Exception) {}
            mediaPlayer = null
            throw StdError("播放失败：$err")
        }
        return BoolV(true)
    }

    /* ============================================================ 保存到下载 */

    private fun saveToDownloads(name: String, content: String): Value {
        val safeName = name.substringAfterLast('/').ifEmpty { "未命名.txt" }
        return if (Build.VERSION.SDK_INT >= 29) {
            saveToDownloadsQ(safeName, content)
        } else {
            if (!requestRuntimePerm(Manifest.permission.WRITE_EXTERNAL_STORAGE)) throw StdError("没有存储权限，无法保存到下载目录")
            val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "LNYE Studio")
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
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/LNYE Studio")
        }
        val uri = ctx.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv)
            ?: throw StdError("创建下载文件失败")
        ctx.contentResolver.openOutputStream(uri)?.use { it.write(content.toByteArray(Charsets.UTF_8)) }
            ?: throw StdError("写入下载文件失败")
        return StrV("已保存到：下载/LNYE Studio/$name")
    }

    /* ============================================================ 拍照（调起系统相机） */

    private fun takePhoto(nameArg: String): Value {
        if (!ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
            throw StdError("这台设备没有相机")
        }
        if (!requestRuntimePerm(Manifest.permission.CAMERA)) {
            throw StdError("没有相机权限：请在弹窗里允许LNYE Studio使用相机")
        }
        val dir = File(ctx.filesDir, "photos")
        if (!dir.exists()) dir.mkdirs()
        val safe = nameArg.trim().substringAfterLast('/').removeSuffix(".jpg").removeSuffix(".jpeg").ifEmpty {
            "IMG_" + java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.CHINA).format(java.util.Date())
        }
        val fileName = "$safe.jpg"
        val out = File(dir, fileName)
        if (out.exists()) out.delete()
        val uri = try {
            FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", out)
        } catch (e: Exception) {
            throw StdError("准备拍照文件失败：${e.message}")
        }
        val latch = CountDownLatch(1)
        var ok = false
        var err: String? = null
        activity.runOnUiThread {
            MainActivity.photoCallback = { success -> ok = success; latch.countDown() }
            try {
                val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                    putExtra(MediaStore.EXTRA_OUTPUT, uri)
                    clipData = ClipData.newRawUri("photo", uri)
                    addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                activity.startActivityForResult(intent, MainActivity.REQ_TAKE_PHOTO)
            } catch (e: Exception) {
                err = e.message ?: e.javaClass.simpleName
                MainActivity.photoCallback = null
                latch.countDown()
            }
        }
        val done = latch.await(180, TimeUnit.SECONDS)
        MainActivity.photoCallback = null
        if (!done) throw StdError("等待拍照超时（相机界面是不是一直没关？）")
        if (err != null) throw StdError("没有可用的相机应用：$err")
        if (!ok || !out.exists() || out.length() == 0L) {
            try { out.delete() } catch (_: Exception) {}
            throw StdError("没有拍到照片（可能取消了拍摄）")
        }
        val gallery = try { copyToGallery(out, fileName) } catch (_: Exception) { "" }
        val m = MapV()
        m.map["成功"] = BoolV(true)
        m.map["文件名"] = StrV(fileName)
        m.map["路径"] = StrV(out.absolutePath)
        m.map["相册"] = StrV(gallery.ifEmpty { "未保存到相册" })
        return m
    }

    /** 拍完同步复制一份到系统相册，方便在相册里直接看到 */
    private fun copyToGallery(src: File, name: String): String {
        if (Build.VERSION.SDK_INT >= 29) {
            val cv = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, name)
                put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/LNYE Studio")
            }
            val uri = ctx.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv) ?: return ""
            ctx.contentResolver.openOutputStream(uri)?.use { os -> src.inputStream().use { os.write(it.readBytes()) } } ?: return ""
            return "相册/LNYE Studio/$name"
        } else {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                if (!requestRuntimePerm(Manifest.permission.WRITE_EXTERNAL_STORAGE)) return ""
            }
            val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "LNYE Studio")
            if (!dir.exists()) dir.mkdirs()
            val dst = File(dir, name)
            src.inputStream().use { ins -> dst.outputStream().use { ins.copyTo(it) } }
            return dst.absolutePath
        }
    }

    private fun startIntent(intent: Intent, errMsg: String) {
        if (activity.isFinishing || activity.isDestroyed) throw StdError("界面已关闭，无法$errMsg")
        try {
            activity.startActivity(intent)
        } catch (e: ActivityNotFoundException) {
            throw StdError("$errMsg：这台设备上没有能打开它的应用")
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
            m.map["应用"] = StrV("LNYE Studio")
            m.map["版本"] = StrV(pi.versionName ?: "未知")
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