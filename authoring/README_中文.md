# 独立贴图编辑副本

`textures/` 中的图片从四个生产 GLB 的内嵌图片区直接提取，保持原始编码字节，没有重绘、重采样或压缩转换。`textures/INDEX.json` 记录每张图的来源、SHA-256 和对应材质通道。

可以用它们单独查看或修改皮肤底色、粗糙度、法线和身体／口腔贴图。修改完成后，需要在 Blender 等工具中把图片重新接回相应材质、导出生产 GLB，再构建游戏。单独修改这里的 PNG/JPG 不会自动改变游戏。

GLB 的粗糙度／金属度和法线是数据贴图，应按原有通道与线性色彩空间处理；底色图保持其颜色用途。头发纤维、眼睛虹膜和部分接合效果还由 `src/hair-material.js`、`src/eye-parts.js`、`src/meshy-head.js` 的实时着色代码实现，不存在与它们完全等价的一套独立图片。

重新提取当前生产模型中的贴图：

```sh
python tools/extract-glb-textures.py --out work/extracted-textures
```

该命令需要 Python 标准库，不依赖 Pillow、Blender 或原开发环境。
