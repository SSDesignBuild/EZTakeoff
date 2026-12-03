import { useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { MaterialItem } from '../lib/types';
import { buildProjectConstructionDrawingSet as buildConstructionDrawingSet } from '../lib/constructionProjectCad';
import { constructionSheetSvg } from '../lib/constructionCadScene';
import { constructionDxf, constructionVectorPdf, selectConstructionSheets } from '../lib/constructionCadExport';
import type { ConsultationProject } from '../lib/consultationProject';
import { buildConstructionAssembly } from '../lib/constructionAssembly';
import { constructionAssemblyCsv } from '../lib/constructionAssemblyCsv';
import { engineeringReviewSet,projectStatusRegister,validReviewGeometry } from '../lib/constructionEngineeringReview';
import {ProjectDrawingStatus} from './ProjectDrawingStatus';
import './OrderReview.css';

interface Props {
  values: Record<string, string | number | boolean>;
  items: MaterialItem[];
  computedItems: MaterialItem[];
  issues: string[];
  blocked: boolean;
  project?: ConsultationProject;
  onValuesChange?: (f:(v:Props['values'])=>Props['values'])=>void;
}
export function ConstructionCadPanel({ values, items, computedItems, issues, blocked, project, onValuesChange }: Props) {
  const [open, setOpen] = useState(true), [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<'crew' | 'detail'>('crew');
  const [scope, setScope] = useState<'all' | 'current'>('all');
  const [busy, setBusy] = useState(false), [status, setStatus] = useState('');
  const [sheetKind, setSheetKind] = useState<'drawings' | 'schedules' | 'all'>('all');
  const [zoom, setZoom] = useState(-1);
  const id = useId(), sheetButtons = useRef(new Map<string, HTMLButtonElement>());
  // Preview and vector downloads use one shared set. Viewing scope never
  // alters model geometry or the complete part/connection CSV.
  const { drawing, previewError } = useMemo(() => {
    try { return { drawing: buildConstructionDrawingSet(values, items, { issues, computedItems, project, mode }), previewError: '' }; }
    catch (error) { return { drawing: null, previewError: 'Review model inputs before drawing: ' + (error instanceof Error ? error.message : 'The current geometry could not be drawn.') }; }
  }, [values, items, computedItems, issues, project, mode]);
  const visibleSheets = drawing?.sheets.filter(sheet => mode === 'crew' || sheetKind === 'all' ||
    (sheetKind === 'drawings' ? sheet.scale !== 1 : sheet.scale === 1)) ?? [];
  const index = Math.max(0, visibleSheets.findIndex(sheet => sheet.id === selected));
  const sheet = visibleSheets[index];
  const svg = useMemo(() => sheet && drawing ? constructionSheetSvg(sheet, drawing.blocks) : '', [sheet, drawing]);
  const exportBlocked = blocked || busy || !drawing || !drawing.sheets.length || drawing.issues.length > 0;
  const reviewBlocked = busy || !drawing || !validReviewGeometry(drawing);
  const downloadReview = async (format: 'pdf' | 'dxf' | 'register') => {
    if (reviewBlocked) return;
    setBusy(true); setStatus('Preparing project documents…');
    try {
      await new Promise<void>(resolve => window.setTimeout(resolve, 0));
      const detail=buildConstructionDrawingSet(values,computedItems,{issues,computedItems,project,mode:'detail',engineeringProposal:true});
      const set=format==='register'?projectStatusRegister(detail,values,blocked):engineeringReviewSet(detail,values);
      const data=format==='dxf'?constructionDxf(set):constructionVectorPdf(set);
      const blob=new Blob([typeof data==='string'?data:new Uint8Array(data).buffer],{type:format==='dxf'?'application/dxf;charset=utf-8':'application/pdf'});
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      const base=String(values.poJobName||'sns-project').replace(/[^a-z0-9-_ ]/gi,'').trim().replace(/\s+/g,'-').toLowerCase()||'sns-project';
      a.href=url;a.download=`${base}-${format==='register'?'project-status-register':'project-drawings'}-rev-${set.revision.replace(/[^a-z0-9-]/gi,'')||'A'}.${format==='dxf'?'dxf':'pdf'}`;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
      setStatus(format==='register'?`Downloaded separate project status register (${set.sheets.length} pages).`:`Downloaded ${set.sheets.length} project drawings. Project status and review items are available separately.`);
    } catch(error){setStatus('Project document export could not finish: '+(error instanceof Error?error.message:'Review the model inputs.'));}
    finally{setBusy(false);}
  };
  const selectSheet = (next: number, focus = false) => {
    const target = visibleSheets[Math.max(0, Math.min(visibleSheets.length - 1, next))];
    if (!target) return;
    setSelected(target.id);
    if (focus) sheetButtons.current.get(target.id)?.focus();
  };
  const navigateSheets = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const focusedId = (event.target as HTMLElement).closest('button[data-sheet-id]')?.getAttribute('data-sheet-id');
    const focusedIndex = visibleSheets.findIndex(entry => entry.id === focusedId);
    const start = focusedIndex < 0 ? index : focusedIndex;
    const next = event.key === 'ArrowLeft' ? start - 1 : event.key === 'ArrowRight' ? start + 1
      : event.key === 'Home' ? 0 : event.key === 'End' ? visibleSheets.length - 1 : null;
    if (next === null) return;
    event.preventDefault(); selectSheet(next, true);
  };
  const download = async (format: 'pdf' | 'dxf' | 'csv') => {
    if (exportBlocked || !drawing) return;
    if (format !== 'csv' && scope === 'current' && !sheet) return;
    setBusy(true); setStatus('Preparing download…');
    try {
      await new Promise<void>(resolve => window.setTimeout(resolve, 0));
      const set = format !== 'csv' && scope === 'current' ? selectConstructionSheets(drawing, [sheet.id]) : drawing;
      const data = format === 'pdf' ? constructionVectorPdf(set) : format === 'dxf' ? constructionDxf(set)
        : constructionAssemblyCsv(buildConstructionAssembly(values, { project }));
      const part: BlobPart = typeof data === 'string' ? data : new Uint8Array(data).buffer;
      const blob = new Blob([part], { type: format === 'pdf' ? 'application/pdf' : format === 'dxf' ? 'application/dxf;charset=utf-8' : 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      const base = String(values.poJobName || 'sns-deck').replace(/[^a-z0-9-_ ]/gi, '').trim().replace(/\s+/g, '-').toLowerCase() || 'sns-deck';
      const suffix = format === 'csv' ? 'complete-parts' : scope === 'current' ? `sheet-${sheet.id.toLowerCase()}` : `${mode}-planbook`;
      a.href = url; a.download = `${base}-${suffix}-rev-${set.revision.replace(/[^a-z0-9-]/gi, '') || 'A'}.${format}`;
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setStatus(format === 'csv' ? 'Downloaded the complete deck part and connection register in inches.'
        : `Downloaded ${set.sheets.length === 1 ? `${sheet.id} — ${sheet.title}` : `all ${set.sheets.length} ${mode === 'crew' ? 'crew' : 'detailed'} sheets`} as ${format === 'pdf' ? 'vector PDF' : 'CAD DXF'}.`);
    } catch (error) {
      setStatus('Download could not finish: ' + (error instanceof Error ? error.message : 'Please review model inputs.'));
    } finally { setBusy(false); }
  };
  return <section aria-labelledby={`${id}-heading`} className="construction-cad-panel" aria-busy={busy}>
    <div className="visual-header cad-review-header">
      <div><h3 id={`${id}-heading`}>{mode === 'crew' ? 'Crew planbook' : 'Detailed drawings & registers'}</h3>
        <p>{mode === 'crew' ? 'Review one sheet at a time. Choose a view below or download the whole crew book.' : 'Full installer pack: patio cover, screen/sunroom elevations, skirting, post notch, member and connection details.'}</p></div>
      <div className="preview-toolbar">
        {mode==='crew'&&<button type="button" className="ghost-btn small-btn" onClick={()=>{setMode('detail');setSelected(null);setStatus('');}}>Full installer drawings</button>}
        <button type="button" className="secondary-btn small-btn" disabled={exportBlocked} onClick={() => void download('pdf')} data-testid="construction-cad-pdf">Download PDF</button>
        <button type="button" className="ghost-btn small-btn" disabled={exportBlocked} onClick={() => void download('dxf')} data-testid="construction-cad-dxf">Download DXF</button>
      </div>
    </div>
    <div className="cad-detail-options"><strong>Project drawings</strong><p>Download the same measured drawing set for drafting or submission. Project review items and release status are in the separate register, not stamped on the drawings.</p>{onValuesChange&&<ProjectDrawingStatus values={values} onValuesChange={onValuesChange}/>}<div className="preview-toolbar">
      <button type="button" className="secondary-btn small-btn" disabled={reviewBlocked} onClick={() => void downloadReview('pdf')} data-testid="engineering-review-pdf">Project drawings PDF</button>
      <button type="button" className="ghost-btn small-btn" disabled={reviewBlocked} onClick={() => void downloadReview('dxf')} data-testid="engineering-review-dxf">Project drawings DXF</button>
      <button type="button" className="ghost-btn small-btn" disabled={reviewBlocked} onClick={() => void downloadReview('register')} data-testid="project-status-register">Project status register PDF</button>
    </div><p role="status">{exportBlocked?'Installer/order release: open items or export hold. Project drawings remain available.':'No current installer export blockers. Confirm applicable local permit and field requirements.'}</p></div>
    <fieldset className="cad-export-scope" disabled={busy}>
      <legend>Include in PDF / DXF</legend>
      <label><input type="radio" name={`${id}-scope`} value="all" checked={scope === 'all'} onChange={() => setScope('all')} />
        All {mode === 'crew' ? 'crew' : 'detailed'} sheets ({drawing?.sheets.length ?? 0})</label>
      <label><input type="radio" name={`${id}-scope`} value="current" checked={scope === 'current'} disabled={!sheet} onChange={() => setScope('current')} />
        Current sheet{sheet ? ` (${sheet.id})` : ''}</label>
    </fieldset>
    <p className="order-review-status" role="status" aria-live="polite" aria-atomic="true">{status}</p>
    {previewError && <p role="alert" className="order-review-error">{previewError}</p>}
    {drawing && drawing.issues.length > 0 && <details className="project-open-checks" id="project-open-checks">
      <summary>{new Set(drawing.issues).size} checks before installer or order export</summary>
      <ul>{[...new Set(drawing.issues)].map(issue => <li key={issue}>{issue}</li>)}</ul>
    </details>}
    {blocked && !previewError && !drawing?.issues.length && <p role="alert" className="order-review-error">Installer and order downloads remain blocked. Project drawings and the status register remain available.</p>}
    {open && drawing && <>
      {mode === 'crew' && <nav className="cad-sheet-nav" aria-label="Crew planbook sheets" onKeyDown={navigateSheets}>
        <ol>{visibleSheets.map((entry, i) => <li key={entry.id}>
          <button type="button" data-sheet-id={entry.id} aria-current={entry.id === sheet?.id ? 'page' : undefined}
            aria-controls={`${id}-preview`} onClick={() => selectSheet(i)}
            ref={node => { if (node) sheetButtons.current.set(entry.id, node); else sheetButtons.current.delete(entry.id); }}>
            <span className="cad-sheet-number">{i + 1}</span><span>{entry.title}</span>
          </button>
        </li>)}</ol>
        <p className="order-review-hint">With a sheet button focused, use Left / Right arrows, Home or End to move between views.</p>
      </nav>}
      <div className="cad-sheet-controls">
        <div className="cad-page-navigation">
          <button type="button" className="ghost-btn small-btn" disabled={index === 0 || !sheet} onClick={() => selectSheet(index - 1)}>Previous sheet</button>
          <span role="status" aria-live="polite" aria-atomic="true">{sheet ? `Sheet ${index + 1} of ${visibleSheets.length}` : 'No sheets in this view'}</span>
          <button type="button" className="ghost-btn small-btn" disabled={index >= visibleSheets.length - 1 || !sheet} onClick={() => selectSheet(index + 1)}>Next sheet</button>
        </div>
        {mode === 'detail' && <label>Sheet<select value={sheet?.id ?? ''} onChange={event => setSelected(event.target.value)} aria-label="Detailed construction sheet">
          {visibleSheets.map(entry => <option value={entry.id} key={entry.id}>{entry.id} — {entry.title}</option>)}
        </select></label>}
        <label>Zoom<select aria-label="Drawing preview zoom" value={zoom} onChange={event => setZoom(Number(event.target.value))}>
          <option value={-1}>Fit page</option><option value={0}>Fit width</option><option value={1}>100%</option><option value={1.5}>150%</option><option value={2}>200%</option>
        </select></label>
      </div>
      {sheet && <div id={`${id}-preview`} className="cad-sheet-preview" tabIndex={0} aria-label={`${sheet.title} drawing preview; scroll to inspect at larger zoom`}>
        <div data-testid="construction-cad-sheet" className={zoom===-1?'cad-fit-page':undefined} style={zoom===-1?undefined:{width:zoom ? sheet.width * zoom : '100%'}}
          dangerouslySetInnerHTML={{ __html: svg.replace('<svg ', '<svg style="display:block;width:100%;height:auto" ') }} />
      </div>}
    </>}
    <p className="order-review-hint">PDF: 17 × 11 in; print at 100% and check the scale bar. DXF: full-size inches with editable dimensions and scaled layouts.</p>
    <details className="cad-detail-options">
      <summary>Detailed drawings, registers & preview options</summary>
      <div className="cad-detail-options-body">
        <label>Drawing set<select value={mode} aria-label="Drawing set" onChange={event => { setMode(event.target.value as typeof mode); setSelected(null); setStatus(''); }}>
          <option value="crew">Crew planbook</option><option value="detail">Detailed drawings & registers</option>
        </select></label>
        {mode === 'detail' && <label>Preview group<select aria-label="Sheet group" value={sheetKind} onChange={event => { setSheetKind(event.target.value as typeof sheetKind); setSelected(null); }}>
          <option value="all">All detail sheets</option><option value="drawings">Drawings only</option><option value="schedules">Schedules only</option>
        </select></label>}
        <button type="button" className="ghost-btn small-btn" onClick={() => setOpen(value => !value)} data-testid="construction-cad-review">{open ? 'Hide preview' : 'Show preview'}</button>
        <button type="button" className="ghost-btn small-btn" disabled={exportBlocked} onClick={() => void download('csv')}>Full part register CSV</button>
        <p className="order-review-hint">The CSV includes every deck part and connection, regardless of the selected sheet. Preview groups do not limit “All detailed sheets” downloads.</p>
      </div>
    </details>
    {drawing && drawing.warnings.length > 0 && <details className="cad-detail-options">
      <summary>Drawing basis & items to verify ({drawing.warnings.length})</summary>
      <ul>{drawing.warnings.map((note, i) => <li key={i}>{note}</li>)}</ul>
    </details>}
  </section>;
}
