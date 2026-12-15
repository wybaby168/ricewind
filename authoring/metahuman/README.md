# 阳菜子的实时表情与离线制作

## 游戏怎样计算表情

项目只交付网页角色和 Blender 制作素材。下文涉及本机 Creator 工程的命令是历史制作记录，原生工程已移除。运行网页、导出网页头模和重建 Blender 表情可直接使用现有数据。

[OpenRigLogic](https://github.com/EpicGames/OpenRigLogic) 的原生库和 WebAssembly 版本使用同一份 C++ 源码。游戏只加载浏览器版。WebGL 继续使用稻风自己的两档头模、发型和口腔，离线版也包含完整的求解器与角色数据。授权文本见 [OpenRigLogic-LICENSE.txt](../../third_party/OpenRigLogic-LICENSE.txt)。

1. `author.cpp` 用 DNA Writer 写出项目专用的行为层。下颌与双眼的旋转中心从中性模型取样，单位为厘米。眼动、眉、嘴、脸颊和鼻翼共用 20 个原始输入与 8 个姿态组合项。
2. `solve.cpp` 将同一帧的 28 个表情通道与 36 个关节分量写入定长数组。两档模型使用同一组控制。WASM 的线性内存固定为 2 MiB。
3. [metahuman.js](../../src/metahuman.js) 在模型解码时加载求解器。它只接受随游戏打包的固定格式。若浏览器禁止运行 WASM，保留基础的程序表情。[facial-rig.js](../../src/facial-rig.js) 将结果传递给眉、颊、眼睑、口腔和鼻翼。眼球绕实测球心旋转，上下睑缘按视线和眨眼比例重新贴合。
4. 播放器内的 `hinako.dna` 只保存为网页设计的精简行为。它没有网格、完整人脸绑定或 Creator 身体模型，不能作为 Creator 的整套角色 DNA 导入。游戏不连接 Epic 服务，玩家无需安装 Unreal Editor。

## V24 的眼周形态键

[Blender 雕刻源文件](../../art/hinako-lids-v24.blend)控制内眼角深度、上下睑弧线和半月皱襞。修改、回写、生成网页实景和导出表情工程的具体步骤见[眼周制作说明](../eyes/README.md)。测试命令 `node tests/v24-cornea.mjs` 检查两档模型的角膜剖面及湿缘随视线移动的情况。

## V23 的内眦与睑缘

沿用 V22 的中性头模、表情位移和眼球中心。根据[装配区段](../../validation-v23/eyes/assembly-sections.json)确定鼻侧和颞侧的深度趋势。可选脚本 `measure23.py` 接受本地 HinakoCreator 工作区路径，需要私有 Tools 和配准后的本机数据。公开包直接使用测量结果。

- `src/facial-rig.js` 用保形三次插值连接眼裂控制点。内眼角增加采样，让皮肤切口和睑缘遵循相同的开合曲线。对鼻侧相邻皮肤使用连续法线过渡。
- 每只眼的泪湖区域沿湿缘共享顶点，泪阜与半月皱襞分别造型。闭眼时先减弱高光，再将组织收至眼睑后方。泪点用小范围局部凹陷表示。保护眼窝的内表面从切口向后退，外眼角的睑板沿球面转向。
- `src/eye-parts.js` 调整眼角的巩膜明暗和暖色。近景保留 144 根上下睫毛，远景移除 432 个三角形。全部睑缘仍用一次绘制。
- `npm run export:head` 以索引首次出现的顺序压缩顶点，同时重映射 19 组眼周顶点。Blender 从装配清单重建选择组，表情导出沿用同一索引顺序。

```sh
node tests/v23-canthus.mjs
node tests/v17-portrait.mjs work/portrait --audit-return
RICEWIND_ART_VERSION=23 node tests/v13-eye-socket.mjs
RICEWIND_ART_VERSION=23 node tests/v13-eye-socket.mjs --far-detail
```

使用相同机位生成 `validation-v23/portrait` 与横竖两组实景后，运行 `node scripts/measure-v23.mjs`、`node scripts/review-v23.mjs` 可重建比较图。参见[解剖参考与测试边界](../../validation-v23/README.md)。

## V22 的眼周和颧颊

原生工程保留原装配的骨骼、眼球中心和 DNA。Creator 中的两份角色与左右眼材质共用[更新后的眼部参数](../../validation-v22/studio/Eyes22.json)。原生角色单独增加上下眼睑的[两组位移](../../validation-v22/studio/Sculpt22.json)，动画闭眼时两层都回到零。原生关卡有[独立的表演曲线](../../validation-v22/studio/Animation.json)。游戏使用移动网格、实时 OpenRigLogic 和程序化湿润睑缘，不加载 UE 资源。

网页仓库包含降采样后的 `orbit22.json` 和表情位移。只重建网页时，在仓库根目录运行以下命令。Blender 通过 V21 的两档网格及标定坐标把位移送到眼周，在眼角淡出，补足下眼睑到面颊的过渡，再传递法线。头发网格沿用 V21，装配摘要绑定新的头部哈希。

```sh
blender -b --factory-startup --python-exit-code 1 -P authoring/metahuman/bake22.py
python3 tests/verify-v18-normals.py --base src/assets/hinako-head-v18.glb --candidate src/assets/hinako-head-v22.glb --out validation-v22/normals.json
node tests/v22-surface.mjs validation-v22/fields-check.json
npm run build
npm run verify:character
```

如果更新了本地 Creator 装配，先在工作副本生成 `Work/studio22.xyz`、`Review/Sculpt22.json` 和原生表情采样。再执行以下两条命令，最后重做上面的网页烘焙。采样只导出局部位移网格和表情场。

```sh
python3 authoring/metahuman/sample22.py ../HinakoCreator
python3 authoring/metahuman/muscles.py ../HinakoCreator
```

用 `node tests/v17-portrait.mjs validation-v22/portrait` 重新拍摄同一机位的正脸。用 `node scripts/measure-v22.mjs` 从三张图片的原始像素计算水平虹膜边界以及包含睫毛的垂直深色轮廓，再执行 `node scripts/review-v22.mjs` 拼版。三张图都按同一坐标采样，不会单独缩放眼睛。完整网页取景沿用 `tests/v21-camera.mjs`。

## V21 的网页头模

[精修脚本](style21.py)读取 V20 的头部和短发 GLB，核对[来源摘要](../../validation-v20/surface.json)后，在头骨局部坐标中调整脸颊、颏下平面、下颌角与鼻梁。两档模型各自求解，合并同位置的 UV 副本后计算位移，再把法线修正传回原顶点。头颈接缝、眼睑和唇部活动边缘保留原有绑定。刘海的引导线、宽度和发梢分组存入短发资产。网页生成发束时处理鬓发弧度和透明度。UE 工程保留 V20 的制作状态。

在仓库根目录运行下列命令可从已转移的文件重建。几何检查使用 NumPy 和 SciPy。表情、导出和网页检查需安装项目依赖。

```sh
blender -b --factory-startup --python-exit-code 1 -P authoring/metahuman/style21.py
python3 tests/verify-v18-normals.py --base src/assets/hinako-head-v18.glb --candidate src/assets/hinako-head-v21.glb --out validation-v21/normals.json
```

[曲面摘要](../../validation-v21/surface.json)中的 surfaceSHA256 标记原生来源。每档都有独立的 positionSHA256，网页回读这个值以核对实际加载的模型。[游戏截图](../../tests/v21-camera.mjs)使用打包后的网页，固定动画步长使两版的镜头操作可比。帧率另外使用真实时钟测量。

## V20 的曲面与表情

在 UE 5.9 的装配头模上，`Hinako_Contour20` 调整面颊、下颌、颏部、鼻翼与唇角，`Hinako_Round20` 调整睑缘。眨眼时后者逐渐减弱，保留原有闭眼校正。角色的 LOD0 面部区域有 24,049 个顶点。原生关卡和网页烘焙以同一份[精修曲面](../../validation-v20/surface.json)为基准。创作端保留未改动的原始 DNA 和独立的雕刻层。

[Blender 脚本](bake20.py)按头部坐标对齐模型，在原生表面的三角形上计算重心坐标，再把精修结果转到两档网格。面颊和额头直接贴合，边缘逐渐过渡。眼角、口腔、发根和颈部保留游戏的连接方式。转移后重算法线并检查三角面方向。短发采用独立引导线，网页装配时再生成细发。

[sample-muscles.cpp](sample-muscles.cpp) 通过 OpenRigLogic 从原生绑定求解中性、笑、扬眉与吸气姿态，包括关节蒙皮和形态键。[muscles.py](muscles.py) 在[头部坐标系](head-space.json)内重采样 3,474 组向量。网页装配时插值并缓存顶点位移和法线修正，动画帧只更新活动网格。玩家不用下载原生绑定、高清纹理或摄影棚关卡。

仓库已包含运行和打包所需的结果。以下可选步骤用于有原生制作工程的环境。需要该角色的原生 DNA、装配网格三角形、中性与精修顶点、雕刻摘要、Blender 5.2、NumPy、SciPy，以及下文构建的 OpenRigLogic 静态库。先完成原生工程的雕刻，再从游戏根目录运行。

```sh
project=../HinakoCreator
blender -b --factory-startup --python-exit-code 1 -P authoring/metahuman/bake20.py -- "$project"
c++ -O2 -std=c++17 -Iwork/OpenRigLogic/include authoring/metahuman/sample-muscles.cpp work/riglogic/build/libriglogic413_2_9.a -o work/sample-muscles
mkdir -p "$project/Work/Muscles"
work/sample-muscles "$project/Rig/MH_Hinako_Rig_Head.dna" "$project/Work/Muscles"
blender -b --factory-startup --python-exit-code 1 -P authoring/metahuman/style21.py
python3 authoring/metahuman/sample22.py "$project"
python3 authoring/metahuman/muscles.py "$project"
blender -b --factory-startup --python-exit-code 1 -P authoring/metahuman/bake22.py
node tests/v22-surface.mjs validation-v22/fields-check.json
npm run export:head
npm run build
npm run verify:character
```

[对照测试](../../tests/v20-surface.mjs)在两档头模上各装配两次。第二次置零三组位移，保持控制量与其余部件一致。两次中性位置一致，微笑、扬眉和吸气都能测得[顶点变化](../../validation-v20/fields-check.json)。

## 从 V19 沿用的比例测量

[profile.json](../../src/metahuman/profile.json) 中的两侧顺序为人物自身的左、右。唇角间距控制圆唇时前伸的距离。未绑定 V20 位移的旧头模使用眉弓至上睑、下睑到唇角的高度，以及鼻翼间距控制表情幅度。V20 则直接采样眉、颊、鼻翼的原生形变。表情位移与原有网格法线一起更新，睑缘和眼角的遮挡仍由眼眶曲面计算。

[测量摘要](../../validation-v19/creator.json)中保存了导入与回读的摘要值和两种定标结果。项目的验证脚本会核对随包保存的六个读数，随后验证近景与远景求解路径。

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
node tests/v19-review.mjs validation-v23
node tests/v22-review.mjs validation-v23
```
