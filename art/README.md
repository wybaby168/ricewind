# 阳菜子 V24 · 眼周精修

[眼睑雕刻图层](hinako-lids-v24.blend)　·　[带表情的头部工程](hinako-v24.blend)　·　[动画 GLB](hinako-poses-v24.glb)　·　[18 个部件](hinako-head-modules-v24.glb)　·　[制作与回写](../authoring/eyes/README.md)

[![下午三点半的网页游戏实景](hinako-v24-playable.jpg)](../validation-v24/review.html#game)

[眼周对照](hinako-v24-in-game-eyes.jpg)保留头发与日光。[眼睑特写](hinako-v24-canthus.jpg)暂时隐藏头发，方便检查眼角的小曲面和睫毛。

# 阳菜子 V23 · 动态眼角

[Blender 工程](hinako-v23.blend)　·　[动画 GLB](hinako-poses-v23.glb)　·　[18 个部件](hinako-head-modules-v23.glb)　·　[装配与顶点组](hinako-head-modules-v23.json)　·　[游戏实景](hinako-v23-game-front.jpg)

[![左侧 V22，右侧 V23](hinako-v23-canthus.jpg)](../validation-v23/review.html#corner)

集合 01 的 `Eyelid_Inner_Margins` 包含 19 个顶点组。Caruncle 对应泪阜，Plica 对应半月皱襞，Punctum 对应泪点，Meniscus 对应泪河。L 和 R 延续网页工程的屏幕左右命名。时间线第 0 帧平视，第 27 帧闭眼，第 50 帧微笑。集合 02 保留 V21 和 V22 的底层雕刻形态键。网页动态几何由游戏代码控制，见[测量和限制](../validation-v23/README.md)。

# 阳菜子 V22 · 眼睑与神态

[Blender 工程](hinako-v22.blend)　·　[动画 GLB](hinako-poses-v22.glb)　·　[18 个部件](hinako-head-modules-v22.glb)　·　[装配记录](hinako-head-modules-v22.json)　·　[游戏实景](hinako-v22-game-front.jpg)

[![三组眼周放大对照](hinako-v22-eyes.jpg)](../validation-v22/review.html#lids)

集合 01 有 12 个表情动画网格。集合 02 的两档中性雕刻头上可以分别切换 `V21 • MetaHuman face` 和 `V22 • Eyelids and cheek support`，对照眼眶和颧颊变化。睑缘、眼球和睫毛的联动在集合 01 的时间线上查看。网页实景使用游戏自己的照明，见[三视图](hinako-v22-angles.jpg)与[表情](hinako-v22-expressions.jpg)。

# 阳菜子 V21 · 网页实景

[Blender 工程](hinako-v21.blend)　·　[动画 GLB](hinako-poses-v21.glb)　·　[静态部件](hinako-head-modules-v21.glb)　·　[装配摘要](hinako-head-modules-v21.json)　·　[制作说明](../authoring/metahuman/README.md)

[![圆脸设定和网页竖屏实景](hinako-v21-game-front.jpg)](../validation-v21/review.html#scene)

[游戏实景](hinako-v21-game.jpg)保留两版的透视与取景变化。[三视图](hinako-v21-angles.jpg)用相同正交相机分别呈现 V20 和 V21。集合 01 的时间线控制表情，集合 02 的 `V21 • MetaHuman face` 形态键显示从 V18 基础网格到当前版本的整体变化。发丝透明度、眼球反射、撩发与光影以[实际网页](https://wybaby168.github.io/ricewind/)为准。

# 阳菜子 V20 · 从 MetaHuman 到网页

[Blender 工程](hinako-v20.blend)　·　[动画 GLB](hinako-poses-v20.glb)　·　[静态部件](hinako-head-modules-v20.glb)　·　[装配摘要](hinako-head-modules-v20.json)　·　[制作说明](../authoring/metahuman/README.md)

[![圆脸设定与两版网页角色的正面](hinako-v20-front.jpg)](../validation-v20/review.html)

在集合 01 拖动时间线检查表情。隐藏集合 01 和 04 后，可在集合 02 切换近景和远景头模，用形态键 `V20 • MetaHuman face` 对照转移前后的轮廓。网页材质、发丝运动和口型以[游戏实录](../validation-v20/play.mp4)为准。

## 阳菜子 V19 · 表情动画

[Blender 工程](hinako-v19.blend)　·　[动态 GLB](hinako-poses-v19.glb)　·　[静态部件](hinako-head-modules-v19.glb)　·　[装配摘要](hinako-head-modules-v19.json)　·　[制作说明](../authoring/metahuman/README.md)

[![阳菜子在游戏内的六种表情](hinako-v19-expressions.jpg)](../validation-v19/review.html)

[三视图对比](hinako-v19-angles.jpg)以两耳外缘宽度定标。在 Blender 中打开集合 01，拖动时间线至第 27、50、65、75 和 122 帧，分别查看眨眼、微笑、问候、圆唇和吸气。第 0 帧是中性状态。集合 02 保留雕刻用的两档模型和调整键。网页使用独立材质和连续的表情求解。

## 阳菜子 V18.5 · 眼球与眼睑贴合

[Blender 工程](hinako-v18.blend)　·　[发束引导线](hinako-v18-guides.blend)　·　[18 部件静态 GLB](hinako-head-modules-v18.glb)　·　[装配清单](hinako-head-modules-v18.json)　·　[设定与提示词](hinako-v18-design.md)

[![相同角度下的眼睑与角膜](hinako-v18-lid-contact.jpg)](../validation-v18/review.html#contact)

[![设定、V18.4 和 V18.5](hinako-v18-sculta.jpg)](../validation-v18/review.html#sculta)

[Sculta 源文件和重建方法](sculta/README.md)包含十个实体。集合 02 中第 22 至 25 个形态键分别负责鼻部、颧部、下睑与外眼角支撑。眼睛在局部空间建模，再按左右眼眶分别装配。发夹固定在头骨，后颈内层和外发束共用材质。

[![头颈、脸部、耳廓、短发四组参考曲面](hinako-v18-parts.png)](hinako-v18-meshy.json)

四件均由 Meshy 7.5 生成。头颈和发型使用三视图，面部和耳廓使用单图与 4K 几何分辨率。上图是局部裁剪、减面后的造型参考，四件按各自展示范围缩放。原始几何的文件摘要、三角形数和采样字段见[来源记录](hinako-v18-meshy.json)。角色重建使用[曲面采样](hinako-v18-fit.npz)，游戏包不加载该文件。

[![下颌线与颏下曲线](hinako-v18-jaw.jpg)](../validation-v18/review.html#mandible)

集合 02 的两档头模都可以独立调整第 18 至 21 个形态键。依次切换下颌、面颊与鼻翼、耳轮与耳甲腔，以及颏下弧线和面颊饱满度。保留第 17 键控制的眼周和独立眼球。发型只提取外轮廓，使用原有根部配准和动态发束。

[![新版设定与正交视图](hinako-v18-comparison.jpg)](../validation-v18/review.html#compare)

打开主工程，正面开启集合 07 查看带发夹的短发，切到 08 检查眉眼和耳廓，转至右正交并启用 09 查看侧脸。一次只需要一个参考图层。集合 02 保留两套可编辑头模，集合 01 保存游戏的静态装配。独立的曲线工程包含 42 条刘海引导线、两侧各 9 条和后发 13 条。游戏只加载角色需要的网格和引导线数据。

[正面比例](hinako-v18-proportions.jpg)和[眼部特写](hinako-v18-round-eyes.jpg)均以含双耳的头宽定标，游戏画面保留了实际的眼距差异。集合 02 中的第 17 个形态键 `Orbicularis and tarsal folds` 控制眼睑周围起伏，睑缘的开口形状与眨眼由游戏中的 `facial-landmarks.js` 和 `facial-rig.js` 控制。

[![正视、转眼、半闭眼和合眼](hinako-v18-eyes.jpg)](../validation-v18/review.html#detail)

用 `node tests/v17-portrait.mjs` 在 Chrome 重绘。三张正交图采用同一尺度。下方检查图隐藏了发束以观察皮肤，左、右分别从两侧打光，中间显示法线。更多信息见[计算方法与检查结果](../validation-v18/README.md)。

[![侧光与法线检查](hinako-v18-surface.jpg)](../validation-v18/normals.json)

---

# 阳菜子 V17 · 圆脸三视图与游戏角色

[Blender 工程](hinako-v17.blend)　·　[18 部件头模](hinako-head-modules-v17.glb)　·　[装配清单](hinako-head-modules-v17.json)　·　[设定](hinako-v17-design.png)　·　[设定生成记录](hinako-v17-design.md)　·　[Cycles 预览](../validation-v17/blender-preview.png)

[![设定图与 WebGL 正交渲染](hinako-v17-comparison.jpg)](../validation-v17/review.html)

这一版按新设定的正面瞳距对齐镜头，在 Blender 中以 10 至 13 号形态键调整下巴、颊肉、鼻翼、唇线与人中。14 号保护狭长三角面，15 号柔化下颌轮廓。集合 06 内置新设定，集合 05 保留旧版参考。两组参考默认隐藏。发型保留原有贝塞尔引导线，展开时区分发夹侧、鬓发和脸颊旁的细束。

V17 的[本地对照页](../validation-v17/review.html)里的叠图滑块可直接比较。这组视图采用固定摄影棚光照和正交镜头。瞳距用作比例基准，侧面朝向和服装仍受现有角色骨架影响。游戏里的[实际微笑](../validation-v17/smile.jpg)与[有声问候](../validation-v17/summer.mp4)采用场景的光线和透视相机。重建顺序见[制作说明](../START_HERE_中文.md)。

# 阳菜子 V16 · 脸颊与口腔

[Blender 工程](hinako-v16.blend)　·　[18 部件静态装配](hinako-head-modules-v16.glb)　·　[装配清单](hinako-head-modules-v16.json)　·　[Cycles 预览](../validation-v16/blender-preview.png)　·　[游戏动作](../validation-v16/review.html)

要调整嘴角松弛程度，隐藏集合 01 和 04，打开集合 02，选择一个精度的头模，修改第九个造型键 `Relaxed cheeks and lip corners`。两级头模都保留极窄三角面的修正键。法线和肤色由 Blender 脚本在原始 UV 上处理，重建顺序见[制作说明](../START_HERE_中文.md)。

静态工程保存闭唇造型。要检查上下牙、活动舌面、眉眼、挥手以及指尖带动头发的效果，请[运行游戏](https://wybaby168.github.io/ricewind/)，下车站定后按 G 或 J。游戏里的头发随手势和风变化，棚拍细发用于静态造型检查。

---

# 阳菜子 V15 · 编辑入口

[Blender 工程](hinako-v15.blend)　·　[静态装配](hinako-head-modules-v15.glb)　·　[装配清单](hinako-head-modules-v15.json)　·　[棚拍](../validation-v15/blender-preview.png)　·　[游戏动作](../validation-v15/review.html)

V15 保留 V14 的贝塞尔曲线与双眼装配，更新了牙弓后方的口腔内衬。Blender 工程包含 18 个中性姿态部件、高低两级造型、四组可编辑的头发和打包原画。集合与操作方式沿用下方 V14 的说明。

游戏里由动作控制器驱动眨眼、呼吸和微笑。发丝、领结和裙摆随风运动。检查这些动作可用[游戏短片](../validation-v15/summer.mp4)或运行游戏，制作流程见[开发说明](../START_HERE_中文.md)。

---

# 阳菜子 V14 · 编辑入口

[Blender 工程](hinako-v14.blend)　·　[发型引导线](hinako-v14-guides.blend)　·　[人像渲染](../validation-v14/blender-preview.png)　·　[局部特写](hinako-v14-eyes.jpg)　·　[交互对照](../validation-v14/review.html)　·　[静态模型 GLB](hinako-head-modules-v14.glb)　·　[文件清单](hinako-head-modules-v14.json)

在 Blender 5.2.1 LTS 打开工程后，按 F12 渲染。切到前视正交视图，打开视图叠加层，启用集合 05，就能把原画叠在按瞳距对齐的头模上。参考图已内嵌，渲染和游戏均不显示这张图。

- 集合 01 包含运行时静态导出的 18 个部件。四组头发可分别编辑偏移和蓬松度，双眼各有眼球、虹膜、瞳孔和角膜。
- 集合 02 保留高低两级头部形态键。启用单个头模时先隐藏集合 01 和 04，注意两个坐标原点的差别。
- 集合 03 包含摄影机、柔光和眼神光。集合 04 包含 2,019 条只供 Cycles 预览的细丝，改变发束形状后应当重新生成。
- 游戏用的 73 条贝塞尔引导曲线由 [groom-v14.py](../scripts/groom-v14.py) 生成。详见[重建顺序](../START_HERE_中文.md)。运行时共享一张八格图集，通过同一套参数处理两个细节级别。着色、风动、对焦和眨眼的最终表现以浏览器为准。

---

# 阳菜子 V13 · 编辑入口

[交互对照页](../validation-v13/review.html)　·　[游戏模型对照图](hinako-v13-review.jpg)　·　[Blender 棚拍](../validation-v13/blender-preview.png)　·　[Blender 工程](hinako-v13.blend)　·　[静态 GLB](hinako-head-modules-v13.glb)　·　[模型清单](hinako-head-modules-v13.json)

V13 工程有 18 个游戏部件、两级可编辑头模和 4 组发丝曲线。打开后按 F12 查看 Cycles 效果。两级头模各有 8 个造型形态键和一个用于保护薄三角面的修正键。集合 01 的刘海、左右侧发和后发各有 `Sweep` 和 `Lift`，默认值为零。

WebGL 使用与静态 GLB 相同的中性装配和发丝图集，另由游戏驱动注视、眨眼、表情和风动。集合 04 的 1,839 条细发仅在 Blender 中渲染。游戏的各向异性高光和眼部着色使用自定义着色器，灯光和材质效果与棚拍有差别。体积较小的发型传输文件由制作资源自动生成，原模型仍在 `src/assets/`。

[制作与验证步骤](../START_HERE_中文.md)包含文件位置、重建命令和动作测试。保留自己的手工修改副本后再运行重建命令，脚本会重新写入同名输出文件。

## V12 留档

[原画对照](hinako-v12-review.jpg)　·　[Blender 工程](hinako-v12.blend)　·　[静态 GLB](hinako-head-modules-v12.glb)　·　[模型清单](hinako-head-modules-v12.json)

V12 从运行时装配导出 18 个可分别选择的网格。独立发夹名为 `Hair_Clip`，新增的 68 束微睫毛与眼睑内缘共用一个网格。左右眼、口腔、头颈和五组发片保留各自的材质与装配关系。工程里另有两级带形态键的头部编辑副本，默认隐藏。

下文保留 V11 的网格分组与导出方式。

---

# 阳菜子 V11：独立头部、发型与眼睛

`hinako-head-modules-v11.glb` 是从游戏实际使用的高细节角色导出的**静态编辑与检查模型**，包含 17 个可分别选择、隐藏和修改的网格。配套 `hinako-head-modules-v11.json` 记录生产文件哈希、网格数量、独立缓冲范围、贴图校验值与重新读取的检查结果。

该文件保存中性表情的实际顶点。游戏中的骨骼动画、眼球转动、眨眼、下颌和发梢运动由可玩的 HTML 运行；此 GLB 没有骨骼或动画轨道，不能直接替换完整游戏角色。

## 模块层级

| 组 | 独立网格 | 数量 |
| --- | --- | ---: |
| `BaseHead_Bald` | `Skin_And_Neck` | 1 |
| `Hair_IndependentModules` | `Hair_RootCap`、`Hair_Fringe`、`Hair_SideLeft`、`Hair_SideRight`、`Hair_Rear` | 5 |
| `Eyes_And_Oral` 左眼 | `Eye_Left_Globe`、`Eye_Left_Iris`、`Eye_Left_Pupil`、`Eye_Left_Cornea` | 4 |
| `Eyes_And_Oral` 右眼 | `Eye_Right_Globe`、`Eye_Right_Iris`、`Eye_Right_Pupil`、`Eye_Right_Cornea` | 4 |
| `Eyes_And_Oral` 眼睑内缘 | `Eyelid_Inner_Margins` | 1 |
| `Eyes_And_Oral` 口腔 | `Oral_UpperArch`、`Oral_LowerArch_And_Tongue` | 2 |

左右命名采用模型自身的规范 X 轴：Left 为负 X，Right 为正 X。每个网格拥有独立的几何对象、顶点访问器和索引访问器。GLB 使用一个标准二进制数据块容纳各自不重叠的缓冲区；这种封装允许单文件导入，不把各网格焊接为一体。

头部来自新生成的完整光头头颈模型。头发来自另一份独立模型，脸部皮肤与发根帽分别存在；隐藏整个 `Hair_IndependentModules` 组可查看光头外壳。眼球拥有完整球体，虹膜、瞳孔和角膜也分别建模，使用自己的材质与几何，不引用脸部图集。上下牙弓分别保存；下牙弓与舌体沿用生产口腔模型的同一网格。

坐标为米制、Y 轴向上、+Z 为正面，原点和朝向取自中性状态下生产角色的头部骨骼。各模块已放入同一坐标系，可以整体导入。

## 材质与复用数据

头部的原始 2K PNG 和口腔的原始 2K JPEG 直接内嵌，保留生成资产的原始编码字节；导出不重新绘制或压缩图集。清单包含原始与重新读取后的 SHA-256 校验值。

棕色虹膜保留标准 `COLOR_0` 顶点颜色。角膜保留透明混合、透明度、`KHR_materials_ior` 的折射率、`KHR_materials_clearcoat` 与高光参数；透明材质的原始 `depthWrite` 状态另外保存于材质 extras，供编辑器或自定义导入器检查。文件重新读取时会检查角膜透明状态及深度写入设置。

头发使用独立棕色 PBR 材质，保存 `KHR_materials_anisotropy` 和标准 `TANGENT` 发束方向。五个头发模块分别保留以下自定义通道：

| 通道 | 用途 |
| --- | --- |
| `_HINAKO_HAIR_ROOT` | 0–1 发根固定权重 |
| `_HINAKO_HAIR_TIP` | 0–1 发梢运动权重 |
| `_HINAKO_HAIR_MAX_DISPLACEMENT` | 生产模型的运动位移上限 |
| `_HINAKO_HAIR_REST_CLEARANCE` | 生产模型的静态表面间距记录 |
| `_HINAKO_CANONICAL` | 生产资源的规范坐标 |

自定义通道保存了生产资源的原值，供后续脚本处理；它们本身不会在通用模型查看器中执行运动或碰撞。皮肤还保留颈部过渡颜色与权重属性。游戏的细发丝、虹膜细纤维、颈部混色及其他 Three.js 着色规则没有烘焙进这个静态文件，因此不同编辑器的标准 glTF PBR 外观可能与游戏不同。

## 导出与验证

在项目根目录执行：

```bash
node scripts/export-v11-modular-head.mjs
```

导出器重新载入生产角色，求取高细节中性状态，烘焙至头部坐标系，处理变换的正反手性，然后用 GLTFLoader 再次打开生成文件。检查包括 18 个预期网格、相互独立的几何与缓冲范围、有限数值和有效索引、两眼棕色顶点颜色、角膜材质、五个发型模块的运动属性、原始贴图字节及无外部资源引用。

光头源模型另有 `validation-v10/bald-head/winding-audit.json` 和 `frozen-review.json`：高低细节网格共享边绕序一致；源模型中未移动的面没有发生翻转。四个实际 FrontSide、启用背面剔除的 GLES 检查视角用于确认鼻周、下颌和后颈没有此前的剔除断口。这些是离线检查证据，不等同于浏览器中的完整游戏实录。


## V11 surface refinement

The original colour image remains unchanged; the exported head includes new 2K regional roughness and restrained tangent-space normal maps. The game includes the fully evaluated eye, blink, jaw, idle and hair update logic. This GLB is a neutral static snapshot for inspection and further art work; it does not contain the live procedural expression solver or the body animation rig.

The runtime skin diffusion approximation, hair normal treatment and fine iris/fibre GLSL are not standard glTF extensions. Generic viewers therefore show the standard PBR fallback, which can differ from the complete HTML appearance. Geometry, UVs, colour, normal/roughness maps, component separation and independent eye surfaces remain portable. This is refined generated triangular geometry; no artist-authored quad retopology, facial capture, scanned skin or AAA certification is claimed.
