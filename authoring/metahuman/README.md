# 阳菜子的实时表情与离线制作

## 游戏怎样计算表情

[OpenRigLogic](https://github.com/EpicGames/OpenRigLogic) 的原生库和 WebAssembly 版本使用同一份 C++ 源码。游戏只加载浏览器版。WebGL 继续使用稻风自己的两档头模、发型和口腔，离线版也包含完整的求解器与角色数据。授权文本见 [OpenRigLogic-LICENSE.txt](../../third_party/OpenRigLogic-LICENSE.txt)。

1. `author.cpp` 用 DNA Writer 写出项目专用的行为层。下颌与双眼的旋转中心从中性模型取样，单位为厘米。眼动、眉、嘴、脸颊和鼻翼共用 20 个原始输入与 8 个姿态组合项。
2. `solve.cpp` 将同一帧的 28 个表情通道与 36 个关节分量写入定长数组。两档模型使用同一组控制。WASM 的线性内存固定为 2 MiB。
3. [metahuman.js](../../src/metahuman.js) 在模型解码时加载求解器。它只接受随游戏打包的固定格式。若浏览器禁止运行 WASM，保留基础的程序表情。[facial-rig.js](../../src/facial-rig.js) 将结果传递给眉、颊、眼睑、口腔和鼻翼。眼球绕实测球心旋转，上下睑缘按视线和眨眼比例重新贴合。
4. 播放器内的 `hinako.dna` 只保存为网页设计的精简行为。它没有网格、完整人脸绑定或 Creator 身体模型，不能作为 Creator 的整套角色 DNA 导入。游戏不连接 Epic 服务，玩家无需安装 Unreal Editor。

## 如何传递 Creator 中的比例

[profile.json](../../src/metahuman/profile.json) 中的两侧顺序为人物自身的左、右。眉弓至上睑的高度决定眉毛抬升行程，下睑到唇角的高度决定笑时脸颊的位移。两侧鼻翼间距控制吸气时的鼻翼活动范围，唇角间距控制圆唇时前伸的距离。各项在绑定时按两耳宽度换回模型坐标。表情位移与原有网格法线一起更新，睑缘和眼角的遮挡仍由眼眶曲面计算。

[测量摘要](../../validation-v19/creator.json)中保存了导入与回读的摘要值和两种定标结果。项目的验证脚本会核对网页使用的六个读数，随后验证近景与远景求解路径。

## 重建求解器

一般的游戏修改直接运行 `npm run build` 和 `npm run verify:riglogic` 即可。要调整原始输入与关节关系，需要 CMake、Ninja、C++17 和 Emscripten。以下命令从仓库根目录执行。首次构建使用 Emscripten 7.0.0。

```sh
mkdir -p work
git clone https://github.com/EpicGames/OpenRigLogic.git work/OpenRigLogic
git -C work/OpenRigLogic checkout d3d329bbd6992ac38adc1c1b24203ceb998f75c0
bash authoring/metahuman/build.sh work/OpenRigLogic work/riglogic
npm run export:head
npm run build
npm run verify:package
npm run verify:character
```

构建脚本比较两种平台的原始浮点输出，结果保存在 [riglogic.json](../../validation-v19/riglogic.json)。独立的 `npm run verify:riglogic` 对照发布时的摘要，避免每次验证都需要本机 C++ 工具链。

## 重建表情工程

用 Blender 5.2.1 LTS 在原有精修文件上装配。第一条命令导出中性静态模型。第二条命令让角色摆出指定表情并提取网格的顶点差，同时输出最新的关节中心。第三条把动画形态键挂到 12 个会运动的网格上，保留工作室灯光和细发曲线。最后一条将中性皮肤、睑缘、两眼的眼球、虹膜和瞳孔导出到新 FBX，并回读验证拓扑。

```sh
npm run export:head
node authoring/metahuman/expression-study.mjs work/studio
blender -b --disable-autoexec art/hinako-v18.blend --python-exit-code 1 --python authoring/metahuman/studio.py -- work/studio
blender -b --disable-autoexec work/studio/Hinako.blend --python-exit-code 1 --python authoring/metahuman/neutral.py -- work/SourceArt
```

关节中心变化时，把 `work/studio/pivots.bin` 中的 12 个小端单精度值按 XYZ 分为四行，核对后更新 `pivots.json` 并重建求解器。更改拓扑后先检查眼角和牙弓的对应关系。

## 导出有声特写

电脑需可用 Chrome、FFmpeg。静态三视图和动态近景共用角色装配。动态近景提前模拟 45 帧，在 0.50 秒触发打招呼，按游戏的发声前导时间在 0.92 秒加入原始音频。

```sh
node tests/v17-portrait.mjs work/portrait --motion
ffmpeg -framerate 30 -i work/portrait/frames/%04d.jpg -i src/assets/hinako-greeting.wav -af 'adelay=920:all=1,apad' -shortest -c:v libx264 -pix_fmt yuv420p -crf 16 -c:a aac -b:a 128k -movflags +faststart work/portrait.mp4
node tests/v19-review.mjs
```
