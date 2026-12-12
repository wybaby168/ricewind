# 稻风 · 阳菜子的夏日 — V11 完整工程交接

这是当前可玩 V11 的源码与资源快照，基线提交为 `bf445b7b3e2b84d258cffbea4eada324e57def6e`。角色是阳菜子，16 岁，水手服；游戏包含骑行、下车步行、老屋互动、田地、天气与时间变化。

本次导出增加了本地预览、常规依赖支持和交接指南，保留 V11 的游戏画面及交互逻辑。你可以在这个目录继续修改代码、加工模型和替换资源；无需访问原开发环境才能构建。

## 先玩，再修改

**直接游玩：** 打开 `standalone/ricewind.html`。这是完整离线版，内含引擎、运行资源与合成音效代码，不需要另行下载模型或贴图。浏览器需要支持 WebGL 2；声音在点击开始后启用。

**本地开发：** 安装 Node.js 20 或以上版本，在本目录执行：

```sh
npm ci
npm run build
npm run preview
```

然后打开 `http://127.0.0.1:4173/`。预览工具服务于构建后的 `dist/`；修改 `src/` 后重新执行 `npm run build`，再刷新浏览器。用 `Ctrl+C` 停止服务。

`npm ci` 首次安装依赖需要联网。ZIP 不包含 `node_modules`、Git 历史和开发缓存；锁文件已经保留。游戏运行与已经生成的离线 HTML 不需要联网取素材。

解压后可先运行 `node tools/verify-files.mjs` 检查交付文件的完整性。该检查针对导出时的快照；你有意修改资源后，文件哈希变化属于正常现象。离线 HTML 与已发布 V11 的 SHA-256 一致：`ae5cc5e1953f2efcf5f204322ff9455e9614705f050ca1648f1d4776cf0557fa`。

## 工程里有什么

| 路径 | 用途 |
| --- | --- |
| `src/` | 实际游戏源码：角色、脸部、头发、世界、植物、物理、交互、声音、界面 |
| `src/assets/` | 当前生产模型与贴图，也保留原始光头／发型及部分历史加工资源 |
| `src/references/` | 角色与场景参考、生成记录、历史模型参考及原有许可说明 |
| `art/` | 17 部件头部静态 GLB、配套清单、精修对照图和编辑说明 |
| `authoring/` | 从生产 GLB 原样提取的 6 张图片与材质通道清单，便于单独修图 |
| `scripts/` | 头部曲面处理、皮肤贴图烘焙、头发贴合、模型导出等制作脚本 |
| `tests/` | 运行时装配、眼睛、闭眼遮挡、口腔、头发、包完整性等检查脚本 |
| `validation-v11/` | 当前版本的验收资料、实际模型检查图、材质与结构报告 |
| `validation-v5/` 至 `validation-v10/` | 早期迭代记录，供追溯；不能当成当前 V11 的统一验收结论 |
| `dist/` | 可部署的静态网页版：HTML 与本地模型数据脚本 |
| `standalone/ricewind.html` | 全部运行内容内嵌的单文件离线版 |
| `build.mjs`、`package.json`、`package-lock.json` | 构建方式与固定依赖版本 |
| `docs/ASSET_GUIDE_中文.md` | 模型、动作、贴图、场景的加工入口和注意事项 |

`EXPORT_INFO.json` 记录源码基线和本地可移植性调整；`MANIFEST.sha256` 对整个导出快照逐文件记录校验值。GitHub 公共快照已移除原站点部署配置和历史 Meshy 账户余额，并更新这份清单。游戏源码、素材和离线文件均保留原始字节。

资源清单与深度加工方法见 [素材与加工指南](docs/ASSET_GUIDE_中文.md)。当前游戏说明见 [README](README.md)，最近一次美术与结构验收见 [V11 验收报告](validation-v11/FINAL_REVIEW.md)。

## 常用操作

| 操作 | 按键 |
| --- | --- |
| 骑行／步行与方向 | W、A、S、D 或方向键 |
| 骑行制动 | 空格、S 或向下键 |
| 加速／跑步 | Shift |
| 上下自行车 | F |
| 互动／车铃 | E |
| 站立问候 | G |
| 切换相机，查看角色近景 | C |
| 环顾／缩放 | 鼠标拖动／滚轮 |
| 夏日手帖 | B |
| 时间／天气切换 | T / V |
| 暂停／隐藏界面 | P 或 Escape / H |
| 回到附近道路 | R |

老屋附近停车、按 F 下车，再接近门口按 E，可以进入房屋。身体的轻微呼吸、站定后的环顾与整理头发由待机逻辑调度。

## 修改后怎么检查

普通代码或资源替换后，先完成构建与包检查：

```sh
npm run build
npm run verify:package
```

修改头部、眼睛、头发或骨骼接合后，再运行针对性检查：

```sh
node tests/v11-assembly.mjs
node tests/v11-face-oral-integration.mjs
node tests/v11-eyes.mjs
node tests/v11-eye-depth-integrity.mjs
node tests/v11-eye-occlusion.mjs
node tests/v11-hair-collision.mjs
node tests/v11-hair-motion.mjs
```

这些程序会生成／更新相应的检查报告。几何采样通过只能说明测试范围内的装配关系成立，仍需要在实际浏览器里观察连续动作、光照、表情和性能。

重新导出当前装配的头部静态模型：

```sh
npm run export:head
```

默认输出会替换 `art/hinako-head-modules-v11.glb` 及其 JSON 清单。若要保留交付版本，可以指定新路径：

```sh
node -e "require('fs').mkdirSync('work',{recursive:true})"
npm run export:head -- work/hinako-head-review.glb
```

历史测试中有专门针对旧模型、旧临时路径或旧行为的断言；不要把 `tests/` 下所有脚本一次性作为 V11 回归运行。优先使用上面的 V11 入口。

## 继续制作所需的软件

- 游戏构建与 Node 检查：Node.js 20+、npm；`npm ci` 安装 Three.js、esbuild 和本地测试使用的 `@napi-rs/canvas`。
- Python 几何与贴图脚本：Python 3.11+，执行 `python -m pip install -r requirements-authoring.txt`。
- Blender：可选。用于导入 GLB 编辑，以及运行使用 `bpy` 的原始头模准备或 CPU 检查渲染脚本。
- EGL / GLES 离屏检查：可选 Linux 工具链。现有脚本直接依赖 `libEGL.so.1` 与 `libGLESv2.so.2`；它不是 Windows/macOS 上运行游戏或构建工程的前提。

## 交接边界

当前素材以 GLB、图片、OBJ 参考与生成／处理代码保存，没有原生 `.blend` 或 `.fbx` 雕刻工程。GLB 可以导入 Blender 等支持 glTF 的 DCC 工具继续加工。头部 17 部件 GLB 是中性表情的静态装配快照；完整身体骨骼、基础动作和运行时表情／风动分别在生产 GLB 与源码中，不能用这个静态快照直接替换整个人物。

生产头模与发型文件同时包含两级 LOD，导入 DCC 后请只显示／编辑目标层，避免高低模重叠造成闪烁或误判穿模。手工改变头形后，需要重新检查眼睑、口腔、颈缝与发型间隙。

本轮导出没有新增 Meshy 生成或改变在线游戏。已有参考资源的许可文件按原文保留；本说明不额外授予或推断第三方素材授权。V11 尚保留部分发片轮廓、简化虹膜及生成三角网格的局限，具体见验收报告。此前的检查图为实际网格与材质离屏渲染，未据此宣称实机帧率已验收。
