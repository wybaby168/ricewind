from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
import sys
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1]) if len(sys.argv)>1 else root/'validation-v7/hinako-v7-review.png'
face=root/'validation-v7/face'
font='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
heading=ImageFont.truetype(font,34)
sub=ImageFont.truetype(font,20)
label=ImageFont.truetype(font,25)
small=ImageFont.truetype(font,18)
canvas=Image.new('RGB',(1500,1398),'#f3f5f1')
d=ImageDraw.Draw(canvas)
d.text((38,24),'稻风 VII · 阳菜子的面容与体态',font=heading,fill='#233b34')
d.text((40,76),'实际游戏模型的 CPU 检查图 · 不等同于游戏内 WebGL 截图',font=sub,fill='#58675e')
items=[(face/'neutral-front.png','中立面容','原生头骨、面颊与眼鼻唇轮廓'),(face/'blink-threequarter.png','自然眨眼','同一张脸的眼皮收合'),(face/'greeting-front.png','轻声问候','原生嘴唇开合，内部为 Meshy 口腔'),(root/'validation-v7/arms/standing-front.png','双手自然下垂','放松肩膀，手臂贴近身体两侧'),(root/'validation-v7/arms/hair-touch.png','偶尔整理发梢','站定后轻抬手，减少手腕反折'),(root/'validation-v7/arms/ride-full-turn.png','骑行与转向','肩、肘、腕顺着真实车把调整')]
for i,(path,title,detail) in enumerate(items):
 col=i%3;row=i//3;x=38+col*480;y=118+row*602
 d.rounded_rectangle((x,y,x+464,y+584),radius=14,fill='#e6ebe6')
 pic=Image.open(path).convert('RGB');pic=ImageOps.contain(pic,(440,484),Image.Resampling.LANCZOS)
 canvas.paste(pic,(x+12+(440-pic.width)//2,y+12+(484-pic.height)//2))
 d.text((x+16,y+504),title,font=label,fill='#2c4438')
 d.text((x+16,y+544),detail,font=small,fill='#606e63')
d.text((40,1341),'近景采用原 Meshy 高精度头部；画面来自交付代码中的实际几何、材质和骨骼姿态。',font=small,fill='#627268')
out.parent.mkdir(parents=True,exist_ok=True);canvas.save(out)
print(str(out))
