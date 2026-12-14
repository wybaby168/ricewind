# 阳菜子的问候

游戏台词为「你好呀！今天的风，很舒服呢。」[录音](../src/assets/hinako-greeting.wav) 是用文字描述原创音色生成的普通话表演，没有使用任何真人参考声音。模型在本地运行，游戏只包含最终选取的单声道录音、音节表和播放器，不含语音模型或远程请求。运动换气的来源另见[呼吸录音说明](hinako-breath.md)。

## 制作记录

- [Qwen3-TTS VoiceDesign 1.7B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign)，[MLX 8 位转换](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit/tree/f90d617701d9f7f4ca499291e0b57f2b3c2fd2ee)，模型卡标注 Apache-2.0。
- 使用 mlx-audio 的 generate_voice_design，Chinese，随机种子 17106，温度 0.82。从 8 次试演里选择保留自然吸气与尾音的一条。生成文本用逗号标记问候后的停顿。峰值归一至 0.86，24 kHz 单声道 16 位 PCM，共 72,960 个采样点。
- 音色提示为「自然真实的少女声，甜而不腻的干净中高音，年轻而有元气，普通话。和熟悉的同学不期而遇，笑着扬声问好，很开心。随后微微放慢语速，轻声说出自己的感受，细腻灵动，干净无混响。」
- [面部动作](../src/facial-rig.js)中的时间以该条录音为基准。首句从约 0.03 秒至 0.45 秒，轻吸气在 0.70 至 0.97 秒，第二句从 1.33 秒至 2.89 秒。替换台词时须重标嘴形和测试采样时间。
