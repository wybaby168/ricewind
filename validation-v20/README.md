# 阳菜子 V20 · 游戏角色检查

[直接骑行](https://wybaby168.github.io/ricewind/)　·　[三视图对照](../art/hinako-v20-angles.jpg)　·　[网页正面](../art/hinako-v20-front.jpg)　·　[原生前后变化](../art/hinako-v20-before-after.jpg)　·　[游戏录像](play.mp4)　·　[有声近景](portrait.mp4)　·　[可编辑头模](../art/hinako-v20.blend)

下载工程后打开[对照页](review.html)，可以切换原画、V19、正面、斜侧与侧面，逐帧查看表情。原生摄影棚关卡使用透视镜头，网页三视图使用正交镜头。材质、发型与光照各自保留，轮廓对照只能用于造型判断。

## 从原生角色到游戏中的脸

- [原生记录](native.json)来自 UE 5.9 的 Studio 关卡。装配后的头模叠加脸型和睑缘两层校正，问候动画共 53 条曲线。原生近景录制了 282 帧，问候音频从 0.92 秒开始。
- [曲面转移](surface.json)使用同一份精修后的 LOD0 曲面。24,049 个皮肤顶点中有 14,854 个的位移超过 0.015 毫米。对齐到中性头部坐标后，双侧睑缘开口由 10.45、10.48 毫米变为 12.32、12.35 毫米。该数值来自原生网格，网页另有[动态眼睑的控制点](eyes/contour.json)，两种测量不能直接混用。
- Blender 将原生曲面烘入游戏的两套拓扑。按重合点合并计数，近景有 5,730 个位置接受转移，远景有 3,120 个，含边缘过渡区。两档都未发现翻面。[法线检查](normals.json)与[侧光预览](portrait/clay-right.png)可单独查看。原版身体、眼球、口腔、头发和颈部接口继续工作。15 条额发引导线延长，发尾落点分开处理。
- [位移数据](muscles.json)来自角色自身的面部 DNA。以同一控制输入把三个区域的位移归零，再比较两次装配的结果。[对照记录](fields-check.json)显示中性姿态一致，微笑、扬眉、吸气在高低两档均会改变对应的顶点。制作步骤见[面部与表情](../authoring/metahuman/README.md)。
- [Blender 复核](blender.json)比较两档形态键求值后的位置与游戏源文件。最大误差小于 0.000000008 米。集合 01 含 12 个带动画的网格，集合 02 可单独控制新增的脸型。另附[动画 GLB](../art/hinako-poses-v20.glb)。

## 眼角与动作

[324 个视角与姿态组合](eyes/eye-socket.json)和[12 个远侧眼加密检查](eyes/eye-socket-expanded.json)共检查 54,376,826 条有效射线。覆盖两档模型、睁眼、半闭和闭眼，未检测到背景漏出、穿到对侧眼或全闭时眼球外露。[睑缘贴合](eyes/lid-contact.json)另测 5,400 处距离，平视时近景四段睑缘中部到眼球表面的平均距离在 0.25 至 0.33 毫米之间。数值只描述采样范围。

角色回归的 25 项检查均通过。主要记录包括[口腔](oral.json)、[问候和撩发](gesture.json)、[表情](expression.json)、[头发碰撞](hair-collision.json)、[风动](hair/wind.json)、[衣物](cloth/wind.json)、[跑步](run.json)、[移动端配音](audio-mobile.json)与[触控](input.json)。

## 手机浏览器

在 Apple M4 的 Chrome 中模拟触屏，视口 412 × 804，设备像素比 3。两档各测骑行、跑步、人物镜头、面部近景、问候、撩发。按实际变化的画面计帧，12 组均约 60 帧/秒，帧间隔第 95 百分位为 16.7 至 16.8 毫秒，未记录超过 50 毫秒的间隔。这是短时浏览器模拟，未覆盖实体手机 GPU、内存峰值或长时间发热。

[帧间隔与渲染分辨率](mobile-timing.json)　·　[横竖屏和 WebGL 恢复](mobile-browser.json)　·　[手机近景](mobile/portrait.jpg)　·　[跑步](mobile/run.jpg)　·　[横屏](mobile/walk-844x390.jpg)

| 网页资源 | 文件合计 |
| --- | ---: |
| 手机首次选择 | 8,375,864 字节 |
| 桌面首次选择 | 11,887,643 字节 |
| 完整离线 HTML | 15,080,680 字节 |

[构建审计](package.json)按所选文件计算，实际传输会受压缩和缓存影响。移动首载比 V19 增加 47,929 字节。完整的 UE 工程、原生绑定和高清制作资产保存在本地。

## 公网核验

[本地](local.json)与 [GitHub Pages](github-pages.json)均使用两个全新的浏览器上下文，逐一检查手机与桌面各 14 个响应的状态与内容。确认游戏版本为 20.0.0，运行时加载了两档顶点摘要和三组表情位移。两端实际执行了骑行、问候和撩发，桌面下载的离线文件与随包 HTML 完全相同。另有[离线运行检查](offline.json)。

在仓库根目录安装依赖后，可用以下命令复核。

```sh
npm run verify:package
npm run verify:riglogic
node tests/v20-surface.mjs
npm run verify:character
node tests/v19-review.mjs validation-v20
node tests/v18-live.mjs https://wybaby168.github.io/ricewind/
```
