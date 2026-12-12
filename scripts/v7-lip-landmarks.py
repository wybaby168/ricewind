"""Measure the native closed-lip groove from a front-surface raster.

Run v7-eye-landmarks.py --bounds -.045 .045 .713 .750 --size 1500 617
--projection-only first. This is a fitting diagnostic, not a mouth-rig generator.
"""
import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

parser=argparse.ArgumentParser()
parser.add_argument('--projection',required=True)
parser.add_argument('--report',required=True)
args=parser.parse_args()
projection=Path(args.projection);report_path=Path(args.report)
data=np.load(projection/'native-eye-surface-data.npz')
z=data['zbuffer'];normals=data['normals'];rgb=data['rgb'];positions=data['positions'];indices=data['indices'];triangles=data['triangleBuffer'];uv=data['uv']
width,height=map(int,data['size']);xmin,xmax,ymin,ymax=data['bounds']
def resolve(x,y):
    px=round((x-xmin)/(xmax-xmin)*(width-1));py=round((ymax-y)/(ymax-ymin)*(height-1))
    tid=int(triangles[py,px]);ids=indices[tid];tri=positions[ids]
    matrix=np.column_stack((tri[0,:2]-tri[2,:2],tri[1,:2]-tri[2,:2]))
    weights=np.linalg.solve(matrix,np.array([x,y])-tri[2,:2]);bary=np.array([weights[0],weights[1],1-weights.sum()])
    return {'canonical':(bary@tri).round(8).tolist(),'pixel':[px,py],
        'triangleIndex':tid,'vertexIndices':ids.astype(int).tolist(),
        'barycentric':bary.round(7).tolist(),'uv':(bary@uv[ids]).round(7).tolist()}
line=[]
for x in np.linspace(-.0264,.0264,13):
    expected=.7327+.0042*(abs(x)/.0264)**1.7
    if x>0:expected+=.0001
    px=round((x-xmin)/(xmax-xmin)*(width-1))
    rows=np.arange(round((ymax-expected-.0011)/(ymax-ymin)*(height-1)),
        round((ymax-expected+.0011)/(ymax-ymin)*(height-1))+1)
    best=int(rows[np.argmin(z[rows,px])]);y=ymax-best/(height-1)*(ymax-ymin)
    landmark=resolve(float(x),float(y));landmark['localSearchWindowY']=[round(expected-.0011,7),round(expected+.0011,7)]
    landmark['atSearchBoundary']=bool(best in (rows[0],rows[-1]));line.append(landmark)

image=Image.open(projection/'native-eye-surface-colour.png');draw=ImageDraw.Draw(image)
draw.line([tuple(p['pixel']) for p in line],fill=(25,245,200),width=3)
for p in line:
    x,y=p['pixel'];draw.ellipse((x-4,y-4,x+4,y+4),fill=(255,255,255))
draw.text((20,20),'Native closed-lip groove: local minimum +Z within lip colour region',fill=(0,30,45))
destination=report_path.with_name('lip-landmarks.png');image.save(destination)
report=json.loads(report_path.read_text())
report['mouth']={
    'status':'Closed-lip seam fitting guide; not an open-mouth topology or oral cavity',
    'method':'At each X, find local minimum front-surface Z inside a visually bracketed native lip groove; exact triangle interpolation at selected XY',
    'lipCentreCurve':line,
    'centralSeam':line[len(line)//2],
    'xSpan':[-.0264,.0264],
    'centreComparison':'Old V6 Y=.7312 lies below the native closed-lip groove; retain source smile arc rather than a horizontal slit',
    'uncertaintyMetres':.0006,
    'limitations':['The lips are fused in the source mesh. No independent lip contact edge or interior is present.',
        'End points are provisional near the smile corners; the true coloured corner fades into skin.',
        'The closed seam is a curved groove, not a rectangular opening. The neutral source shape must be preserved.'],
    'diagnostic':str(destination.resolve()),
}
report_path.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'centre':report['mouth']['centralSeam']['canonical'],
    'curve':[p['canonical'] for p in line],
    'uncertainSearchBoundaryPoints':sum(p['atSearchBoundary'] for p in line),
    'diagnostic':str(destination.resolve())}))
