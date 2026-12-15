# 阳菜子 V24 · 眼周和内眼角

[游戏](https://wybaby168.github.io/ricewind/)　·　[本地对照页](review.html#game)　·　[圆脸三视图](../art/hinako-v18-design.png)　·　[制作方法](../authoring/eyes/README.md)

![网页实景与同一帧的眼部裁切](../art/hinako-v24-playable.jpg)

## 同机位实景

V24 原帧来自公开的 GitHub Pages，V23 原帧来自保留的旧版网页构建。两版都在 Chrome 里把游戏时间调到下午三点半，停下车、切到人物特写、缩放后拖动相机。保留日光、头发、视线和待机表情。上排与下排来自同一张游戏画布。各版本使用相同的键鼠输入，轻微表情与发丝运动会造成差异。下面的设定图只有一个侧面，近侧拍和侧拍用于观察虹膜怎样逐渐被遮挡。

![圆脸设定、V23、V24](../art/hinako-v24-in-game-eyes.jpg)

| 网页原帧 | 正面 | 斜侧 | 近侧面 | 侧面 |
| --- | --- | --- | --- | --- |
| [V23](study-before/shots.json) | [正面](study-before/front.jpg) | [斜侧](study-before/turn.jpg) | [近侧面](study-before/oblique.jpg) | [侧面](study-before/profile.jpg) |
| [V24](study/shots.json) | [正面](study/front.jpg) | [斜侧](study/turn.jpg) | [近侧面](study/oblique.jpg) | [侧面](study/profile.jpg) |

三视图和游戏使用不同镜头。侧面在视角转到最深时只露出较窄的一段虹膜，眼尾和下睑的转折仍比设定硬。为区分透视差异和造型差异，另用网页角色在[固定光照和正交相机](portrait/camera.json)中检查。以两耳外缘定标，724 像素正脸的[平均可见虹膜宽度](eyes/registration.json)依次为 24.89、24.84 和 24.81 像素。读数误差约 1 像素，不能由此推断眼形完全一致。

## 眼角与动态接触

在 Blender 独立调整上下睑曲线、内眼角深度和半月皱襞。正视时相对湿缘连线的泪阜峰高从 0.764 降至 0.487 模型毫米，半月皱襞从 0.371 降至 0.234。网页共用两档模型的控制点，按眼球朝向调整湿缘深度。角膜高光随光照和视线移动。近景保留睫毛，远处省略睫毛。基础头模、眼球中心和虹膜半径保持不变。

- [双眼共 120 个状态](eyes/canthus.json)检查两档网格、六种开合程度和五个注视方向。闭眼时上下缘贴合，泪阜和皱襞收回。
- [5,700 个睑缘采样](eyes/lid-contact.json)到前方光学曲面的轴向间距为 0.099 至 0.376 模型毫米。[单独转动眼球](eyes/cornea.json)时固定开合程度，检查湿缘前后移动并能复位。这里的尺度用于造型与回归检查。
- [常规视角](eyes/eye-socket.json)和[加密视角](eyes/eye-socket-expanded.json)共 336 个视角，未检出穿透、背景外露或闭眼露球。另用 [8 个 WebGL 机位和表情](eyes/return-visibility.json)标色检查，没有观察到眼窝内衬。采样只覆盖指定的机位和姿态。
- [放大内眼角](../art/hinako-v24-canthus.jpg)时临时隐藏头发。[有声表情](portrait.mp4)、[游戏实录](play.mp4)和 [Blender 工程重开检查](blender-reopen.json)分别检验动作、游玩和工程数据。

## 手机与发布

[安卓实机记录](android.json)来自同一台手机上的 Kiwi 浏览器，中画质，USB 本地转发。按游戏实际更新帧数除以采样秒数，每段约 3 至 5 秒。六段都没有页面暂停或 WebGL 上下文丢失。数据不代表长时间运行或其他设备的表现。

| 骑行 | 跑步 | 人物特写 | 放大特写 | 挥手 | 撩发 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 47.6 | 50.3 | 60.5 | 51.4 | 51.2 | 70.9 |

[手机浏览器模拟](mobile-browser.json)　·　[模拟计时](mobile-timing.json)　·　[操作检查](input.json)　·　[离线版](offline.json)　·　[构建清单](package.json)　·　[本地加载](local.json)　·　[GitHub Pages 验证](github-pages.json)　·　[线上竖屏模拟原帧](pages-mobile/front.jpg)
