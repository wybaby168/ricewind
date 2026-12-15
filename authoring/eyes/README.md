# 阳菜子的眼周雕刻

[眼睑雕刻源文件](../../art/hinako-lids-v24.blend)保留网页 V23 的中性眼睑拓扑。它有 5,268 个顶点、原有的 19 个分区和 4 组睑缘控制点。单位是模型毫米，向上为 Z，朝前为负 Y。眼角的行列编号保存在网格的 `lake.row` 和 `lake.column` 属性中。

## 调整与回写

用 Blender 打开雕刻源文件，选中 Palpebral margins。在网格数据面板选形态键，切入编辑模式调整。保留顶点顺序和控制组。

| 图层 | 调整目标 | 游戏采用的数据 |
| --- | --- | --- |
| Palpebral arc | 睁眼时的上下睑弧线 | 两条 Crest 控制线的 Z 向位移 |
| Medial canthus | 鼻侧深浅和眼角位置 | 上睑控制线的深度偏移，以及两条控制线的高度 |
| Semilunar fold | 泪阜和半月皱襞的起伏 | 逐列减去上下湿缘连线的相对深度 |

左右位移取平均，叠加到各自原有的不对称基础上。两端的上下睑必须重合。网页仍然负责睫毛、眼球转动、睑缘厚度和眨眼时的接触关系。任意方向的整网格改动不能全部传入游戏。

在项目根目录执行下列命令。第一步读取 Blender 求值后的网格，将位移量化为微米并替换 `src/facial-rig.js` 中两个标记之间的数组。保留手工造型时不要传入 `-- --resculpt`，该选项会重新创建三个形态键并覆盖源文件。

```sh
blender -b --disable-autoexec art/hinako-lids-v24.blend --python-exit-code 1 -P authoring/eyes/sculpt.py
npm run build
npm run verify:character
node tests/v17-portrait.mjs work/eyes --audit-return
npm run export:head
```

[主工程](../../art/hinako-v24.blend)和带表情 GLB 记录游戏中最终求值的结果。在主工程里可单独播放转眼、微笑和眨眼。重建时从仓库根目录执行以下命令，输出在 `work/studio`。

```sh
mkdir -p work/studio
node authoring/metahuman/expression-study.mjs work/studio
blender -b --disable-autoexec art/hinako-v18.blend --python-exit-code 1 -P authoring/metahuman/studio.py -- work/studio
```

## 在游戏里复查

运行 `node tools/serve.mjs --port=4247` 后，在另一个终端切换到项目目录。测试通过页面上的时刻、模式、相机和拖动操作取景。原始画面保留在 `validation-v24/study`。拍摄用的固定时间步只用于画面复查。

```sh
node tests/v21-camera.mjs http://127.0.0.1:4247/ work/game --study
```

[本地对照页](../../validation-v24/review.html#game)可切换游戏实景、近侧面、严格侧面和眼周裁切。已有完整截图时，运行 `node scripts/measure-v24.mjs` 和 `node scripts/review-v24.mjs` 重排对照图。
