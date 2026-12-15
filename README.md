# 稻风 · 阳菜子的夏日

**[直接游玩](https://wybaby168.github.io/ricewind/)**　·　[下载离线版](https://github.com/wybaby168/ricewind/raw/main/standalone/ricewind.html)　·　[头部建模工程](art/hinako-v23.blend)　·　[实测记录](validation-v23/README.md)

在水田与山林之间骑行，在外婆的老屋门口停下车，翻翻相册，听一会儿风铃。沿途有五张明信片可以收集。天气和光线随时间改变，也可以在旅途设置里选择清晨、晴空或一场阵雨。

[![稻风 · 日落时分的游戏画面](validation-v18/sunset.jpg)](https://wybaby168.github.io/ricewind/)

## 开始游玩

<img align="right" width="136" alt="扫码打开稻风" src="docs/play.png">

**手机**　点「出发，去田野」。左手控制方向，右手按住「踩踏」向前，上滑加速。步行时按住「前进」向上滑动即可跑步。单指拖动画面环顾，双指缩放。停稳后点「下车」，站定后点「打招呼」或「撩发」。按相机按钮三次切换到人物特写，也可以直接轻点头发。

**电脑**　用 WASD 或方向键移动，空格刹车，Shift 加速。F 上下车，E 互动或按车铃，G 问候，J 撩发，B 查看手帖，C 切换镜头。鼠标拖动环顾，滚轮缩放。H 隐藏界面，P 暂停，R 回到路上。

**离线**　网页设置中可以下载完整的单文件版。也可以直接打开工程内的 [standalone/ricewind.html](standalone/ricewind.html)。需要支持 WebGL 2 的浏览器。进度保存在当前浏览器的本地存储中。手机如遇卡顿，可将画质切换到「轻盈」。

<br clear="right">

## 阳菜子 · V23

[![左侧 V22、右侧 V23。斜侧、另一侧和接近侧面的网页眼角对照](art/hinako-v23-canthus.jpg)](art/hinako-v23-canthus.jpg)

转到侧面，可以看到内眼角圆钝的泪阜和贴近眼白的半月皱襞。睑缘沿眼球表面滑动，眨眼时内眼角的起伏随之收拢。上图隐藏了发束，下图是实际游戏里的角色。

[![圆脸设定、V22 和 V23 的网页实景](art/hinako-v23-game-front.jpg)](art/hinako-v23-game.jpg)

[实景转头](art/hinako-v23-game.jpg)　·　[三视图](art/hinako-v23-angles.jpg)　·　[眼睛比例](art/hinako-v23-eyes.jpg)　·　[表情](art/hinako-v23-expressions.jpg)　·　[有声特写](https://github.com/wybaby168/ricewind/raw/main/validation-v23/portrait.mp4)　·　[游戏录像](https://github.com/wybaby168/ricewind/raw/main/validation-v23/play.mp4)

下载后打开[本地对照页](validation-v23/review.html#corner)，可切换七组眼部特写，并拖动分界线和设定图比较。V23 继续使用 V22 的 MetaHuman 配准头模，在网页生成动态内眦、睑缘和睫毛。[建模记录](validation-v23/README.md)包含解剖参考、测量方法与真机数据。

[可编辑 Blender 工程](art/hinako-v23.blend)　·　[动画 GLB](art/hinako-poses-v23.glb)　·　[分件 GLB](art/hinako-head-modules-v23.glb)　·　[制作说明](authoring/metahuman/README.md)

### 眼球与眼睑 · V18.5

[![左侧 V18.4，右侧 V18.5，分别是平视、斜侧与接近侧面的游戏特写](art/hinako-v18-lid-contact.jpg)](validation-v18/review.html#contact)

旧版用眼眶最深的采样点定位整颗眼球，斜看时，眼角会露出一片偏红的内衬。这一版用上下眼睑中段共同定位，在 [Sculta](art/sculta/README.md) 里重新画了虹膜和瞳孔的剖面。角膜顶点按画面从左到右向前移动 2.25 和 3.90 毫米。两眼间距、眼裂轮廓与虹膜直径保持不变。

眼睑沿眼球表面滑动。内侧组织与皮肤切口共用顶点，外眼角的支撑曲面可在 Blender 中用第 25 个形态键调整。按模型坐标，平视时四段睑缘中段到眼球表面的平均距离从 1.64–4.14 毫米降至 0.23–0.32 毫米。[查看测量方法和结果](validation-v18/README.md#眼睑与表情)。

[![同机位对照，依次为圆脸设定、V18.4 与 V18.5](art/hinako-v18-sculta.jpg)](art/hinako-v18-sculta.jpg)

[可编辑头部](art/hinako-v18.blend)　·　[Sculta 源文件](art/sculta/)　·　[上版对照](https://github.com/wybaby168/ricewind/tree/v18.4.0)

[![上排是圆脸三视图，下排是游戏角色的三维正交视图](art/hinako-v18-comparison.jpg)](art/hinako-v18-comparison.jpg)

[![设定、调整前、调整后，三张正脸使用相同头宽](art/hinako-v18-proportions.jpg)](art/hinako-v18-proportions.jpg)

保留上版按两耳外缘校正的双眼间距、眼睑开口和唇线，随新曲面重烘焙皮肤和局部遮蔽。可查看[眼周放大图](art/hinako-v18-round-eyes.jpg)及[尺寸记录](validation-v18/portrait/proportions.json)。

对照[日常发型](art/hinako-v18-design.png)和[收起刘海的转面图](art/hinako-v18-anatomy.png)，重梳了刘海、鬓角和发尾。正面能看到下眼睑贴着眼球移动，转到侧面能看到发夹下方的头发绕向耳后。

[![左右侧光下的脸部曲面与法线方向](art/hinako-v18-surface.jpg)](validation-v18/normals.json)

对照页提供[设定与三维模型的叠图滑块](validation-v18/review.html#compare)，下载工程后可本地打开。还可以查看[眼睑特写](art/hinako-v18-eyes.jpg)和 [Blender 渲染](validation-v18/blender-preview.png)。

[![阳菜子挥手、微笑、撩发时的游戏画面](art/hinako-v18-motion.jpg)](https://github.com/wybaby168/ricewind/raw/main/validation-v18/summer.mp4)

[看有声游戏短片](https://github.com/wybaby168/ricewind/raw/main/validation-v18/summer.mp4)　·　[查看各时段与动作记录](validation-v18/README.md)

下车站定，按 **G**。阳菜子会抬眼看过来，扬眉、点头、挥手，打完招呼再收起笑容。镜头拉近时能看到张口时上下牙和舌头的动作。打开声音，能听到她说「你好呀！今天的风，很舒服呢。」嘴唇和舌尖会跟着音节动，停顿时轻轻吸气。按 **J**，她会把鬓发拨到耳边。移动可以打断手势。

在旅途设置里选「田野的风」，试试从静风切到强风，再改变风向。看稻穗和枝叶如何倒向另一边，也可以走到老屋檐下，观察风铃下的纸签。

把时间调到「日落」，沿着水渠骑一段路。停稳后切到人物特写，等阳菜子缓过气来。她会轻轻张口吸气，视线先移向远处，接着抬起下巴，嘴角慢慢扬起。坐在车上和下车站立都能看到这组动作。

跑起来时注意她的肩膀和嘴唇。用力踩踏或奔跑时，会听到随体力消耗变化的吸气和呼气。松开按键后呼吸逐渐放缓。风向改变时，刘海、发尾、领结和裙摆先后转向。侧拍和特写时按前进仍沿原来的方向移动。

细腻画质下，桌面版能看到夕阳穿过树冠。切到特写，焦点落在脸上，远处的田野变柔。手机保留分时光照、山雾、风动和水面反光，省去景深和光束的额外采样。

### 头发和双眼 · V14

[![原画、V13 与 V14 的刘海和双眼特写](art/hinako-v14-eyes.jpg)](art/hinako-v14-eyes.jpg)

- 参照原画，在 Blender 里重新梳理偏分短发。刘海从发缝向左轻扫，发夹下方和耳朵上方留出细碎鬓发。每束头发的末端逐渐透光。
- 虹膜保留茶棕色的深浅变化。角膜随光线和视角产生反光，眼睑在眨眼时跟着眼球表面闭合。站定时人物会短暂看向镜头，骑行时仍以看路为主。

[8 秒动态近景](https://github.com/wybaby168/ricewind/raw/main/validation-v14/portrait-motion.mp4)　·　[正面对比](art/hinako-v14-review.jpg)　·　[转头对比](art/hinako-v14-turn.jpg)　·　[游戏内侧脸](validation-v14/game-side.jpg)　·　[Blender 渲染图](validation-v14/blender-preview.png)

### 从走路到跑步 · V13 动作沿用至今

[![左右对照同速度下的步幅与摆臂](validation-v13/running.jpg)](https://github.com/wybaby168/ricewind/raw/main/validation-v13/run-comparison.mp4)

[观看 6 秒跑姿对照](https://github.com/wybaby168/ricewind/raw/main/validation-v13/run-comparison.mp4)。同样以 3.05 米 / 秒跑步时，步频从每分钟约 251 步降到 181 步。肩膀与骨盆反向转动，手肘弯曲随步幅变化。支撑期固定前脚掌，离地时让脚跟自然抬起，再收回小腿。

## 性能与验证

[![V14 与 V15 日落对照](art/hinako-v15-light.jpg)](art/hinako-v15-light.jpg)

| 文件合计 | V22 | V23 |
| --- | ---: | ---: |
| 手机网页首载 | 8.382 MB | 8.385 MB |
| 完整离线 HTML | 15.087 MB | 15.090 MB |

一台安卓手机中画质短测平均骑行 46.5 帧、跑步 49.6 帧、放大特写 51.7 帧。见[真机原始数据](validation-v23/android.json)。

网页加载发根、发束范围和 Blender 引导曲线，再按距离生成 503 束或 146 束头发。压缩前后两档共十个模块的渲染数据完全一致。桌面和移动版分别使用不同尺寸的纹理。首载为浏览器选择的文件总大小，实际网络流量受缓存和传输压缩影响。

[角色与动作检查、手机测试范围和网页验证](validation-v23/README.md)　·　[手机浏览器模拟帧间隔](validation-v23/mobile-timing.json)

## 开发与美术

使用 Node.js 20+ 和 npm。从仓库根目录执行以下命令。

```sh
npm ci
npm run build
npm run verify:package
npm run preview
```

访问 [本地游戏](http://127.0.0.1:4173/)。保留预览服务，在另一个终端运行 `npm run verify:mobile` 可使用本机 Chrome 做触屏、布局及 WebGL 恢复测试。运行 `npm run verify:input` 检查特写拾取、手势中断和风力设置，`npm run verify:wind` 检查植被和风铃。`npm run verify:character` 可检查头颈接合、眼角穿透、眨眼、口腔、发束碰撞、跑步和衣物运动。`npm run verify:audio` 测试有声问候和换气，`npm run verify:skin` 检查身体、脸与颈部的底色。

[开发与模型制作说明](START_HERE_中文.md)列出 Blender 工程、GLB 资源、重建顺序和各项检查。网页只需部署 `dist/` 目录，包含下载按钮对应的完整 HTML。最初的公开版本保留在 [v11.0.0](https://github.com/wybaby168/ricewind/tree/v11.0.0)。

## 素材与依赖

角色身体、基础动作、头发、头模和口腔沿用原工程中的 Meshy 素材，V18 沿用角色骨骼，在本地用 Sculta、Blender 与游戏着色器完成精修。原工程保留了角色设定、场景参考与资源来源。游戏以 Three.js 驱动，环境声由浏览器合成。[问候](third_party/hinako-voice.md)在本地用 Qwen3-TTS 设计原创音色，[运动呼吸](third_party/hinako-breath.md)取自 Ashe Kirk 的 CC0 录音。两者都能离线播放。第三方依赖声明见 [third_party](third_party/README.md)，参考模型的原始许可见 [MakeHuman 资源目录](src/references/makehuman/)。
