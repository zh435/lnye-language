/**
 * 玲音 Demo · 由 LNYE 编译器生成（鸿蒙 ArkTS / ArkUI 目标）
 * 改界面请改对应的 .lnye 源码，不要直接手改这个文件
 */
import { promptAction } from '@kit.ArkUI';
import { http } from '@kit.NetworkKit';
import { common, Want } from '@kit.AbilityKit';

@Entry
@Component
struct Index {
  @State 文字_标题: string = "我是可以切换的面板"
  @State 显示_面板: boolean = true

  build() {
    Scroll() {
      Column() {
        Row({ space: 12 }) {
          Image($r('app.media.tou'))
            .width(56)
            .height(56)
            .borderRadius(28)
            .objectFit(ImageFit.Cover)
          Column() {
            Text("玲语言 · 鸿蒙版")
              .fontColor('#1F2430')
              .fontSize(22)
              .fontWeight(FontWeight.Bold)
            Text("同一份代码，编译成 ArkTS")
              .margin({ top: 6, right: 0, bottom: 0, left: 0 })
              .fontColor('#7A8494')
              .fontSize(13)
          }
        }
          .width('100%')
          .alignItems(VerticalAlign.Center)
        Column() {
          Text("今天做了什么")
            .margin({ top: 0, right: 0, bottom: 10, left: 0 })
            .fontSize(17)
          Text("中文属性直接映射成 ArkUI 属性")
            .fontColor('#4A5568')
            .fontSize(14)
            .lineHeight(22)
          Image('https://aka.doubaocdn.com/s/1kNiresmCa')
            .width('100%')
            .height(160)
            .margin({ top: 12, right: 0, bottom: 0, left: 0 })
            .borderRadius(12)
            .objectFit(ImageFit.Cover)
        }
          .backgroundColor('#FFFFFF')
          .padding(16)
          .margin({ top: 18, right: 0, bottom: 0, left: 0 })
          .borderRadius(16)
          .border({ width: 1, color: '#E6EAF2', style: BorderStyle.Solid })
          .shadow({ radius: 18, color: 'rgba(31,36,48,0.08)', offsetX: 0, offsetY: 6 })
        List() {
          ListItem() {
            Text("第一项")
              .padding(10)
              .fontSize(15)
          }
          ListItem() {
            Text("第二项")
              .padding(10)
              .fontSize(15)
          }
        }
          .width('100%')
          .margin({ top: 14, right: 0, bottom: 0, left: 0 })
        TextInput({ placeholder: "输入昵称" })
          .width('100%')
          .height(44)
          .backgroundColor('#FFFFFF')
          .margin({ top: 14, right: 0, bottom: 0, left: 0 })
          .borderRadius(10)
        Button("点我打招呼")
          .width('100%')
          .height(46)
          .backgroundColor('#2F6BFF')
          .margin({ top: 14, right: 0, bottom: 0, left: 0 })
          .borderRadius(12)
          .type(ButtonType.Normal)
          .onClick(() => {
            promptAction.showToast({ message: "你好，鸿蒙" })
          })
          .fontColor('#FFFFFF')
          .fontSize(16)
        Row({ space: 10 }) {
          Button("显示/隐藏")
            .onClick(() => {
              this.显示_面板 = !this.显示_面板
            })
          Button("改标题")
            .onClick(() => {
              this.文字_标题 = "标题被改掉了"
            })
        }
          .margin({ top: 10, right: 0, bottom: 0, left: 0 })
        Column() {
          Text(this.文字_标题)
            .fontSize(15)
        }
          .backgroundColor('#FFFFFF')
          .padding(16)
          .margin({ top: 12, right: 0, bottom: 0, left: 0 })
          .borderRadius(16)
          .border({ width: 1, color: '#E6EAF2', style: BorderStyle.Solid })
          .shadow({ radius: 18, color: 'rgba(31,36,48,0.08)', offsetX: 0, offsetY: 6 })
          .visibility(this.显示_面板 ? Visibility.Visible : Visibility.None)
      }
        .width('100%')
        .backgroundColor('#F4F6FA')
        .padding(20)
    }
    .width('100%')
    .height('100%')
    .align(Alignment.Top)
    .backgroundColor('#F4F6FA')
    .scrollBar(BarState.Off)
  }

  打开网址(网址: string): void {
    const 上下文 = getContext(this) as common.UIAbilityContext;
    const want: Want = { action: 'ohos.want.action.viewData', uri: 网址 };
    上下文.startAbility(want).catch(() => {
      promptAction.showToast({ message: '打不开这个地址：' + 网址 });
    });
  }

  发请求(网址: string): void {
    const 请求 = http.createHttp();
    请求.request(网址, { method: http.RequestMethod.GET }, (错, 数据) => {
      请求.destroy();
      if (!错) {
        promptAction.showToast({ message: String(数据.result).slice(0, 80) });
      } else {
        promptAction.showToast({ message: '请求失败：' + 网址 });
      }
    });
  }
}
