# 阳菜子 V21 · 网页实景与模型检查

[直接骑行](https://wybaby168.github.io/ricewind/)　·　[游戏正面](../art/hinako-v21-game-front.jpg)　·　[游戏转头对照](../art/hinako-v21-game.jpg)　·　[圆脸三视图](../art/hinako-v21-angles.jpg)　·　[有声动作](portrait.mp4)　·　[游戏实录](play.mp4)

## 怎么比较两版

下载工程，打开[表情手记的实景对照](review.html#scene)，可以切换正脸、斜侧、侧面、打招呼和原始距离。两版都从网页进入游戏，下车，隐藏界面，切换三次相机。游戏时间固定为 15:30，随后用相同的拖动和缩放操作取景。竖屏画布取自 Chrome 移动视口，另有桌面版。图像从 WebGL 画布直接保存。正面对照按眼高裁切，没有给游戏人物补画或单独拉伸。取景对照保留同一裁切窗口，能看出竖屏时镜头随角度变化的幅度。这组图固定动画步长，不用于计时。

| 游戏截图与操作记录 | 竖屏 | 桌面 |
| --- | --- | --- |
| V20 | [画布](prior-mobile/front.jpg) · [镜头](prior-mobile/shots.json) | [画布](prior/front.jpg) · [镜头](prior/shots.json) |
| V21 | [画布](game-mobile/front.jpg) · [镜头](game-mobile/shots.json) | [画布](game/front.jpg) · [镜头](game/shots.json) |

另外一组[正交镜头](portrait/camera.json)采用相同灯光和比例，排除游戏中镜头透视变化的影响。三视图以两耳外缘宽度定标。原画用于造型对照，网页实时计算视线、眨眼与表情。

## 几何与动作

- [头部雕刻](surface.json)在已转移的 V20 MetaHuman 曲面上进行。两档头模分别保留 31,568 和 15,784 个三角面。去重后分别有 898 和 857 个顶点移动超过 1 毫米，未发现三角面反向。[法线检查](normals.json)单独覆盖眼周和接缝。
- [眼角检查](eyes/eye-socket.json)覆盖 324 个视角与动作组合，另有 [12 组远侧眼检查](eyes/eye-socket-expanded.json)。共检查 52,258,005 条射线，未检测到背景漏出、穿到另一只眼或闭眼时眼球外露。5,400 个睑缘测点中，平视近景四段中央睑缘与眼球表面的平均间距为 0.21 至 0.32 毫米。另见[眼睑弧线](eyes/contour.json)、[睑缘贴合](eyes/lid-contact.json)和[眼球深度](eyes/depth-integrity.json)。
- [静态发束距离](hair-collision.json)检查两档网格和最大风力位移。[动态检查](hair-motion.json)用实际皮肤、眼球和眼睑三角面核对 10 个姿态，含眨眼、问候和两侧来风，均未发现发束穿过眼球或皮肤。[交互检查](gesture.json)记录撩发时的手和发束距离。
- [表情驱动](fields-check.json)在两档网格中对比开启和关闭眉、颊、鼻翼位移。[表情节奏](expression.json)、[口腔](oral.json)、[跑步](run.json)、[衣料](cloth/wind.json)、[声音](audio-mobile.json)和[触控反馈](input.json)分别检查。
- [Blender 复核](blender.json)记录形态键与实际游戏网格的坐标误差。[可编辑工程](../art/hinako-v21.blend)和[动画 GLB](../art/hinako-poses-v21.glb)保留制作层。游戏中的细发、高光和风动依赖网页材质与程序，原生 UE 制作工程保持在 V20。

## 移动浏览器

[构建审计](package.json)中，手机首载文件合计 8,378,923 字节，较 V20 增加 3,059 字节。桌面为 11,890,720 字节，离线 HTML 为 15,083,838 字节。实际流量还受缓存与 HTTP 压缩影响。

[横竖屏与 WebGL 恢复](mobile-browser.json)　·　[跑步画面](mobile/run.jpg)　·　[横屏画面](mobile/walk-844x390.jpg)　·　[离线输入](offline.json)

[浏览器计时](mobile-timing.json)采用桌面 Chrome 的 412 × 804 触屏视口，设备像素比为 3。中、低两档各测骑行、跑步、人物镜头、面部特写、问候、撩发。用实际变化的渲染帧计数，12 组短测均约 60 帧/秒，帧间隔第 95 百分位不超过 16.8 毫秒。没有记录到超过 50 毫秒的间隔。模拟使用电脑的 GPU，无法据此推断实体手机帧率、温升或长时间表现。

## 游戏验证

角色检查共 25 项，全部通过。[本地构建](local.json)和 [GitHub Pages](github-pages.json)各用两个全新的 Chrome 上下文进入 21.0.0 版游戏，移动与桌面分别核对了 14 个响应，内容与构建一致。两档顶点摘要与精修模型一致，并加载了眉弓、面颊和鼻翼的表情位移。两个视口都完成骑行、问候和撩发。桌面下载的单文件 HTML 与本地离线文件一致。

## 复核步骤

在项目根目录安装依赖，运行本地预览服务后，在另一个终端使用同一个端口。对照图还需要 V20 的画布和正交图，它们已随工程保存。

```sh
npm run verify:package
npm run verify:riglogic
npm run verify:character
node tests/v21-surface.mjs validation-v21/fields-check.json
node tests/v21-camera.mjs http://127.0.0.1:4173/ validation-v21/game
node tests/v21-camera.mjs http://127.0.0.1:4173/ validation-v21/game-mobile --mobile
node tests/v17-portrait.mjs validation-v21/portrait
node scripts/review-v21.mjs
node tests/v19-review.mjs validation-v21
node tests/v21-review.mjs validation-v21
node tests/v15-mobile-timing.mjs http://127.0.0.1:4173/ work/mobile-timing.json
```
