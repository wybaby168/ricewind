# 第三方依赖与参考资源

- Three.js 0.170.0：游戏引擎；许可原文为 `three-LICENSE.txt`，也嵌入了可玩 HTML。
- esbuild 0.24.2：构建工具；许可原文为 `esbuild-LICENSE.txt`。
- @napi-rs/canvas 0.1.100：本地模型导出与检查使用的 Canvas 实现；许可原文为 `napi-canvas-LICENSE.txt`。

依赖代码通过根目录 `package-lock.json` 安装，`node_modules` 不随压缩包重复提供。模型、设定图和参考资料的来源说明保留在 `README.md`、`art/README.md` 与 `src/references/` 中；现有参考资源的许可文件按原文保留。

## V12 新增使用的模块

- Three.js 随附的 fflate 0.8.2 用于在浏览器解压模型，原文见 [fflate-LICENSE.txt](fflate-LICENSE.txt)。
- playwright-core 1.57.0 仅用于开发时的 Chrome 触控与人物渲染检查，原文见 [playwright-core-LICENSE.txt](playwright-core-LICENSE.txt)。

## V17 角色音频

- [普通话问候与音色制作记录](hinako-voice.md)
- [运动呼吸的原始录音、许可与剪辑记录](hinako-breath.md)

## OpenRigLogic

网页内嵌 [Epic Games OpenRigLogic](https://github.com/EpicGames/OpenRigLogic) 的 WebAssembly 构建。对应提交为 `d3d329bbd6992ac38adc1c1b24203ceb998f75c0`。参见 [MIT 许可全文](OpenRigLogic-LICENSE.txt)和[重建步骤](../authoring/metahuman/README.md)。
