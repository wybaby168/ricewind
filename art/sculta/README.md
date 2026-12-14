# 阳菜子 V18.5 的 Sculta 建模源文件

修改造型从这里的四个脚本开始。尺寸单位为毫米。使用 [Sculta 0.4.7](https://github.com/wrong-nebula/sculta/releases/tag/v0.4.7) 和 Node 22 重建。运行游戏只需 WebGL 2 浏览器。

| 可编辑源文件 | 检查用 GLB | 在角色中的作用 |
| --- | --- | --- |
| [面部](portrait.sculta) | [四组曲面](portrait.glb) | 沿高度放样鼻梁与鼻尖、颧部、下眼睑和外眼角支撑，对应两档头模的第 22 至 25 个形态键 |
| [眼睛](eye.sculta) | [四件眼部装配](eye.glb) | 旋转剖面定义完整巩膜球、虹膜、瞳孔和角膜。左右眼按眼眶尺寸分别装配 |
| [发夹](barrette.sculta) | [中空珐琅夹](barrette.glb) | 在切平面切出通孔、倒圆边缘，游戏中按太阳穴弧度弯曲并绑定到头骨 |
| [后颈短发](nape.sculta) | [内层曲面](nape.glb) | 给外层发束提供连续衬底。渲染时保留中间曲面，共用边界顶点与后发材质 |

面部文件中的四个物体是塑形用的局部曲面。X 沿脸宽，Y 是新增的深度，Z 是头模空间中的高度。Blender 取各截面的前半部，按皮肤顶点的横坐标和高度求深度，向眼角、唇缘和颈部渐隐。下眼睑和脸颊使用双侧对称采样。查看合成后的角色请打开 [Blender 工程](../hinako-v18.blend) 或 [18 个独立部件](../hinako-head-modules-v18.glb)。

眼球以毫米建模，默认半径为 19.55 毫米。虹膜和瞳孔采用从角膜外观察时的弯曲轮廓。游戏从两侧的中央眼睑采样求出深度，保留左右眼的高低差。对照 [V18.4 与 V18.5 的侧面](../hinako-v18-lid-contact.jpg) 可见调整量。外眼角支撑由 `portrait.sculta` 中的 `orbit` 放样得到，沿深度传入 Blender，避开发根和颈部。

## 从项目根目录重建

```sh
sculta --version
sculta eval --strict --scene --render eye.png --view iso < art/sculta/eye.sculta
npm run bake:sculta
node scripts/bake-sculta.mjs --check
```

烘焙脚本调用本机 Sculta，生成四个检查用 GLB，并更新 `src/eye-parts.js` 和 `src/hair-modules.js` 中有标记的几何数据。若可执行文件不在 PATH，设置环境变量 `SCULTA` 指向它。接着按[制作说明](../../START_HERE_中文.md)重建头模、发型和游戏。检查模式只比较结果，包含源文件、几何与导出文件摘要。

完整检查模型有十个封闭实体。游戏保留完整巩膜球，移除被遮挡的光学部件背面，并沿旋转剖面生成两档细分。眼睛的颜色、反射和表情由游戏驱动。静态 GLB 与运行时画面存在材质差异。参见[网格记录](../../validation-v18/sculta.json)、[眼球检查](../../validation-v18/eyes/eyes-structure.json)与[同机位对照](../../validation-v18/review.html#sculta)。
