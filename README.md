# 稻风 · 阳菜子的夏日

**[直接游玩](https://wybaby168.github.io/ricewind/)**　·　[下载离线版](https://github.com/wybaby168/ricewind/raw/main/standalone/ricewind.html)　·　[头部建模工程](art/hinako-v12.blend)　·　[实测记录](validation-v12/README.md)

在水田与山林之间骑行，在外婆的老屋门口停下车，翻翻相册，听一会儿风铃。沿途有五张明信片可以收集。天气和光线随时间改变，也可以在旅途设置里选择清晨、晴空或一场阵雨。

[![稻风 · 乡间骑行实机画面](validation-v12/riding.jpg)](https://wybaby168.github.io/ricewind/)

## 开始游玩

<img align="right" width="136" alt="扫码打开稻风" src="docs/play.png">

**手机**　点「出发，去田野」。左手控制方向，右手按住「踩踏」向前，上滑加速。单指拖动画面环顾，双指缩放。停稳后点「下车」，站定后可以打招呼。按相机按钮三次切换到人物特写。

**电脑**　用 WASD 或方向键移动，空格刹车，Shift 加速。F 上下车，E 互动或按车铃，G 问候，B 查看手帖，C 切换镜头。鼠标拖动环顾，滚轮缩放。H 隐藏界面，P 暂停，R 回到路上。

**离线**　网页设置中可以下载完整的单文件版。也可以直接打开工程内的 [standalone/ricewind.html](standalone/ricewind.html)。需要支持 WebGL 2 的浏览器。进度保存在当前浏览器的本地存储中。手机如遇卡顿，可将画质切换到「轻盈」。

<br clear="right">

## 阳菜子 · V12

[![阳菜子原画、V11 与 V12 的正面造型对照](art/hinako-v12-review.jpg)](art/hinako-v12-review.jpg)

- 在 Blender 中调整鼻梁、鼻翼、面颊、笑肌和下颌，让远近两级网格使用同一组形态变化。保留原有颈缝、眼睑和口腔装配。
- 加入单独绑定的象牙白镂空发夹，补足发顶、刘海与鬓角的发束。重新计算风动时发束与脸部之间的安全距离。
- 调整栗色虹膜、角膜反光与头颈肤色。68 束睫毛跟随眨眼，远景略去这些细节。
- 触屏设备默认使用均衡或轻盈画质。按视野和距离减少植被绘制，控制阴影与画布大小，暂停时停止重复绘制。

[正面大图](validation-v12/portraits/v12-front.png)　·　[侧转](validation-v12/portraits/v12-turn.png)　·　[侧面](validation-v12/portraits/v12-side.png)　·　[安卓实机特写](validation-v12/android-face.jpg)

## 性能与验证

| 项目 | V11 | V12 |
| --- | ---: | ---: |
| 手机网页首载文件合计 | 30.98 MB | 9.97 MB |
| 完整离线 HTML | 30.98 MB | 16.70 MB |
| 安卓真机骑行短测 | 20.0 FPS | 48.4 FPS |
| 每帧平均提交三角形 | 470 万 | 82 万 |

同一台 Android 15 手机在默认画质下测试，V11 为细腻，V12 为均衡。两次从同一起点出发，各采集约 4 秒浏览器动画帧。数值反映这台设备的短时表现，详见[测试条件、限制及数据](validation-v12/README.md)。

## 开发与美术

使用 Node.js 20+ 和 npm。从仓库根目录执行以下命令。

```sh
npm ci
npm run build
npm run verify:package
npm run preview
```

访问 [本地游戏](http://127.0.0.1:4173/)。保留预览服务，在另一个终端运行 `npm run verify:mobile` 可使用本机 Chrome 做触屏、布局及 WebGL 恢复测试。运行 `npm run verify:character` 可检查头颈接合、眼睛、口腔、发夹和发束碰撞。

[开发与模型制作说明](START_HERE_中文.md)列出 Blender 工程、GLB 资源、重建顺序和各项检查。网页只需部署 `dist/` 目录，包含下载按钮对应的完整 HTML。最初的公开版本保留在 [v11.0.0](https://github.com/wybaby168/ricewind/tree/v11.0.0)。

## 素材与依赖

角色身体、基础动作、头发、头模和口腔沿用原工程中的 Meshy 素材，V12 在本地完成精修。原工程保留了角色设定、场景参考与资源来源。游戏以 Three.js 驱动，环境声由浏览器合成。第三方依赖声明见 [third_party](third_party/README.md)，参考模型的原始许可见 [MakeHuman 资源目录](src/references/makehuman/)。
