# 稻风 V12 · 开发与模型制作

游玩入口和按键见 [README](README.md)。构建后的文件已随项目提供。改动网页源码时需要重新构建，游戏本身无需安装 Blender、Python 或连接 Meshy。

## 快速定位

| 目标 | 文件 |
| --- | --- |
| 游戏装配、相机、画质、触控、下载 | `src/main.js`、`src/ui.html` |
| 山林、田地、植被与老屋 | `src/landscape.js`、`src/vegetation.js`、`src/world.js` |
| 骑行、步行、互动、环境声 | `src/physics.js`、`src/gameplay.js`、`src/soundscape.js` |
| 车体、动作与身体 | `src/rider.js`、`src/meshy-character.js`、`src/secondary-motion.js` |
| 头颈接合与肤色 | `src/meshy-head.js`、`src/meshy-appearance.js` |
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
npm run preview
```

在第二个终端执行以下两项检查。第一项使用本机 Chrome 的触控模拟，第二项在固定机位和布光下渲染游戏使用的角色。

```sh
npm run verify:mobile
node tests/portrait-v12.cjs work/portraits front,turn,side,blink,low
```

新版资源体积按 `dist/index.html` 实际选择的文件计算。网页使用同源资源，文件名带内容哈希。移动端选择小尺寸贴图。整个原始几何、动画和骨骼缓冲区逐项与源文件校对。离线版内嵌桌面资源，运行时仍按设备限制渲染负载。HTML 内已包含 Three.js、解压代码和本地资源，无需 CDN。

## 在 Blender 中继续加工

打开 [art/hinako-v12.blend](art/hinako-v12.blend)。工程在 Blender 5.2.1 LTS 下制作，贴图已打包。可以按 F12 检查 Cycles 灯光下的中性头部。游戏自定义的眼睛、皮肤与发丝着色以 WebGL 实际画面为准。

- 集合 01 是游戏中性姿态导出的 18 个独立部件。可以单独选中 `Hair_Clip`、`Hair_Fringe`、`Skin_And_Neck`、左右眼等。
- 集合 02 默认隐藏。隐藏集合 01，再启用 02，单独查看高模或低模并聚焦所选对象。两级模型各有四个造型用形态键和一个保护极窄三角面的修正键。集合 02 使用角色原始坐标，集合 01 使用头骨局部坐标。
- 集合 03 是相机与人像灯光。静态模型不含骑行骨骼、眨眼或风动。角色运动由游戏代码与 `hinako-game.glb` 共同驱动。

造型参数在 `scripts/sculpt-v12.py`，Blender 专用的发丝节点与棚灯在 `scripts/finish-v12-studio.py`。要让模型改动进入游戏，更新制作参数，或将手工编辑的模型按原节点名、两级 LOD、坐标、UV 与材质约定导回 `src/assets/hinako-head-v12.glb`。只保存 .blend 不会自动改写游戏。若直接导回手工编辑的 GLB，跳过下面会重生成头模的第一步，保留自己的 Blender 母版。最后的 `--assemble` 会检查脚本生成的头模与当前资产一致，仅适用于脚本重建流程。

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/sculpt-v12.py
npm run bake:hair
npm run export:head
blender -b --factory-startup --python-exit-code 1 -P scripts/sculpt-v12.py -- --assemble
npm run verify:character
npm run build
npm run verify:package
```

头模脚本从完整保留的 V11 资产开始，通过 Blender 求值获得两级网格。离线贴合脚本重新计算发根、发梢和风动预算。导出脚本将游戏实际装配写到 [18 部件静态 GLB](art/hinako-head-modules-v12.glb)，并在[配套清单](art/hinako-head-modules-v12.json)中记录文件、材质和结构校验。

## 版本与交付

- `main` 包含游戏、模型、开发工具和测试数据。`gh-pages` 只发布 `dist/` 的内容。
- [验收说明](validation-v12/README.md)记录了本地实机、浏览器仿真和在线验证各自覆盖的范围。[对照页](validation-v12/review.html)可在本地打开并切换正面与转侧视角。
- `EXPORT_INFO.json`、[素材指南](docs/ASSET_GUIDE_中文.md)和 `validation-v5/` 至 `validation-v11/` 为历史资料。历史脚本可能依赖旧装配方式。V12 的角色检查通过 `tests/verify-character.mjs` 将既有几何断言显式应用到当前两级模型。
- [V11 公共快照](https://github.com/wybaby168/ricewind/tree/v11.0.0)保留原游戏和离线文件，已移除旧站点配置及历史账户余额。
