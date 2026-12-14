"""Measure the unretouched game captures against the right panel of the design.

Run from the repository root with Python 3 and Pillow. V18.2, V18.3, V18.4 and the current
game portrait must use the identical full-head orthographic camera. Neither
the chin nor any other feature is used to translate or resize either image.
"""
from hashlib import sha256
import json
from pathlib import Path
from statistics import mean
from PIL import Image

folder = Path('validation-v18/portrait')
paper = Path('art/hinako-v18-design.png')
sources = {'reference':paper,'v18.2':folder/'profile-18.2.png','v18.3':folder/'profile-18.3.png',
           'v18.4':folder/'profile-18.4.png','v18.5':folder/'profile.png'}
nasal = range(295,372)
rows = range(438,479)
columns = range(184,261)

def outline(path,threshold):
    with Image.open(path) as img:
        offset = 2*724 if path==paper else 0
        assert img.size == (724+offset,724)
        pixels = img.convert('RGB').load()
    def skin(x,y):
        r,_,b = pixels[x+offset,y]
        return r-b>threshold
    # In this empty-background studio crop warm skin is separated from
    # grey by red minus blue. Sample every row/column, including corners.
    front = [next(x for x in range(130,280) if skin(x,y)) for y in rows]
    lower = [next(y for y in range(510,420,-1) if skin(x,y)) for x in columns]
    assert max(front)<279 and min(front)>130 and max(lower)<510 and min(lower)>421
    bridge = [next(x for x in range(95,230) if skin(x,y)) for y in nasal]
    assert max(bridge)<229 and min(bridge)>95
    return {'chinX':front,'undersideY':lower,'noseX':bridge}

def measure(trace,ref):
    errors={}
    for key in ref:
        d=[abs(x-y) for x,y in zip(trace[key],ref[key])]
        errors[key]={'meanAbsolutePx':round(mean(d),3),'maximumPx':max(d)}
    return errors

def main():
    cameras=json.loads((folder/'proportions.json').read_text())['editions']
    assert cameras['18.2']['widthPx']==cameras['18.3']['widthPx']==cameras['18.4']['widthPx']==cameras['18.5']['widthPx']==357
    for name,source in list(sources.items())[1:]:
        assert cameras[name[1:]]['captures'][source.name]==sha256(source.read_bytes()).hexdigest()
    report={'referenceCrop':[1448,0,724,724], 'headWidthPx':357,
            'method':'Native 724 px images. First warm pixel on each row and last on each column. R minus B above threshold. No contour alignment or rescaling.',
            'noseRows':[nasal.start,nasal.stop-1],
            'rows':[rows.start,rows.stop-1], 'columns':[columns.start,columns.stop-1],
            'sha256':{k:sha256(v.read_bytes()).hexdigest() for k,v in sources.items()},
            'metrics':{}}
    for threshold in [12,18,24]:
        traces={k:outline(v,threshold) for k,v in sources.items()}
        metrics={k:measure(v,traces['reference']) for k,v in traces.items() if k!='reference'}
        report['metrics'][str(threshold)]=metrics
        if threshold==18:
            report['outlineAt18']=traces
        for key in ['chinX','undersideY']:
            assert metrics['v18.3'][key]['meanAbsolutePx'] < metrics['v18.2'][key]['meanAbsolutePx']
            assert metrics['v18.4'][key]['meanAbsolutePx'] <= metrics['v18.3'][key]['meanAbsolutePx']+.1
        assert metrics['v18.4']['noseX']['meanAbsolutePx'] < metrics['v18.3']['noseX']['meanAbsolutePx']
        assert metrics['v18.4']['noseX']['maximumPx'] <= 3
        for key in ['chinX','undersideY','noseX']:
            assert metrics['v18.5'][key]['meanAbsolutePx'] <= metrics['v18.4'][key]['meanAbsolutePx']+.1
    report['passed']=True
    (folder/'jaw.json').write_text(json.dumps(report,indent=2)+'\n')
    print(report['metrics']['18'])

if __name__=='__main__':
    main()
