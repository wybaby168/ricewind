# 稻风 · 阳菜子的夏日

**[直接游玩](https://wybaby168.github.io/ricewind/)**　·　[下载离线版](https://github.com/wybaby168/ricewind/raw/main/standalone/ricewind.html)　·　[头部建模工程](art/hinako-v16.blend)　·　[实测记录](validation-v16/README.md)

在水田与山林之间骑行，在外婆的老屋门口停下车，翻翻相册，听一会儿风铃。沿途有五张明信片可以收集。天气和光线随时间改变，也可以在旅途设置里选择清晨、晴空或一场阵雨。

[![稻风 · 日落时分的游戏画面](validation-v16/sunset.jpg)](https://wybaby168.github.io/ricewind/)

## 开始游玩

<img align="right" width="136" alt="扫码打开稻风" src="docs/play.png">

**手机**　点「出发，去田野」。左手控制方向，右手按住「踩踏」向前，上滑加速。步行时按住「前进」向上滑动即可跑步。单指拖动画面环顾，双指缩放。停稳后点「下车」，站定后点「打招呼」或「撩发」。按相机按钮三次切换到人物特写，也可以直接轻点头发。

**电脑**　用 WASD 或方向键移动，空格刹车，Shift 加速。F 上下车，E 互动或按车铃，G 问候，J 撩发，B 查看手帖，C 切换镜头。鼠标拖动环顾，滚轮缩放。H 隐藏界面，P 暂停，R 回到路上。

**离线**　网页设置中可以下载完整的单文件版。也可以直接打开工程内的 [standalone/ricewind.html](standalone/ricewind.html)。需要支持 WebGL 2 的浏览器。进度保存在当前浏览器的本地存储中。手机如遇卡顿，可将画质切换到「轻盈」。

<br clear="right">

## 阳菜子 · V16

[![阳菜子挥手、微笑、撩发时的游戏画面](art/hinako-v16-motion.jpg)](https://github.com/wybaby168/ricewind/raw/main/validation-v16/summer.mp4)

[看 42 秒游戏短片](https://github.com/wybaby168/ricewind/raw/main/validation-v16/summer.mp4)　·　[查看各时段与动作记录](validation-v16/README.md)

下车站定，按 **G**。阳菜子会抬眼看过来，扬眉、点头、挥手，打完招呼再收起笑容。镜头拉近时能看到张口时上下牙和舌头的动作。问候配有口型和字幕，没有配音。按 **J**，她会把鬓发拨到耳边。移动可以打断手势。

在旅途设置里选「田野的风」，试试从静风切到强风，再改变风向。看稻穗和枝叶如何倒向另一边，也可以走到老屋檐下，观察风铃下的纸签。

把时间调到「日落」，沿着水渠骑一段路。停稳后切到人物特写，等阳菜子缓过气来。她会轻轻张口吸气，视线先移向远处，接着抬起下巴，嘴角慢慢扬起。坐在车上和下车站立都能看到这组动作。

跑起来时注意她的肩膀和嘴唇。跑步时换气比骑车更快，松开按键后呼吸逐渐放缓。风向改变时，刘海、发尾、领结和裙摆先后转向。侧拍和特写时按前进仍沿原来的方向移动。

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

| 文件合计 | V15 | V16 |
| --- | ---: | ---: |
| 手机网页首载 | 7.32 MB | 7.35 MB |
| 完整离线 HTML | 13.49 MB | 13.50 MB |

网页加载发根、发束范围和 Blender 引导曲线，再按距离生成 503 束或 146 束头发。压缩前后两档共十个模块的渲染数据完全一致。桌面和移动版分别使用不同尺寸的纹理。首载为浏览器选择的文件总大小，实际网络流量受缓存和传输压缩影响。

[角色与动作检查、手机测试范围和网页验证](validation-v16/README.md)　·　[移动版人物特写](validation-v16/mobile-face.jpg)

## 开发与美术

使用 Node.js 20+ 和 npm。从仓库根目录执行以下命令。

```sh
npm ci
npm run build
npm run verify:package
npm run preview
```

访问 [本地游戏](http://127.0.0.1:4173/)。保留预览服务，在另一个终端运行 `npm run verify:mobile` 可使用本机 Chrome 做触屏、布局及 WebGL 恢复测试。运行 `npm run verify:input` 检查特写拾取、手势中断和风力设置，`npm run verify:wind` 检查植被和风铃。`npm run verify:character` 可检查头颈接合、眼角穿透、眨眼、口腔、发束碰撞、跑步和衣物运动。

[开发与模型制作说明](START_HERE_中文.md)列出 Blender 工程、GLB 资源、重建顺序和各项检查。网页只需部署 `dist/` 目录，包含下载按钮对应的完整 HTML。最初的公开版本保留在 [v11.0.0](https://github.com/wybaby168/ricewind/tree/v11.0.0)。

## 素材与依赖

角色身体、基础动作、头发、头模和口腔沿用原工程中的 Meshy 素材，V16 沿用角色骨骼，在本地用 Blender 与游戏着色器完成精修。原工程保留了角色设定、场景参考与资源来源。游戏以 Three.js 驱动，环境声由浏览器合成。第三方依赖声明见 [third_party](third_party/README.md)，参考模型的原始许可见 [MakeHuman 资源目录](src/references/makehuman/)。
