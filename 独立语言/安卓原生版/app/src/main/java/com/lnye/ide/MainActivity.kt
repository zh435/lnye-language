package com.lnye.ide

import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import com.lnye.ide.ui.LnyeApp

class MainActivity : ComponentActivity() {

    companion object {
        const val REQ_PERMISSION = 2001
        const val REQ_WRITE_SETTINGS = 2002
        const val REQ_TAKE_PHOTO = 2003

        /** 串行化授权请求：避免并发申请时回调互相覆盖，导致脚本线程永久等待 */
        val permLock = Any()

        @Volatile var permissionCallback: ((Boolean) -> Unit)? = null
        @Volatile var settingsCallback: (() -> Unit)? = null
        @Volatile var photoCallback: ((Boolean) -> Unit)? = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val ws = Workspace(applicationContext)
        ws.ensureInit()
        setContent { LnyeApp(ws, this) }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_PERMISSION) {
            val granted = grantResults.isNotEmpty() && grantResults.all { it == PackageManager.PERMISSION_GRANTED }
            permissionCallback?.invoke(granted)
            permissionCallback = null
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: android.content.Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_WRITE_SETTINGS) {
            settingsCallback?.invoke()
            settingsCallback = null
        }
        if (requestCode == REQ_TAKE_PHOTO) {
            photoCallback?.invoke(resultCode == RESULT_OK)
            photoCallback = null
        }
    }
}