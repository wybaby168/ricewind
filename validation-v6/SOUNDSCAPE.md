# V6 音景实现与验收

## 交付实现

`src/soundscape.js` 使用游戏已有的 `AudioContext` 和 master 输出。模块不会自己启动或恢复音频上下文，保持“点击开始后才响”的原有手势规则。离线 HTML 内直接生成音频缓冲，不依赖下载、外站音频文件或额外授权素材。

- **落脚声音**：碎石路、干土、湿泥、草地、石面、木地板/木桥、榻榻米、浅水八类，每类四个不同的落脚采样。一次落脚内包含较轻的前掌滚动，避免把两次触碰误听成两个步子。通过角色动画的 `footstepSerial` 与 `lastFootstepSide` 触发，脚停下、骑行、离地、暂停或重复的 `dt=0` 姿态更新不会播放脚步。
- **田间虫鸣**：六个不同音高和节奏的蟋蟀鸣叫片段，独立错开时间和左右位置；晚间增加，雨天、大风及室内减少。白天使用较轻的蝉鸣背景，与晚间虫声按日夜权重交替。
- **草木声**：双声道草叶摩擦声随风增大，穿过草地时增加近处的轻微摩擦；进屋后衰减。声像略随风向变化。
- **水声**：双声道细流水、散布的细小水泡声，只在离渠水等水源较近时显现。距离 28 米后衰减至零；在室内进一步衰减。

## 接入

在现有 `ensureAudio` 创建 `ctx` 和 `master` 后调用：

```js
audioSys.soundscape = window.createRicewindSoundscape({ctx, output: master});
```

每次 `updateAudio(dt)` 传入同一帧角色状态，优先使用 `rider.metrics` 中的实际动画触地数据：

```js
audioSys.soundscape.update(dt, {
  mode: play.mode,
  speed: s.speed,
  surface: s.surface,
  grounded: s.grounded,
  indoor: !!s.indoorId,
  heading: s.heading,
  walkBlend: rider.metrics.walkBlend,
  footstepSerial: rider.metrics.footstepSerial,
  lastFootstepSide: rider.metrics.lastFootstepSide,
  footContacts: rider.metrics.footContacts,
  walkPhase: rider.metrics.walkPhase,
  wind: env.wind,
  windDirection: env.windDirection,
  night: env.night,
  wetness,
  waterDistance,
  waterPan,
  vegetation,
  paused
});
```

开关声音时同时调用 `setEnabled(audioEnabled)`。现有风雨、鸟鸣、车铃和收音机可继续保留；原 `gravel` 连续噪声仅在骑行时使用，避免其盖住新脚步。播放暂停时应同步暂停状态或将模块静音，恢复时不会补播积压脚步。

## 复用与资源开销

首次启动生成 **41 个 AudioBuffer，共 5,761,144 字节（5.494 MiB）**，均为 22.05 kHz。相同 `AudioContext` 的多个实例复用同一缓存；不是每帧生成声音。

三个环境声源循环播放。瞬态声音采用固定八个 gain/pan 声部，其中四个为脚步保留、四个为虫鸣保留；Web Audio 规定一次性 `AudioBufferSourceNode` 不可重启，因此每次事件仅创建一个 source，复用缓冲与其他节点，结束立即断开。延迟的 `onended` 回调也有超时回收，`dispose()` 会停止并断开所有自有节点。

## 已执行的验证

命令：`node tests/soundscape.mjs`。结果写入 `validation-v6/soundscape.json`。

15 项检查全部通过：缓冲有限且不削波；32 个脚步变体确实不同；环境循环接缝没有异常幅度跳变；静止与重复姿态不会多播放；每次新的落脚事件只播放一次；八类表面路由正确；骑行/离地不播放脚步；静音和暂停不排队；水声按距离及室内衰减；虫声随日夜、雨及室内变化；连续一分钟动作未超过声部上限；结束源节点全部释放；后台延迟回调能回收；同一上下文复用缓冲；销毁无残留；触地布尔值备用路径正确。

测试序列产生 236 次脚步和 17 次虫鸣，最高同时占用 3 个瞬态声部，未丢弃声音。

## 验证边界

音效为程序合成，未声称使用现场采样。这一验证使用带时钟的 Web Audio 图 mock 检查音频数据、调度与资源生命周期；它不替代真实浏览器和耳机/扬声器的主观试听，也不提供设备帧率保证。
