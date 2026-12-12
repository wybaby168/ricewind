# 第三方依赖与参考资源

- Three.js 0.170.0：游戏引擎；许可原文为 `three-LICENSE.txt`，也嵌入了可玩 HTML。
- esbuild 0.24.2：构建工具；许可原文为 `esbuild-LICENSE.txt`。
- @napi-rs/canvas 0.1.100：本地模型导出与检查使用的 Canvas 实现；许可原文为 `napi-canvas-LICENSE.txt`。

依赖代码通过根目录 `package-lock.json` 安装，`node_modules` 不随压缩包重复提供。模型、设定图和参考资料的来源说明保留在 `README.md`、`art/README.md` 与 `src/references/` 中；现有参考资源的许可文件按原文保留。
