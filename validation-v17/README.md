# 稻风 V17 · 角色与有声实测

[直接游玩](https://wybaby168.github.io/ricewind/)　·　[24.6 秒有声录屏](summer.mp4)　·　[三视图叠看与动作回放](review.html)　·　[制作说明](../START_HERE_中文.md)

[![上排为设定，下排为相同尺度下三个角度的角色](../art/hinako-v17-comparison.jpg)](../art/hinako-v17-comparison.jpg)

## 脸型、眼神与皮肤

[设定](../art/hinako-v17-design.png)来自本次重新设计的圆脸三视图。[正面](portrait/front.png)、[斜侧](portrait/turn.png)和[侧面](portrait/profile.png)显示使用游戏材质的三维角色，镜头为正交投影，灯光固定。三张图共用同一比例，用设定正面的瞳距 121 像素定标。[相机记录](portrait/camera.json)中的 121.04 像素用于核对尺度。这个数值只反映相机配准，无法衡量整张脸的相似程度。侧面发尾的蓬松度、耳朵细节、眼下阴影和设定仍有区别。

- Blender 分别计算近景和远景头模，保护发根和颈部接合区域。[形态键和三角面记录](sculpt.json)显示两个精度都没有三角面翻转。可在[工程](../art/hinako-v17.blend)中查看 18 个部件、四组可变形发束和两套造型键。[工程复核](blender.json)与[静态装配清单](../art/hinako-head-modules-v17.json)记录了贴图和模型的校验值。
- 在[324 个眼眶视角](eyes/eye-socket.json)及[12 个远侧眼加密视角](eyes/eye-socket-expanded.json)中，采样未发现眼球后方或背景暴露。涵盖全开、半闭、合眼和两档模型。[眼球结构](eyes/eyes-structure.json)和[注视记录](eyes/gaze.json)单独检查双眼。
- 上下唇内侧随嘴型移动。[闭口与下巴几何检查](face-oral-integration.json)在正面和四个斜下方角度各取 4,261 个口腔采样点，闭嘴时都被皮肤遮挡。另有[70 个口腔视角](oral.json)及[动态表情](expression.json)。采样结果不覆盖任意姿势和光照组合。
- [手机贴图](skin/measurements.json)和[桌面贴图](desktop/skin/measurements.json)分别渲染挥手、站立、跑步和骑行。用独立的部位识别画面匹配同一批可见像素，检查贴图、修正后底色与受光颜色。受光后，脸颊与身体各处平均红绿通道差的最大差值为 11，颈部接缝两侧平均颜色的最大通道差为 4。两档的衣物底色均未受肤色修正影响。量纲为 8 位 sRGB 通道值。

[![实拍问候与撩发](../art/hinako-v17-motion.jpg)](summer.mp4)

## 说话与运动换气

- 开启声音，下车站稳，按 G 或点「打招呼」。录屏中第一句为「你好呀！今天的风，很舒服呢。」[问候配音](../third_party/hinako-voice.md)是本地合成的普通话，[运动呼吸](../third_party/hinako-breath.md)来自真人运动录音。两份声音都包含在离线 HTML 中。
- [桌面录屏检查](audio-desktop.json)、[手机浏览器模拟](audio-mobile.json)与[离线版](audio-offline.json)记录了实际 Web Audio 输出。三次测试中，表情计时与采样时钟的最大观测差约 10.7 毫秒。这项检查不含系统播放缓冲或蓝牙设备延迟。手机模拟和离线版还测了暂停续播、静音、恢复出声及走动打断。
- 录屏中呼吸频率在骑行时升到约每分钟 27 次，跑步时升到 34 次，停下约三秒后回落到 21 次。[音库调度](breath.json)覆盖 44.1 和 48 kHz 两种输出设备采样率。[环境声检查](soundscape.json)记录了其他声部。
- [手势检查](gesture.json)在两档模型上分别逐帧检查了 55 个撩发姿势。手和发束的最小间距约为 0.53 与 1.41 毫米。手指接近时发丝受到带动，离开后回弹。另有[发束距离](hair-collision.json)、[发梢运动](hair/wind.json)、[领结与裙摆](cloth/wind.json)和[跑姿](run.json)记录。

## 浏览器与体积

[手机时间采样](mobile-timing.json)使用 Chrome 的 412 × 804 触屏视口、3 倍像素比和 Apple M4，开启声音，按实际绘制的帧数计算。此处没有测量安卓手机的硬件性能、温升或续航。

| 画质 | 骑行 | 跑步 | 停步特写 | 微笑 | 打招呼 | 撩发 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 中档 FPS | 60.0 | 60.0 | 60.0 | 60.0 | 60.0 | 60.0 |
| 轻盈 FPS | 60.0 | 59.8 | 60.0 | 60.0 | 60.0 | 60.0 |

[网页触屏](input.json)与[离线触屏](offline.json)各检查 18 项。[移动浏览器检查](mobile-browser.json)覆盖页面布局和 WebGL 恢复。[桌面场景](scenes.json)与[手机场景](mobile-scenes.json)各走过 1,265 帧固定时间步的动作，用来比对动作与镜头。风场独立检查覆盖[桌面](wind/desktop.json)和[手机](wind/mobile.json)。

[构建核对](package.json)记录了首载资源总大小。手机为 8.03 MB，桌面为 11.17 MB，完整离线 HTML 为 14.21 MB。传输压缩与浏览器缓存会影响实际流量。

## 公开网页

[公开站点](https://wybaby168.github.io/ricewind/)的[两次匿名浏览器记录](github-pages.json)来自手机模拟与桌面版。两边各自加载的 14 份资源都与构建目录一致，均完成骑行、换气、问候发声和撩发。由游戏内按钮下载的离线页面和项目里的单文件版逐字节相同。
