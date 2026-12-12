> 本文保留 V11 素材说明与历史命令。当前版本请先读 [V12 开发与模型制作](../START_HERE_中文.md)。

# 阳菜子 V11 · 素材与加工指南

本指南对应 V11 游戏源码基线 `bf445b7b3e2b84d258cffbea4eada324e57def6e`。所有命令均从工程根目录运行。制作时保留交付文件，先把候选输出写到 `work/`，完成对比后再替换生产资源。

## 一、当前实际使用的角色资源

| 文件 | 内容 | 加工时需保留的关系 |
| --- | --- | --- |
| `src/assets/hinako-game.glb` | 身体／水手服及基础绑定；28,464 三角面、75 骨骼；`walk`、`run`、`idle` 三条基础动画 | 骨骼名称、层级、权重、动画轨道与归一化坐标关系 |
| `src/assets/hinako-head-v11.glb` | 完整光头头颈；高低两级网格，31,568 / 15,784 三角面；内嵌底色、粗糙度、法线 | 规范坐标、颈缝、眼孔／唇缝、LOD 标记、UV 与材质数据 |
| `src/assets/hinako-bob-v11.glb` | 刘海、左右侧发、后发、发根五模块，各有高低 LOD；合计 42,549 / 21,901 三角面 | 发根／发梢权重、规范位置、间隙及运动范围属性、模块与 LOD 名称 |
| `src/assets/hinako-oral.glb` | 上牙弓、下牙弓与舌体，共 11,996 三角面 | 下颌旋转中心与嘴唇遮挡关系；下牙与舌体目前在同一网格 |

四个 GLB 的二进制缓冲和图片均内嵌，没有依赖外部下载地址。生产头模和发型 GLB 自身没有身体骨架；接合、权重与头部跟随由运行时代码建立。

`authoring/textures/` 另外保留了从生产 GLB 原样提取的 6 张图片；对应材质通道在 `authoring/textures/INDEX.json`。可以单独修图，再通过 DCC 把修改后的图片嵌回 GLB。仅修改这些编辑副本不会自动替换游戏材质。提取工具和使用方法见 `authoring/README_中文.md`。

生产头模与发型各自把高低 LOD 放在同一个文件里。导入 Blender 等工具后，先隐藏非目标层，只观察一套 LOD；两个层级同时显示可能出现表面重叠和闪烁，不能据此判断游戏里存在同样的穿模。

**眼睛的源文件是代码。** `src/eye-parts.js` 生成左右完整眼球、独立虹膜、瞳孔和角膜；`src/facial-rig.js` 负责视线、眨眼、眼睑贴合与下颌。`src/facial-landmarks.js` 保存眼孔、唇缝等测量曲线。独立眼睛并不是少了某个贴图或 GLB。

`art/hinako-head-modules-v11.glb` 包含 17 个可单选部件，是对已求值的高细节中性状态进行导出。它适合拆件研究、雕刻起点与外观审阅，没有身体骨骼或动画轨道。导入通用查看器后，自定义 GLSL 不会自动执行；标准 PBR 外观与完整游戏可能有差别。

## 二、从哪里改人物行为

| 目标 | 主要代码 |
| --- | --- |
| 角色装配、身体骨骼、步行／跑步、脚底接触、待机环顾与整理头发 | `src/meshy-character.js` |
| 自行车与人物整体、骑行姿态入口 | `src/rider.js` |
| 头颈接合、颈部颜色与权重过渡、头部 LOD、皮肤扩散近似 | `src/meshy-head.js` |
| 眼球结构与虹膜／角膜材质 | `src/eye-parts.js` |
| 眨眼、眼睑、口型与目光 | `src/facial-rig.js`、`src/facial-landmarks.js` |
| 牙齿／舌体挂接与下颌位置 | `src/meshy-mouth.js` |
| 头发模块、发根帽与离线间隙计算 | `src/hair-modules.js` |
| 发束色泽、纤维细节与薄片背面法线处理 | `src/hair-material.js` |
| 发梢、水手领、裙摆的约束次级运动 | `src/secondary-motion.js` |
| 身体材质与肤色适配 | `src/meshy-appearance.js` |

头发运动采用预先计算的间隙与有限位移，不是完整逐发丝物理求解。基础身体动画也经过运行时步态、接地与姿态逻辑修正，因此在 DCC 中单独播放 `walk` / `run` / `idle` 不等于游戏中的最终动作。

## 三、原始素材与可回溯文件

| 类别 | 路径 |
| --- | --- |
| 原始独立光头 | `src/assets/hinako-bald-raw-v10.glb` |
| 原始独立发型 | `src/assets/hinako-bob-raw-v10.glb` |
| 去除生成填充体后的发型 | `src/assets/hinako-bob-clean-v10.glb` |
| V11 曲面处理的输入头模 | `src/assets/hinako-head-v10.glb` |
| 角色／骑行／三视图／场景设定 | `src/assets/character-reference.png`、`riding-reference.png`、`hinako-three-view-v4.png`、`scene-reference.png` |
| 独立头发与光头参考 | `src/references/v10/` |
| 旧头部参考与研究数据 | `src/references/`、`src/references/makehuman/` |
| V11 加工与验收记录 | `validation-v11/sculpt/`、`skin/`、`hair/`、`eyes/` 及装配／动态报告 |

原始光头和发型可重新加工；已经整理的身体与口腔生产 GLB 也完整保留。不要将这些文件理解为每一次云端生成的全部原始下载格式都已归档。工程没有 `.blend` 或 `.fbx`；原有 MakeHuman 参考资料的 `LICENSE.md`、`LICENSE.ASSETS.md` 保留原文，本指南不追加授权结论。

## 四、V11 加工链：先在工作副本上试

下面的流程用于复现现有算法的制作链。它不会自动保留你在 DCC 对生产文件所做的手工雕刻；特别是第一步固定读取 V10 头模。若你已经开始手工重塑或重拓扑，应把自己编辑的模型作为新的制作源，并调整后续约束与特征数据。

### 1. 准备工具和输出目录

```sh
npm ci
python -m pip install -r requirements-authoring.txt
node -e "require('fs').mkdirSync('work/v11',{recursive:true})"
```

### 2. 生成曲面加工候选

```sh
python scripts/prepare-v11-head.py --pairs 90 --strength 1 --out work/v11/head-sculpt.glb --review work/v11/sculpt
```

输入固定为 `src/assets/hinako-head-v10.glb`，并读取 `src/facial-landmarks.js`。脚本按特征保护区处理实际顶点，将同一变形传递到 UV 分缝和两级 LOD。`--pairs` 与 `--strength` 是加工参数；增大它们不等于造型更好，仍要观察鼻翼、唇缝与眼周体积。

### 3. 烘焙皮肤技术贴图

```sh
python scripts/bake-v11-skin.py --input work/v11/head-sculpt.glb --output work/v11/head-pbr.glb --size 2048 --report work/v11/skin-material.json
```

该脚本在现有 UV 上新增粗糙度与切线空间法线图，保留原底色；不是对面部颜色进行生成式重绘。输入应是已经处于规范坐标的头模。每次从未烘焙的候选重新输出，不要反复以同一份已烘焙文件作为输入和输出，避免累加重复的技术贴图。

### 4. 对新头模重新贴合头发

```sh
node scripts/fit-v11-hair.mjs work/v11/head-pbr.glb work/v11/hair-fitted.glb
```

参数依次为头模输入与发型输出。原始发型输入固定为 `src/assets/hinako-bob-clean-v10.glb`，脚本会重新生成五模块的两级 LOD、发根／发梢属性和间隙预算。若要使用你手工制作的新发型，需要相应调整该输入及模块处理逻辑，不能只改输出文件名。

此脚本虽然把候选模型输出到 `work/`，仍会更新 `validation-v11/hair/hair-bake.json`。运行前可以保存原报告，或在项目副本中操作。

### 5. 比较候选与当前版本

在 macOS / Linux 终端中，可让检查运行时读取工作副本，同时保持生产模型不变：

```sh
HINAKO_HEAD_ASSET=work/v11/head-pbr.glb HINAKO_HAIR_ASSET=work/v11/hair-fitted.glb node tests/v11-head-review.mjs work/v11/portrait-export neutral,blink,greeting,low
```

Windows PowerShell 对应设置为：

```powershell
$env:HINAKO_HEAD_ASSET = "work/v11/head-pbr.glb"
$env:HINAKO_HAIR_ASSET = "work/v11/hair-fitted.glb"
node tests/v11-head-review.mjs work/v11/portrait-export neutral,blink,greeting,low
Remove-Item Env:HINAKO_HEAD_ASSET
Remove-Item Env:HINAKO_HAIR_ASSET
```

这一步导出实际求值网格、纹理和着色器检查数据，不会直接生成 PNG。两套模型做严格前后对照时，分别只导出 `neutral`，以保持相同的待机推进帧数。

可选的 Linux EGL 检查渲染：

```sh
python tests/render-v10-head-gles.py --input work/v11/portrait-export/neutral/scene.json --out work/v11/portraits --views front threequarter side under --size 800
```

渲染器文件名沿用 V10，但可以读取 V11 导出的检查数据。它依赖 Linux EGL/GLES，不代表实际浏览器画面或帧率。

`scripts/compose-v11-review.py` 用于把已经存在的对照渲染图排版成检查图；如果本机没有默认中文字体，可用 `--font-regular`、`--font-bold` 指定字体文件，并用 `--out` 指定输出。该脚本不生成模型，也不代替实际渲染。

也可用 Blender 检查单个光头的真实曲面和材质：

```sh
blender --background --python scripts/review-v11-sculpt.py -- --asset work/v11/head-pbr.glb --out work/v11/blender-review --views front threequarter side --modes material clay --samples 24 --size 768
```

### 6. 接入手工完成的新资产

通过对照后，先保存原生产文件，再将确认后的头模／发型更新到生产路径，并检查特征与装配配置。`build.mjs` 仍从固定的 V11 生产文件名读取资源；`HINAKO_HEAD_ASSET`、`HINAKO_HAIR_ASSET` 只影响这些检查运行时，不会让游戏构建自动换成工作副本。

随后执行 V11 装配、眼部遮挡、口腔与头发检查，再导出静态部件与构建游戏：

```sh
node tests/v11-assembly.mjs
node tests/v11-eyes.mjs
node tests/v11-eye-depth-integrity.mjs
node tests/v11-eye-occlusion.mjs
node tests/v11-face-oral-integration.mjs
node tests/v11-hair-collision.mjs
node tests/v11-hair-motion.mjs
npm run export:head
npm run build
npm run verify:package
npm run preview
```

眼睛三个检查脚本支持第一个位置参数指定 JSON 输出文件，例如 `node tests/v11-eyes.mjs work/v11/eyes.json`。其他部分脚本会更新固定的 `validation-v11/` 报告，制作过程建议使用版本控制或保留交付副本。

## 五、重拓扑或更换头模时需同步处理

- **规范坐标与比例。** 生产资源、身体接合和静态头部导出采用不同阶段的坐标；保持生产 GLB 的原点、朝向和变换，避免在导入导出时再次应用归一化缩放。静态部件 GLB 已求值到统一头部坐标，它不是原始生产头模的直接替代品。
- **眼孔、唇缝与颈缝。** `facial-landmarks.js`、`meshy-head.js` 和 `facial-rig.js` 依赖当前测量关系。五官位置或拓扑明显变化后，应重新标定，不能仅靠缩放整个新模型。
- **高低 LOD。** 近景、远景都需要有效头模和相应的眼部、发型关系。只修改高模可能在相机拉远时切回旧造型。
- **导出数据。** 检查 GLB 导出器是否保留 UV、法线、节点 extras 与发型自定义属性。丢失发根固定权重或间隙预算，会改变运动表现。
- **头发与皮肤必须分开。** 发根帽是发型的一部分；光头的头骨、额头与面部仍应完整。修改头形后要重新贴合发型并检验动态间隙。
- **材质差异。** 游戏的皮肤扩散近似、颈部混色、头发薄片法线和虹膜纤维使用自定义 Three.js 着色。标准 GLB 只能保存其可移植的 PBR 部分；DCC 中的外观应独立校准。

## 六、环境、声音与性能的入口

| 要修改的内容 | 文件 |
| --- | --- |
| 地形、稻田／花田／菜畦、道路、房屋、室内、碰撞体、互动点布局 | `src/world.js` |
| 草、树、花等实例化几何、共享资源与距离细节 | `src/vegetation.js` |
| 山体、远景树林、全景图与远近雾色关系 | `src/landscape.js` |
| 日夜、天气、光照、雨雾、渲染质量、自适应分辨率、相机与主循环 | `src/main.js` |
| 骑行物理、地面约束与运动碰撞 | `src/physics.js` |
| 上下车、步行、门、屋内物件、夏日手帖与存档行为 | `src/gameplay.js` |
| 表面脚步、虫鸣、风草、水流、雨声等本地合成声音 | `src/soundscape.js` |
| 菜单、控制说明、屏幕按钮与下载功能 | `src/ui.html` |

场景包含大量程序生成几何，工程没有一份可独立替代全部游戏世界的场景 GLB。山景图片是 `src/assets/mountainPanorama.webp`，目前为 LDR 全景背景，不是 EXR 环境照明探针。生产打包的九张环境／材质图片是 `bark`、`road`、`wood`、`roof`、`ground`、`fabric`、`hair`、`mountainPanorama` 的 WebP，以及 `hinako-tone.jpg`；角色自身图集位于各 GLB 内。

音效由代码合成并缓存，没有需要另外下载的音频素材包。性能修改应结合真实浏览器和目标机器测量；当前离屏渲染、几何距离与包完整性检查不代表实机 FPS。

## 七、如何使用历史资料

`validation-v11/FINAL_REVIEW.md` 与 V11 的脚本是当前验收入口。V5–V10 的源码、报告和图片用于回看设计变化。某些历史脚本默认引用原先的临时目录，或只接受特定旧模型；它们不是项目日常构建依赖，也不应当作可直接批量运行的 V11 测试套件。

在修改任何生成或加工算法之前，建议先保留当前 GLB、`art/` 清单和 `validation-v11/`，再为新资产记录来源与版本。这样后续出现眼睑、嘴角、头发或 LOD 回归时，可以明确比较是哪一步改变了几何、材质或装配。
