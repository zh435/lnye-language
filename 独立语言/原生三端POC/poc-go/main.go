package main

import (
	"encoding/json"
	"fmt"
)

// 盒子：#lnye 界面块解析后的“平台无关界面节点”，三端共用同一份 IR。
// 注意一个真实的坑：Go 的 encoding/json 只序列化“导出字段”（首字母大写），
// 而中文首字不被识别为大写，所以内部字段用英文大写命名，再用 json tag 输出成中文键。
// （中文类型名/函数名仍可正常编译调用，见下方“盒子”“点盒子2”。）
type 盒子 struct {
	Name     string  `json:"名称"`
	Width    int     `json:"宽"`
	Height   int     `json:"高"`
	Radius   int     `json:"圆角"`
	Pos      string  `json:"位置"`
	Children []盒子  `json:"子盒子,omitempty"`
	Events   []事件  `json:"事件,omitempty"`
}

type 事件 struct {
	Trigger string `json:"触发"`
	Element string `json:"元素"`
	Call    string `json:"调用"`
}

// 点盒子2：事件函数（中文函数名在 Go 里可正常编译/调用，验证“事件 -> 函数”闭环）
func 点盒子2(元素名, 事件名 string) string {
	return fmt.Sprintf("触发[%s] 元素[%s] -> 调用 点盒子2()，界面状态已更新", 事件名, 元素名)
}

// 构建界面：严格还原手机备忘录截图里的 #lnye 稿
func 构建界面() 盒子 {
	盒子2 := 盒子{Name: "盒子2", Width: 50, Height: 50, Radius: 10, Pos: "绝对"}
	return 盒子{
		Name: "盒子1", Width: 300, Height: 600, Radius: 15, Pos: "相对",
		Children: []盒子{盒子2},
		Events:   []事件{{Trigger: "点击", Element: "盒子2", Call: "点盒子2"}},
	}
}

func 打印树(b 盒子, 缩进 string) {
	fmt.Printf("%s└─ %s  宽=%d 高=%d 圆角=%d 位置=%s\n", 缩进, b.Name, b.Width, b.Height, b.Radius, b.Pos)
	for _, c := range b.Children {
		打印树(c, 缩进+"   ")
	}
}

func main() {
	fmt.Println("=== 玲语言·原生核心 三端可行性 POC（Go 原生编译，运行不依赖 Node）===")
	界面 := 构建界面()

	fmt.Println("\n[1] 界面 IR 树（还原备忘录 #lnye 稿）")
	打印树(界面, "")

	fmt.Println("\n[2] 事件闭环：点击 盒子2")
	for _, e := range 界面.Events {
		if e.Element == "盒子2" && e.Trigger == "点击" {
			fmt.Println("  " + 点盒子2(e.Element, e.Trigger))
		}
	}

	fmt.Println("\n[3] 界面 IR 序列化为 JSON（三端共享的界面描述）")
	数据, _ := json.MarshalIndent(界面, "", "  ")
	fmt.Println(string(数据))

	fmt.Println("\n[4] 同一份 IR 的三端原生落地")
	fmt.Println("  Windows EXE : GOOS=windows 交叉编译，Win32/WinUI 原生控件渲染")
	fmt.Println("  网页 WASM   : GOOS=js/wasm 编译成 WebAssembly，浏览器原生运行（无需 Node）")
	fmt.Println("  安卓 APK    : 核心经 NDK 编 .so，UI 用 Kotlin + Jetpack Compose，Gradle 出 APK")
}
