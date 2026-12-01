"""Independent DXF round-trip and PDF sheet checks for synthetic R6 fixtures."""
import json, sys
from pathlib import Path
import ezdxf, fitz
from pypdf import PdfReader
root=Path(sys.argv[1]); reports=[]
for source in sorted(root.glob('construction-wood-*-fasteners.dxf'))+[root/'native-angle-fixture.dxf']:
    stem=source.stem; d=ezdxf.readfile(source); audit=d.audit()
    assert not audit.errors and not audit.fixes, stem
    assert d.units==1 and d.dxfversion=='AC1027'
    dims=list(d.modelspace().query('DIMENSION')); assert dims
    measures=[float(x.get_measurement()) for x in dims]
    for x,n in zip(dims,measures):
        assert n>0 and abs(n-x.dxf.actual_measurement)<1e-6, (stem,x.dxf.handle,n,x.dxf.actual_measurement)
        assert '<>' in x.dxf.text and x.dxf.geometry in d.blocks
    roundtrip=source.with_name(stem+'-roundtrip.dxf'); d.saveas(roundtrip); r=ezdxf.readfile(roundtrip); a=r.audit()
    assert not a.errors and not a.fixes
    restored=[float(x.get_measurement()) for x in r.modelspace().query('DIMENSION')]
    assert len(measures)==len(restored) and all(abs(a-b)<1e-8 for a,b in zip(measures,restored))
    record={'fixture':stem,'native_dimensions':len(dims),'dxf_errors':0,'dxf_fixes':0,'roundtrip':'passed'}
    if stem!='native-angle-fixture':
        manifest=json.loads((root/(stem+'-manifest.json')).read_text());layouts=list(d.layouts)[1:]
        assert len(layouts)==len(manifest['sheets'])
        for l in layouts:
            expected=next(s for s in manifest['sheets'] if s['id']==l.name);v=[v for v in l.query('VIEWPORT') if v.dxf.id>1];assert len(v)==1 and v[0].dxf.flags&16384
            assert abs(v[0].dxf.view_height/v[0].dxf.height-expected['scale'])<1e-8
        reader=PdfReader(root/(stem+'.pdf')); assert len(reader.pages)==len(layouts)
        assert all(list(p.mediabox)==[0,0,1224,792] for p in reader.pages)
        assert sum(len(p.images) for p in reader.pages)==0
        idx=next(i for i,s in enumerate(manifest['sheets']) if s['id']=='W-SH2');pdf=fitz.open(root/(stem+'.pdf'));page=pdf[idx];overflow=[]
        for block in page.get_text('dict')['blocks']:
            for line in block.get('lines',[]):
                for s in line['spans']:
                    x0,y0,x1,y1=s['bbox'];assert x0>=23 and y0>=23 and x1<=1201 and y1<=769,(stem,s['text'],s['bbox'])
        page.get_pixmap(matrix=fitz.Matrix(1.4,1.4),alpha=False).save(root/(stem+'-fastening-sheet.png'))
        record.update({'pages':len(layouts),'station_count':manifest['sheathingFastenerCount'],'pdf_vector':True,'fastening_sheet_text_overflow':0})
    reports.append(record)
(root/'independent-fastening-audit.json').write_text(json.dumps(reports,indent=2)+'\n');print(json.dumps(reports,indent=2))
