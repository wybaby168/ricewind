# V12 游戏与角色验收

[在线游戏](https://wybaby168.github.io/ricewind/)　·　[造型对照](../art/hinako-v12-review.jpg)　·　[本地交互对照页](review.html)

## 安卓真机

| 开场 | 骑行 | 下车后的人物特写 |
| --- | --- | --- |
| ![安卓开场](android-intro.jpg) | ![安卓骑行](android-ride.jpg) | ![安卓人物特写](android-face.jpg) |

在同一台 Android 15 手机的 Kiwi 137 浏览器上，通过 USB 转发访问本地预览服务。竖屏视口为 412 × 804 CSS 像素。两轮都使用新存档，从同一起点出发，按住踩踏约 2.85 秒，松开后采集约 4 秒滑行，再刹车并下车。真机另外验证了人物镜头、站立问候、手帖和暂停恢复。截图仅缩小尺寸。

| 测量 | V11 默认细腻 | V12 默认均衡 |
| --- | ---: | ---: |
| 采样时长 | 4.006 秒 | 4.011 秒 |
| 浏览器动画帧数 | 80 | 194 |
| 平均帧率 | 19.97 FPS | 48.37 FPS |
| 平均每帧三角形 | 4,702,872 | 818,062 |

[采样数据](android.json)按 `requestAnimationFrame` 的实际回调次数计算。后处理有多个绘制阶段，直接读取渲染器的帧计数会重复统计。本轮比较用户打开游戏时各自默认设置的表现。测试只覆盖一台手机的短时运行。没有验证 iPhone、低端安卓设备、长时间发热或移动网络下的首屏延迟。

## 浏览器与交付包

- [触屏浏览器检查](browser-touch.json)使用桌面 Chrome 和触控模拟。17 项通过，覆盖八种横竖屏尺寸、双指缩放、组合操作、手帖与暂停停绘、触摸取消、设置滚动和 WebGL 上下文丢失恢复。
- [线上检查](github-pages.json)在 GitHub Pages 地址分别载入手机和桌面资源。两种配置各有 14 个请求返回 HTTP 200，响应体与构建文件逐个相同，实际骑行产生位移。通过网页按钮下载的离线 HTML 与本地版本 SHA-256 一致。
- [构建检查](package.json)验证引擎脚本、源模块、模型、纹理和离线副本。网页文件字节合计为手机 9,974,533，桌面 12,838,913。数值按构建产物统计，网络压缩和缓存会影响实际流量。离线版为 16,696,552 字节，已从本地文件直接启动，完成骑行、刹车、步行与镜头切换。
- [原版对照](https://github.com/wybaby168/ricewind/tree/v11.0.0)使用 18,543,916 字节的入口和 12,437,971 字节的模型脚本。首载 30,981,887 字节。V12 将游戏代码、模型与图片分别缓存，保持几何、动画和骨骼缓冲不变，按设备选择纹理尺寸。

## 造型与骨骼

[Blender 雕刻数据](sculpt.json)记录两级模型分别修改了 5,611 和 5,558 个顶点。保护区域位移为零，没有三角面翻转。中性姿态导出的 [GLB](../art/hinako-head-modules-v12.json) 共 18 个独立部件，11 项读回检查通过。[Blender 工程复验](blender.json)检查两个形态键网格与全部内嵌图像。

[Blender 试渲染](blender-preview.png)使用 Cycles 和工作室灯光。游戏内使用 WebGL，实际外观可参考下方造型对照与安卓截图。可从工程根目录运行 `blender -b art/hinako-v12.blend --python-exit-code 1 -P tests/verify-blender.py` 复验模型和内嵌贴图。

| 检查 | 结果 |
| --- | --- |
| [头颈、骨骼、发夹与 LOD](assembly.json) | 24 项通过 |
| [口腔与表情](face-oral-integration.json) | 4 项通过 |
| [眼球](eyes/eyes-structure.json)、[眼窝深度](eyes/depth-integrity.json)、[闭眼遮挡](eyes/eye-occlusion.json) | 21 项结构、4 项深度通过，196,576 个闭眼采样零漏出 |
| [静态发型](hair-collision.json)、[风动与转头](hair-motion.json) | 13 项静态检查和 10 个动态姿态通过，动态采样最小间距约 1.21 mm |

两版[正面](portraits/v12-front.png)和[转侧](portraits/v12-turn.png)对照使用独立的 WebGL 近景机位与中性灯光。户外人物会随天气、姿势和相机角度改变受光。极近距离仍能看到发片边缘，部分表情受原始三角网格和局部骨骼控制限制。
