# 稻风 V24 · 开发与模型制作

游玩入口和按键见 [README](README.md)。构建后的文件已随项目提供。改动网页源码时需要重新构建，游戏本身无需安装 Blender、Python 或连接 Meshy。

## 快速定位

| 目标 | 文件 |
| --- | --- |
| 游戏装配、相机、画质、触控、下载 | `src/main.js`、`src/ui.html` |
| 天空、光照、景深 | `src/summer-light.js`、`src/main.js` |
| 山林、田地、植被与老屋 | `src/landscape.js`、`src/vegetation.js`、`src/world.js` |
| 骑行、步行、互动、环境声 | `src/physics.js`、`src/gameplay.js`、`src/soundscape.js` |
| 车体、动作与身体 | `src/rider.js`、`src/meshy-character.js`、`src/secondary-motion.js` |
| 头颈接合与肤色 | `src/meshy-head.js`、`src/meshy-appearance.js` |
| 实时面部求解与行为数据 | [制作说明](authoring/metahuman/README.md)、`src/metahuman.js`、`src/metahuman/` |
| 表情、眼睛、睫毛、口腔 | `src/facial-landmarks.js`、`src/facial-rig.js`、`src/eye-parts.js`、`src/meshy-mouth.js` |
| 刘海、发根、发夹与发丝受光 | `src/hair-modules.js`、`src/hair-material.js` |
| 全分辨率模型与参考 | `src/assets/`、`src/references/` |
| 资源压缩与网页输出 | `scripts/pack-character.mjs`、`build.mjs` |

## 构建和检查

推荐 Node.js 22。首次安装依赖需联网。只检查下载的项目时，先运行 `npm run verify:files` 核对快照。它会检测有意编辑的文件以及重新产生的测试记录。

```sh
npm ci
npm run build
npm run verify:package
npm run verify:character
npm run verify:riglogic
npm run preview
```

保持预览服务运行。在第二个终端用本机 Chrome 检查触屏操作和真实时间下的浏览器帧间隔。另两项画面测试通过游戏按键控制角色，用固定时间步导出帧序列，适合比较动作和光照。性能测量和录像应分开运行。

```sh
npm run verify:mobile
npm run verify:input
npm run verify:wind
RICEWIND_VALIDATION_DIR=work/wind-desktop npm run verify:wind -- --desktop
node tests/v15-mobile-timing.mjs
node tests/v16-scenes.mjs http://127.0.0.1:4173/ work/mobile-scenes --mobile
node tests/v16-scenes.mjs http://127.0.0.1:4173/ work/scenes
npm run verify:breath
npm run verify:audio
node tests/v17-audio.mjs http://127.0.0.1:4173/ work/audio-phone --mobile
node tests/v17-audio.mjs http://127.0.0.1:4173/ work/audio-film --film
RICEWIND_VALIDATION_DIR=work/mobile npm run verify:skin
RICEWIND_VALIDATION_DIR=work/desktop RICEWIND_SKIN_PROFILE=desktop npm run verify:skin
node tests/v17-portrait.mjs work/portrait --audit-return
node tests/v23-canthus.mjs
node tests/v24-cornea.mjs
ffmpeg -i work/audio-film/play.webm -vf 'fps=30,format=yuv420p' -c:v libx264 -crf 18 -c:a aac -b:a 160k -movflags +faststart work/summer.mp4
```

新版资源体积按 `dist/index.html` 实际选择的文件计算。网页使用同源资源，文件名带内容哈希。移动端选择小尺寸贴图。身体、头部和口腔的几何、动画与骨骼缓冲区逐项与源文件校对。发型传输两级发根网格、八组发束的包围盒及 73 根 Blender 曲线的等弧长采样。运行时按曲线展开分层发束，测试逐项对比完整和压缩资源产生的顶点、索引、UV、颜色和运动数据。离线版内嵌桌面资源，运行时仍按设备限制渲染负载。HTML 内已包含 Three.js、解压代码和本地资源，无需 CDN。

## 在 Blender 中继续加工

打开 [art/hinako-v24.blend](art/hinako-v24.blend)。工程在 Blender 5.2.1 LTS 下制作，贴图已打包。可以按 F12 检查 Cycles 灯光下的微笑特写，将时间线拨回 0 帧可查看中性头部。游戏自定义的眼睛、皮肤与发丝着色以 WebGL 实际画面为准。

- 集合 01 是游戏中性姿态导出的 18 个独立部件。可以单独选中 `Hair_Clip`、`Hair_Fringe`、`Skin_And_Neck`、左右眼等。
- 集合 02 默认隐藏。隐藏集合 01 和 04，再启用 02，单独查看高模或低模并聚焦所选对象。每档均含 Basis、原来的 25 个形态键和分开的 `V21 • MetaHuman face`、`V22 • Eyelids and cheek support`。集合 02 使用角色原始坐标，集合 01 使用头骨局部坐标。
- 集合 03 是相机与人像灯光。表情动画从第 0 帧到第 154 帧，包含转眼、眨眼、微笑、口型和吸气。头部工程不含骑行骨骼或游戏风场。角色运动由游戏代码与 `hinako-game.glb` 共同驱动。
- 集合 04 的 2,019 条细发曲线供 Cycles 近景渲染。修改发束时先隐藏此集合，使用集合 01 中四组发片的 `Sweep` 和 `Lift` 形态键调整梳理方向和蓬松度。细发曲线根据中性姿态生成，修改发型后需要重新梳理。

- 集合 05 是历史原画。按数字键盘 1 切换到正面，切到正交视图，开启视图叠加层后显示该集合，可以查看原画和模型的眼睛、发缝及轮廓。它对齐了瞳距，其他五官存在透视和造型差异。

- 集合 06 保留[V17 圆脸设定](art/hinako-v17-design.png)。07 和 08 是 V18 的[日常发型](art/hinako-v18-design.png)与[无遮挡参照](art/hinako-v18-anatomy.png)。按数字键盘 1，单独打开 07 或 08，开启叠加层即可查看正面。按数字键盘 3 并单独开启 09 查看正侧面。用正面两耳外缘的宽度统一比例，设定图与游戏模型都不按瞳距单独放缩。三个视角之间仍会有绘制偏差。

第 10 至 13 键调整下巴、下脸颊、鼻翼、唇线与人中。第 14 键保护极窄的三角面，第 15 键处理下颌弧度。第 16 键调节脸颊、鼻翼和上唇过渡。第 17 键控制上睑褶与下睑的轻微隆起。把该键从 1 拖到 0，可以查看眼周起伏的变化。两档几何都保留颈部接合与发根位置。

第 18 键调整颏部与下颌弧线，第 19 键控制颧部与鼻翼起伏，第 20 键控制耳轮和耳甲腔。第 21 键调节颏下弧线和脸颊饱满度。近景与远景都可将形态键从 1 调到 0，检查与原造型的差异。调整后的游戏资产通过现有眼球、眼睑、口腔与头颈绑定驱动。发束按 72 个方位、56 个高度的短发轮廓调整，保留根部和贴近眼睑的碎发。

第 22 至 25 键分别控制鼻梁与鼻尖、面颊起伏、下眼睑和外眼角支撑。新增局部曲面、眼球组件、发夹和后发内层使用 [Sculta 0.4.7](art/sculta/README.md) 制作。修改部件优先编辑 `art/sculta/` 中的 `.sculta` 文件。两档头模使用相同的曲面，Blender 负责将深度传入已有网格并保留 UV、骨骼和表情。游戏中的手腕轨迹随发夹与发束的贴合位置调整。

## 将面部接入游戏

从 [Blender 眼睑雕刻文件](art/hinako-lids-v24.blend)调整眼睑弧线、内眼角深度和半月皱襞。按照[眼周制作说明](authoring/eyes/README.md)回写到 `src/facial-rig.js` 并构建。用[游戏原帧对照](validation-v24/review.html#game)观察造型，或从主工程集合 01 选择 `Eyelid_Inner_Margins`，在编辑模式检查 Caruncle、Plica 和 Meniscus 顶点组。

游戏构建直接读取 `src/assets/hinako-head-v22.glb`、`hinako-bob-v22.glb` 和 `src/metahuman/muscles.json`。修改源角色时，按[制作说明](authoring/metahuman/README.md)用 V21 网格和 V22 眼眶位移运行 Blender 精修脚本。更改原生曲面时先重新投射并导出表情位移。用 `node tests/v22-surface.mjs` 比较启用与关闭位移的结果，运行 `npm run export:head` 导出[当前 18 部件](art/hinako-head-modules-v24.glb)。[游戏三视图](art/hinako-v24-angles.jpg)与[眼周细节](validation-v24/review.html#lids)可用于检查轮廓和眨眼。

## 重建 V18 基础网格

下列步骤用于重建转移前的基础网格。要让这些改动进入 V24，请在重建基础网格后重新执行面部转移和网页精修。重做造型时先从 [Sculta 发布页](https://github.com/wrong-nebula/sculta/releases/tag/v0.4.7) 取得对应系统版本，再将 `sculta` 放到 PATH 中。MCP 可用于交互检查。以下离线重建命令调用 CLI，无需额外账户或生成积分。

[Meshy 7.5 来源记录](art/hinako-v18-meshy.json)列出四份原始 GLB 的 SHA-256、面数与采样字段。项目已包含 [拟合数据](art/hinako-v18-fit.npz)。常规重建从这份数据开始，无需调用生成服务。使用原始高模核对时，把 `anatomy.glb`、`face.glb`、`ear.glb` 和 `design.glb` 放在同一个目录，用安装了 NumPy 的 Python 3.11 或更新版本执行 `python3 scripts/sample-v18-meshy.py 目录路径`，会重新写入采样数据和来源记录。使用 `blender -b --factory-startup --python-exit-code 1 -P scripts/parts-v18.py -- 目录路径` 可生成四个独立的展示曲面，分体展示仅供造型检查。

[正交对比](validation-v18/review.html#mandible)采用同样的机位。安装 Pillow 后执行 `python3 tests/v18-jaw-profile.py` 可核对鼻部与颏部的[轮廓记录](validation-v18/portrait/jaw.json)。测试使用已保存的截图摘要，避免混入旧版。

要调眼球深度，先编辑 `art/sculta/eye.sculta` 的眼球半径和虹膜剖面，执行 `npm run bake:sculta`。眼球位置由 `src/eye-parts.js` 的 `fitOrbit` 根据两条眼睑弧线求出。眼角组织的贴合与闭眼轨迹由 `src/facial-rig.js` 负责。`node tests/v18-lid-contact.mjs` 用光学网格检查平视、四个斜向注视姿态、五个眨眼阶段和两档模型。每次替换角色后，在工程根目录依次执行 `node tests/v17-portrait.mjs` 和 `node scripts/review-v18-eyes.mjs`，查看[同机位眼周对照](validation-v18/review.html#contact)。

眼睛的开口边界取自 `src/facial-landmarks.js`。用 `node tests/v18-eye-contour.mjs` 检查眼裂高宽比、上睑顶点和眼尾弧度，再看[同头宽特写](art/hinako-v18-round-eyes.jpg)。用 `node tests/v17-portrait.mjs` 获取[比例记录](validation-v18/portrait/camera.json)。正面先把头宽定为 357 像素，再独立检查眼球中心距、睑裂宽度、两外眼角间距、虹膜直径与唇线宽度。改变开口或眼球后应重新执行 `npm run verify:character`，检查两档模型的眼眶遮挡和闭眼。

`scripts/sculpt-v13.py` 对重合顶点合并取样，按三角形夹角和面积计算法线。滤波半径随脸部区域变化，唇缘和眼睑的半径小于脸颊。可在[侧光与法线对照](validation-v18/review.html#detail)中查看。游戏用 `HINAKO_STUDIO_LANDMARKS` 定位上下眼睑与闭唇线，缓存张眼、半闭和闭眼的法线，眨眼时插值。眉弓和脸颊的法线跟随表情变化。

`scripts/skin-v13.py` 沿近景头模表面采样短距离遮挡。每个采样点投射 96 条余弦加权射线，最大半径为模型坐标下的 42 毫米。粗糙度图的 R 通道保存可见度，G 通道仍保存粗糙度。游戏在原有材质采样中取出两者。切换光线时，主光与环境反射分别衰减。Cycles 与通用 glTF 查看器有自己的材质计算，实际表现以浏览器为准。

```sh
sculta --version
npm run bake:sculta
node scripts/bake-sculta.mjs --check
blender -b --factory-startup --python-exit-code 1 -P scripts/sculpt-v13.py -- --v18
blender -b --factory-startup --python-exit-code 1 -P tests/verify-v18-normals.py
RICEWIND_GUIDE_BLEND=art/hinako-v18-guides.blend npm run bake:hair
blender -b --factory-startup --python-exit-code 1 -P scripts/sculpt-v13.py -- --assemble --v18
blender -b art/hinako-v18.blend --python-exit-code 1 -P tests/verify-blender-v14.py -- --v18
npm run verify:character
npm run build
npm run verify:package
```

[单独的引导曲线工程](art/hinako-v18-guides.blend)保留了 73 条原始贝塞尔曲线。执行 `blender -b art/hinako-v18-guides.blend --python-exit-code 1 -P tests/verify-guides-v14.py -- --v18` 可复核曲线和游戏采样是否一致。将修改的控制点同步到 `scripts/groom-v14.py` 才会影响下一次烘焙。

烘焙时，设置 `BLENDER_BIN` 可指定 Blender 的可执行文件，设置 `RICEWIND_GUIDE_BLEND` 为另一个文件路径可保留可编辑的原始贝塞尔曲线。耳后弧线和碎发分布还受 `src/hair-modules.js` 控制。修改发束时从 `npm run bake:hair` 开始即可。它核对 V13 原始配对，验证头皮配准、下巴到颈部切面的保护距离和拓扑，再对着 `hinako-head-v18.glb` 检查全部十个发型模块，生成 `hinako-bob-v18.glb`。改动头顶或脸侧时需先重新适配发根。

头模脚本从完整保留的 V11 资产开始，通过 Blender 求值获得两级网格。离线贴合脚本重新计算发根、发梢和风动预算。V18 的历史装配保存在 [18 部件静态 GLB](art/hinako-head-modules-v18.glb)，[配套清单](art/hinako-head-modules-v18.json)记录文件、材质和结构校验。

## 表情、风与光

- 站定后按 G 或 J。手动动作分别持续 3.8 和 3.9 秒。相机在室外切入临时近景，结束后回到原来的视角。特写中的短按会检测射线击中的第一个可见头部网格，拖动和双指操作不参与拾取。
- 挥手、点头和口型共用从触发时开始的动作时间。眉眼、嘴角、下颌和舌头各自有节奏。口腔沿用两组网格，归属于下颌的舌体可以独立抬起。问候语配有普通话配音和字幕。手指靠近刘海或鬓发时，发束根据指腹距离响应，离开后逐渐回落。
- 声音开启时，`src/hinako-voice.js` 以 Web Audio 采样时间控制问候进度。动作开始 0.42 秒后播放 3.04 秒的[台词](src/assets/hinako-greeting.wav)。`src/facial-rig.js` 保留音节、收唇、轻吸气和舌尖动作的关键帧。替换音频时，需要按新表演重新标记这些时间。静音时沿同一动作曲线继续。暂停、恢复、移动打断分别通过音频检查。
- `src/hinako-breath.js` 依照呼吸相位、运动强度和恢复状态，从[换气音库](src/assets/hinako-breath.wav)交替选择吸气和呼气。两份录音由 `build.mjs` 以本地 PCM 打入网页与离线版。原始声源与制作方法见[音色记录](third_party/hinako-voice.md)和[呼吸记录](third_party/hinako-breath.md)。
- `advanceWeather` 每帧在物理更新前给出风速、风向及累计水平位移。角度 0 沿世界 +Z，π/2 沿 +X。云、稻田、水面和雨丝按位移平移，角色获得当前的风速和朝向。骑行时把自身速度从空气速度中扣除，静风中骑车依然有迎面风。

- `src/meshy-character.js` 根据踩踏、速度和跑步负荷驱动呼吸。停车后先缓和呼吸，随后才进入空闲片段。眼神、抬头与笑容有各自的起止时间。`src/facial-rig.js` 和 `src/meshy-mouth.js` 负责眼睑、唇角、颌部和口腔内层。
- `src/secondary-motion.js` 将风向转换到人物坐标，再减去前进速度。头发受头部转动和碰撞上限约束。领结结心与裙腰固定，尾带和裙边沿长度依次跟随。植被使用相同风向和阵风波形。改动后运行 `npm run verify:character`，再用特写和侧拍检查。
- `src/summer-light.js` 控制天光、太阳、雾色和桌面镜头效果。桌面复用现有 HDR 输出阶段的深度，近景保护脸部轮廓。手机直接绘制到屏幕。`src/main.js` 让特写镜头跟随角色平移，对头部起伏和镜头转向做平滑处理。
- `npm run export:head` 刷新模块与源文件哈希。更改人物装配源码后要先执行此命令，再运行 `npm run verify:package`。只改光照无需重做发型或骨骼。

## 动作和头发

- `src/meshy-character.js` 从原有 Meshy 步行、跑步片段中测量脚踝的落地相位。步频按实际移动速度调整，肩和骨盆反向转动。用脚掌接地点求鞋跟抬起和脚尖离地，双腿由两段式逆向运动学求解。坡度、门槛和停步测试见 [run.json](validation-v24/run.json)。
- `src/hair-modules.js` 控制发缝、刘海、鬓角和后发的弧线、深度与发梢运动。`src/hair-material.js` 生成八格发丝纹理，设置方向性高光和边缘覆盖率。着色调整需重新导出头模清单和构建网页，几何变化还需重做 Blender 组装与碰撞检查。
- `src/facial-rig.js` 控制眼睑、注视距离与微小眼动。`src/eye-parts.js` 在眼球局部坐标中旋转虹膜、瞳孔和角膜。站定后切至正面近景可观察视线变化。用 `RICEWIND_ART_VERSION=24 RICEWIND_VALIDATION_DIR=validation-v24 node tests/v13-eye-socket.mjs` 检测两侧、不同俯仰角下的眼角漏缝，附加 `--far-detail` 复测远侧眼。

## 版本与交付

- `main` 包含游戏、模型、开发工具和测试数据。`gh-pages` 只发布 `dist/` 的内容。
- [验收说明](validation-v24/README.md)记录角色、触屏模拟与公开部署检查。下载工程后打开[表情手记](validation-v24/review.html)，可跳转到说话或撩发的时间点，叠看设定图和游戏模型。
- `EXPORT_INFO.json`、[素材指南](docs/ASSET_GUIDE_中文.md)和 `validation-v5/` 至 `validation-v17/` 为历史资料。历史脚本可能依赖旧装配方式。V24 的角色检查通过 `tests/verify-character.mjs` 将既有几何断言显式应用到当前两级模型。
- [V11 公共快照](https://github.com/wybaby168/ricewind/tree/v11.0.0)保留原游戏和离线文件，已移除旧站点配置及历史账户余额。
