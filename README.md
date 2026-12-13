# 稻风 · 阳菜子的夏日

**[直接游玩](https://wybaby168.github.io/ricewind/)**　·　[下载离线版](https://github.com/wybaby168/ricewind/raw/main/standalone/ricewind.html)　·　[头部建模工程](art/hinako-v13.blend)　·　[实测记录](validation-v13/README.md)

在水田与山林之间骑行，在外婆的老屋门口停下车，翻翻相册，听一会儿风铃。沿途有五张明信片可以收集。天气和光线随时间改变，也可以在旅途设置里选择清晨、晴空或一场阵雨。

[![稻风 · 乡间骑行实机画面](validation-v13/riding.jpg)](https://wybaby168.github.io/ricewind/)

## 开始游玩

<img align="right" width="136" alt="扫码打开稻风" src="docs/play.png">

**手机**　点「出发，去田野」。左手控制方向，右手按住「踩踏」向前，上滑加速。步行时按住「前进」向上滑动即可跑步。单指拖动画面环顾，双指缩放。停稳后点「下车」，站定后可以打招呼。按相机按钮三次切换到人物特写。

**电脑**　用 WASD 或方向键移动，空格刹车，Shift 加速。F 上下车，E 互动或按车铃，G 问候，B 查看手帖，C 切换镜头。鼠标拖动环顾，滚轮缩放。H 隐藏界面，P 暂停，R 回到路上。

**离线**　网页设置中可以下载完整的单文件版。也可以直接打开工程内的 [standalone/ricewind.html](standalone/ricewind.html)。需要支持 WebGL 2 的浏览器。进度保存在当前浏览器的本地存储中。手机如遇卡顿，可将画质切换到「轻盈」。

<br clear="right">

## 阳菜子 · V13

[![原画、V12 与 V13 的正面造型对照](art/hinako-v13-review.jpg)](art/hinako-v13-review.jpg)

- 在 Blender 调整眼睑、眼下弧面、鼻根、笑肌和唇形。双眼根据同一个目标转动，站定后靠近镜头会短暂对视，移动时视线逐渐转向前方。
- 重做内外眼角和眨眼时的眼睑内壁，缝合眼眶裁切后没有对齐的三角面。用两级模型在不同角度检查睁眼、半闭和闭眼。
- 用偏分的多层发束塑造刘海、鬓角和后发。发根较密，末端透光。低细节级别减少发片与睫毛，保留发夹和眼睛的完整结构。

[眼角修复前后](art/hinako-v13-socket.jpg)　·　[眼部放大](art/hinako-v13-eyes.jpg)　·　[转侧](art/hinako-v13-turn.jpg)　·　[网页侧脸实拍](validation-v13/game-side.jpg)　·　[Blender 棚拍](validation-v13/blender-preview.png)

### 从走路到跑步

[![左右对照同速度下的步幅与摆臂](validation-v13/running.jpg)](https://github.com/wybaby168/ricewind/raw/main/validation-v13/run-comparison.mp4)

[观看 6 秒跑姿对照](https://github.com/wybaby168/ricewind/raw/main/validation-v13/run-comparison.mp4)。同样以 3.05 米 / 秒跑步时，步频从每分钟约 251 步降到 181 步。肩膀与骨盆反向转动，手肘弯曲随步幅变化。支撑期固定前脚掌，离地时让脚跟自然抬起，再收回小腿。

## 性能与验证

| 文件合计 | V12 | V13 |
| --- | ---: | ---: |
| 手机网页首载 | 9.97 MB | 7.26 MB |
| 完整离线 HTML | 16.70 MB | 13.42 MB |

网页只传输梳理头发所需的尺寸和发根，加载时生成各层发束。两种资源在运行时生成的发型几何已逐项对比。桌面和移动版分别使用不同尺寸的纹理。首载为浏览器选择的文件总大小，实际网络流量受缓存和传输压缩影响。

[角色与动作检查、手机测试范围和网页验证](validation-v13/README.md)　·　[移动版人物特写](validation-v13/mobile-face.jpg)

## 开发与美术

使用 Node.js 20+ 和 npm。从仓库根目录执行以下命令。

```sh
npm ci
npm run build
npm run verify:package
npm run preview
```

访问 [本地游戏](http://127.0.0.1:4173/)。保留预览服务，在另一个终端运行 `npm run verify:mobile` 可使用本机 Chrome 做触屏、布局及 WebGL 恢复测试。运行 `npm run verify:character` 可检查头颈接合、眼角穿透、眨眼、口腔、发束碰撞、跑步和衣物运动。

[开发与模型制作说明](START_HERE_中文.md)列出 Blender 工程、GLB 资源、重建顺序和各项检查。网页只需部署 `dist/` 目录，包含下载按钮对应的完整 HTML。最初的公开版本保留在 [v11.0.0](https://github.com/wybaby168/ricewind/tree/v11.0.0)。

## 素材与依赖

角色身体、基础动作、头发、头模和口腔沿用原工程中的 Meshy 素材，V13 在本地用 Blender 和游戏骨骼完成精修。原工程保留了角色设定、场景参考与资源来源。游戏以 Three.js 驱动，环境声由浏览器合成。第三方依赖声明见 [third_party](third_party/README.md)，参考模型的原始许可见 [MakeHuman 资源目录](src/references/makehuman/)。
