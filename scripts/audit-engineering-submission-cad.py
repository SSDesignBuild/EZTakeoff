"""Independent audit of synthetic engineering review exports (development only)."""
import json,sys
from pathlib import Path
import ezdxf,fitz
root=Path(sys.argv[1]);results={}
for name in ('deck','wood','wood-candidate','wood-survey'):
    manifest=json.loads((root/(name+'.json')).read_text())
    doc=ezdxf.readfile(root/(name+'.dxf')); audit=doc.audit()
    assert not audit.errors and not audit.fixes and doc.units==1,name
    dims=list(doc.modelspace().query('DIMENSION')); assert dims,name
    for dim in dims:
        n=dim.get_measurement()
        assert n>0 and abs(n-dim.dxf.actual_measurement)<1e-6,(name,dim.dxf.handle,n)
    rt=root/(name+'-roundtrip.dxf');doc.saveas(rt);restored=ezdxf.readfile(rt);audit=restored.audit()
    assert not audit.errors and not audit.fixes
    rd=list(restored.modelspace().query('DIMENSION'));assert len(rd)==len(dims)
    assert all(abs(a.get_measurement()-b.get_measurement())<1e-8 for a,b in zip(dims,rd))
    pdf=fitz.open(root/(name+'.pdf')); assert len(pdf)==len(manifest['sheets'])==len(list(doc.layouts))-1
    assert all('NOT FOR CONSTRUCTION' not in p.get_text().upper() and 'ENGINEERING APPROVAL' not in p.get_text().upper() for p in pdf)
    status=fitz.open(root/(name+'-status.pdf')); assert all('PROJECT STATUS REGISTER' in p.get_text() for p in status)
    assert not any('PROJECT STATUS REGISTER' in p.get_text() for p in pdf)
    assert not any('NOT FOR CONSTRUCTION' in e.dxf.text.upper() for e in doc.modelspace().query('TEXT'))
    assert all(not p.get_images() and tuple(p.rect)==(0,0,1224,792) for p in pdf)
    selected=[]
    for i,s in enumerate(manifest['sheets']):
        if s['id'] in ('ER-01','EP-M-ST1-PLAN','EP-M-ST1-IP1','W-A0','W-HS01','W-HC01','W-HN01','W-Q01','W-SH2') and name!='wood':
            pdf[i].get_pixmap(matrix=fitz.Matrix(1.15,1.15),alpha=False).save(root/(name+'-'+s['id']+'.png')); selected.append(s['id'])
    results[name]={'errors':0,'repairs':0,'native_dimensions':len(dims),'layouts':len(pdf),'roundtrip':'passed','clean_drawing_sheets':True,'separate_status_pages':len(status),'rendered':selected}
(root/'independent-audit.json').write_text(json.dumps(results,indent=2)+'\n');print(json.dumps(results))
