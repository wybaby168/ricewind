# 阳菜子 V22 · 眼睑、虹膜与表情

打开[本地对照页](review.html#scene)可切换横竖画面与五种机位，查看问候与拨发录像，也可以拉动分界线比较三视图。公开仓库可直接查看[游戏实景](../art/hinako-v22-game-front.jpg)、[眼周局部](../art/hinako-v22-eyes.jpg)与[表情](../art/hinako-v22-expressions.jpg)。

## 眼周对照

| 正面平均值 | 圆脸设定 | V21 | V22 |
| --- | ---: | ---: | ---: |
| 横向可见虹膜宽度 | 24.9 px | 26.7 px | 24.8 px |
| 上睫毛至虹膜下缘 | 21.3 px | 22.4 px | 20.9 px |
| 两眼虹膜中心横向间距 | 120.5 px | 121.0 px | 120.9 px |

[像素记录](eyes/registration.json)用同一张 724 像素宽的正面视图作为基准，先按两耳外缘定标，再从整张照片的相同位置提取水平和垂直明暗边界。读数约有 1 像素误差。竖向读数包含上睫毛，只用于评估可见轮廓。网页游戏和 UE 的透视截图保留自己的光照与镜头，不参与这张表的正交测量。

## 造型与动作

- [UE 原生校正](studio/Sculpt22.json)在同一份 DNA 的装配上叠加两条形态曲线。两眼的眼睑间距数据依次记录原始绑定、V20、V22。另有[Creator 外观参数](studio/Eyes22.json)、[关卡播放](studio/PIE.json)和[表演采样](studio/Capture.json)。9.4 秒样片含 282 帧，配音从 0.92 秒进入。
- [两档网页头模](surface.json)接收眼周局部位移并保留眼角附着位置。[法线检查](normals.json)未发现翻面。[Blender 回读](blender.json)检查雕刻层的顶点和动作时间点。[表情位移测试](fields-check.json)分别核对中性、颊部、眉部和鼻翼。
- [眼睑与角膜距离](eyes/lid-contact.json)共采样 5100 点，范围为 0.105 至 0.391 毫米。[常规视角](eyes/eye-socket.json)和[远侧眼加密视角](eyes/eye-socket-expanded.json)分别跟踪 18,448,670 和 33,027,966 条射线，未检测到透空、跨眼或闭眼露球。测试包含睁眼、半闭眼与闭眼，覆盖两档模型。
- 游戏内截图从发行文件运行，V21 和 V22 使用同一段操作与固定时间步。见[竖屏](game-mobile/shots.json)、[桌面](game/shots.json)、[打招呼](gesture.json)、[跑步](run.json)、[口腔](oral.json)和[音频](audio-mobile.json)。动作截图的固定步长不能用来推算帧率。

## 运行验证

[安装包检查](package.json)记录按设备选取的首载文件，移动端共 8,381,811 字节，完整离线文件 15,086,689 字节。[触屏布局](mobile-browser.json)和[实时帧间隔](mobile-timing.json)使用桌面 Chrome 模拟 412 × 804 视口，实际帧间隔测试的中、低画质均约 60 FPS。另见[离线输入](offline.json)和[本地文件核对](local.json)。

[安卓手机实测](android.json)通过 USB 在 Kiwi 浏览器加载相同的移动资源。测试脚本发送按钮与按键，在动画帧回调中统计游戏实际渲染计数的变化。中画质，绘图缓冲为 563 × 1099。骑行和跑步使用远景头模，特写自动切换到近景头模。

| 场景 | 实测 FPS | 帧间隔 P95 |
| --- | ---: | ---: |
| 骑行 | 48.33 | 24.81 ms |
| 跑步 | 51.43 | 24.81 ms |
| 人物特写 | 60.06 | 24.80 ms |
| 拉近观察 | 50.02 | 33.07 ms |

四段各持续约 4 至 5 秒，均未检测到超过 50.1 毫秒的帧间隔。随后的 USB 连接中断，打招呼与撩发没有本轮真机数据。单机短时结果无法代表长时间运行或其他机型。

## 线上核对

从[公开游戏](https://wybaby168.github.io/ricewind/)的移动和桌面入口实际进入，分别检查了 14 个首载资源。两组都与本地发行文件逐字节一致，角色报告 `MH_Hinako_Rig` 第 22 版，两档头模的顶点摘要与本地一致。桌面端在游戏菜单下载的离线 HTML 与本地文件一致。见[网络与运行记录](github-pages.json)、[线上正脸](pages-mobile/front.jpg)、[转头](pages-mobile/turn.jpg)、[侧面](pages-mobile/profile.jpg)和[问候](pages-mobile/greet.jpg)。截图来自桌面 Chrome 移动视口，安卓设备通过 USB 加载本地发行文件。

## 复查

从仓库根目录安装依赖后执行。[制作说明](../authoring/metahuman/README.md)另有烘焙和导出步骤。

```sh
npm run verify:files
npm run build
npm run verify:package
npm run verify:character
node tests/v22-surface.mjs validation-v22/fields-check.json
node scripts/measure-v22.mjs
node scripts/review-v22.mjs
node tests/v19-review.mjs validation-v22
node tests/v22-review.mjs validation-v22
```
