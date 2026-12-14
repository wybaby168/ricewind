# 阳菜子的运动呼吸录音

`src/assets/hinako-breath.wav` 使用 Ashe Kirk / Owlish Media 以 OwlStorm 名义发布的 [Female Breathing heavily](https://freesound.org/people/OwlStorm/sounds/151206/)。作者在作品页标注 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)，并说明该录音适合运动和跑步场景。

本项目从 [Freesound 的高码率预览音频](https://cdn.freesound.org/previews/151/151206_140737-hq.mp3) 中选取 7 段吸气和 7 段呼气。下表时间以该文件开头为零点，单位为秒。

| 片段 | 吸气 | 呼气 |
| --- | --- | --- |
| 1 | 14.460–15.160 | 13.760–14.360 |
| 2 | 12.780–13.320 | 12.140–12.690 |
| 3 | 11.300–11.850 | 15.390–16.025 |
| 4 | 8.610–9.120 | 10.600–11.200 |
| 5 | 7.610–8.040 | 9.250–9.770 |
| 6 | 5.850–6.220 | 8.080–8.590 |
| 7 | 4.550–4.875 | 6.320–6.740 |

制作时合并声道，滤除低频底噪，轻微衰减 1.54 kHz 附近的尖锐声，再用录音间隙的环境声做频谱降噪。对每段分别淡入、淡出并匹配响度。先拼接吸气，再拼接呼气，保存为 24 kHz、16 位单声道 PCM WAV，共 7.260 秒。游戏使用本地音库，运行时无需访问 Freesound。

- 预览音频 SHA-256 为 `e509b1ff3165b79de03a71940e390f8c51c30dcd604641c3b841d62d6605da55`。
- 游戏音库 SHA-256 为 `0ceb7dfb4d336b9ffe408b2064076e2609bd8cb342849c6e7db1296f3c3a1c9f`。
