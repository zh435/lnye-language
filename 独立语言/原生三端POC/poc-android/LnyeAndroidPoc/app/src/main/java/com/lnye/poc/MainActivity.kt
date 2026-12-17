package com.lnye.poc

import android.app.Activity
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * 玲语言 · 安卓原生 POC
 * 用 Kotlin 系统控件还原手机备忘录里的 #lnye 界面稿：
 *   盒子1：宽300 高600 圆角15 位置=相对（FrameLayout 容器）
 *   盒子2：宽50 高50 圆角10 位置=绝对（容器内按 margin 绝对定位的按钮）
 *   后端：点击“盒子2”时调用=点盒子2
 * 全程原生 View 渲染，不使用 HTML / WebView / Node。
 */
class MainActivity : Activity() {

    private lateinit var 状态文本: TextView
    private var 点击次数 = 0

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    private fun 圆角背景(颜色: String, 圆角dp: Int): GradientDrawable =
        GradientDrawable().apply {
            setColor(Color.parseColor(颜色))
            cornerRadius = dp(圆角dp).toFloat()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val 根 = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(32), dp(24), dp(24))
            setBackgroundColor(Color.WHITE)
        }

        val 标题 = TextView(this).apply {
            text = "玲语言 · 安卓原生 POC（Kotlin）"
            textSize = 20f
            setTextColor(Color.BLACK)
        }
        根.addView(标题)

        val 副标题 = TextView(this).apply {
            text = "#lnye 盒子树 → 原生 View；事件：点击“盒子2”"
            textSize = 13f
            setTextColor(Color.GRAY)
            setPadding(0, dp(6), 0, dp(16))
        }
        根.addView(副标题)

        // 盒子1：宽300 高600 圆角15 位置=相对（FrameLayout 作为相对容器）
        val 盒子1 = FrameLayout(this).apply {
            background = 圆角背景("#F2F4F8", 15)
            layoutParams = LinearLayout.LayoutParams(dp(300), dp(600))
        }

        val 盒子1说明 = TextView(this).apply {
            text = "盒子1\n宽300 高600\n圆角15 位置=相对"
            textSize = 13f
            setTextColor(Color.DKGRAY)
            setPadding(dp(16), dp(16), dp(16), dp(16))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { gravity = Gravity.TOP or Gravity.START }
        }
        盒子1.addView(盒子1说明)

        // 盒子2：宽50 高50 圆角10 位置=绝对（在盒子1内用 margin 绝对定位）
        val 盒子2 = Button(this).apply {
            text = "盒子2"
            textSize = 11f
            setTextColor(Color.WHITE)
            setPadding(0, 0, 0, 0)
            minWidth = 0
            minimumWidth = 0
            minHeight = 0
            minimumHeight = 0
            background = 圆角背景("#4C8DFF", 10)
            layoutParams = FrameLayout.LayoutParams(dp(50), dp(50)).apply {
                leftMargin = dp(40)
                topMargin = dp(120)
            }
            setOnClickListener { 点盒子2() }
        }
        盒子1.addView(盒子2)

        根.addView(盒子1)

        状态文本 = TextView(this).apply {
            text = "等待点击 盒子2 …"
            textSize = 14f
            setTextColor(Color.parseColor("#1A7F37"))
            setPadding(0, dp(20), 0, 0)
        }
        根.addView(状态文本)

        val 滚动 = ScrollView(this)
        滚动.addView(根)
        setContentView(滚动)
    }

    // 后端事件函数：点击“盒子2”时调用=点盒子2
    private fun 点盒子2() {
        点击次数 += 1
        状态文本.text =
            "触发[点击] 元素[盒子2] → 调用 点盒子2()，第 $点击次数 次\n原生 Kotlin 控件渲染，无 HTML、无 Node。"
    }
}
