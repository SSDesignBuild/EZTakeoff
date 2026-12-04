import { useMemo } from 'react';
import { buildDeckModel, buildLowerTierDeckModel } from '../lib/deckModel';
import { buildDeckSkirting, type SkirtOpening } from '../lib/deckSkirting';
import { buildDeckStairSkirting } from '../lib/deckStairSkirting';
import { deckVisualProducts } from '../data/visualCatalog';
import { DeckSkirtingEditor } from './DeckSkirtingEditor';
import { RoomSettingsCarousel, RoomSettingsGroup } from './RoomConfiguration';
import './ConsultationSkirtingOptions.css';

type V=Record<string,string|number|boolean>;
type SetValues=(fn:(current:V)=>V)=>void;
const parsed=<T,>(input:unknown):T[]=>{
  try{const data=JSON.parse(String(input??'[]'));return Array.isArray(data)?data as T[]:[];}catch{return [];}
};
export function ConsultationSkirtingOptions({values,onValuesChange}:{
  values:V;onValuesChange:SetValues;
}){
  const deck=useMemo(()=>buildDeckModel(values),[values]);
  const lower=useMemo(()=>buildLowerTierDeckModel(values),[values]);
  const enabled=values.skirtingEnabled===true;
  const lowerEnabled=values.lowerSkirtingEnabled===true;
  const exposed=deck.exposedSegments;
  const picked=parsed<number>(values.skirtingEdges).map(Number).filter(Number.isInteger);
  const openings=parsed<SkirtOpening>(values.skirtingOpenings);
  const rimDepth=Math.max(3.5,Number(deck.joistSize.split('x')[1]||8)-.75);
  const plan=useMemo(()=>buildDeckSkirting(deck.edgeSegments,exposed,
    Number(values.deckHeight??8),rimDepth,values),[deck,exposed,values,rimDepth]);
  const stairs=useMemo(()=>buildDeckStairSkirting(deck,values),[deck,values]);
  const change=(changes:V)=>onValuesChange(old=>({...old,...changes}));
  const enable=()=>{
    const all=exposed.map(s=>s.index);
    change({skirtingEnabled:!enabled,
      skirtingEdges:enabled?String(values.skirtingEdges??'[]'):JSON.stringify(picked.length?picked:all),
      skirtingGradeConfirmed:false});
  };
  const toggle=(index:number)=>{
    const next=picked.includes(index)?picked.filter(n=>n!==index):[...picked,index].sort((a,b)=>a-b);
    change({skirtingEdges:JSON.stringify(next),skirtingGradeConfirmed:false});
  };
  const addAccess=(kind:'opening'|'hinged-gate')=>{
    const edge=exposed.find(e=>picked.includes(e.index))??exposed[0];
    if(!edge)return;
    const width=Math.min(3,edge.length*.45);
    const offset=Math.max(0,(edge.length-width)/2);
    change({skirtingOpenings:JSON.stringify([...openings,
      {edgeIndex:edge.index,offset,width,kind,
        ...(kind==='hinged-gate'?{heightFt:Math.max(.5,Math.min(3,Number(values.deckHeight??5)-1))}:{})}]),
      skirtingGradeConfirmed:false});
  };
  const material=String(values.skirtingMaterial??'kdat');
  const products=deckVisualProducts.filter(p=>p.family===material);
  const selected=products.find(p=>p.label===values.skirtingColor);
  const collection=selected?.collection??products[0]?.collection;
  const lattice=material==='lattice-wood'||material==='lattice-vinyl';
  const setMaterial=(material:'kdat'|'composite'|'pvc'|'lattice-wood'|'lattice-vinyl')=>{
    const compatible=deckVisualProducts.filter(p=>p.family===material);
    const preferred=compatible.find(p=>p.label===values.deckingMaterial)??compatible[0];
    const color=material==='lattice-wood'?'Natural wood lattice':
      material==='lattice-vinyl'?'White vinyl lattice':material==='kdat'?'Natural / stain-ready':
      preferred?.label??'';
    change({skirtingMaterial:material,skirtingColor:color,
      skirtingFaceIn:material==='kdat'?4.5:5.5,
      ...(material.startsWith('lattice-')?{skirtingStairsEnabled:false}:{}),
      ...(lowerEnabled?{lowerSkirtingMaterial:material,lowerSkirtingColor:color,
        lowerSkirtingFaceIn:material==='kdat'?4.5:5.5,
        ...(material.startsWith('lattice-')?{lowerSkirtingStairsEnabled:false}:{})}:{}),
      skirtingGradeConfirmed:false});
  };
  const onSyntheticColor=(name:string)=>change({skirtingColor:name,skirtingGradeConfirmed:false});
  return <section className="consultation-option-card consultation-full-width" aria-label="Deck skirting design">
    <div className="consultation-option-head">
      <div><h4>Skirting · finish the space under the deck</h4>
        <p className="muted">Choose the finish, sides, access, and grade. Board skirting includes an exact 2×4 support and cut plan; lattice uses measured panel area pending supplier specifications.</p></div>
      <label className="consultation-checkbox"><input type="checkbox" checked={enabled} onChange={enable}/>Add skirting</label>
    </div>
    {enabled&&<RoomSettingsCarousel label="Skirting settings">
      <RoomSettingsGroup title="Finish profile" icon="sliders">
      <div className="consultation-skirting-finish">
        <label>Finish material<select value={String(values.skirtingMaterial??'kdat')}
          onChange={e=>setMaterial(e.target.value as 'kdat'|'composite'|'pvc'|'lattice-wood'|'lattice-vinyl')}>
          <option value="kdat">Premium KDAT pressure-treated 1×5</option>
          <option value="composite">Composite · Trex and TimberTech</option>
          <option value="pvc">TimberTech advanced PVC</option>
          <option value="lattice-wood">Wood lattice</option>
          <option value="lattice-vinyl">Vinyl lattice</option>
        </select></label>
        {!lattice&&<>
        <label>Board direction<select value={String(values.skirtingOrientation??'vertical')}
          onChange={e=>change({skirtingOrientation:e.target.value,skirtingGradeConfirmed:false})}>
          <option value="vertical">Vertical board skirting</option>
          <option value="horizontal">Horizontal board skirting</option>
        </select></label>
        <label>Board reveal / spacing<select value={String(values.skirtingGapIn??.25)}
          onChange={e=>change({skirtingGapIn:Number(e.target.value),skirtingGradeConfirmed:false})}>
          <option value={0}>Tight / near-closed (0″)</option>
          <option value={.125}>Tight shadow gap (⅛″)</option>
          <option value={.25}>Classic shadow gap (¼″)</option>
          <option value={.5}>Open modern look (½″)</option>
        </select></label>
        </>}
        {lattice&&<small>Wood and vinyl lattice share the existing Estimator lattice service. The pattern is a design visual; panel size, supports and fastening require supplier review.</small>}
      </div>
      </RoomSettingsGroup>
      {products.length>0&&<RoomSettingsGroup title="Board finish" icon="palette">
        <label>Collection<select value={collection} onChange={event=>{
          const first=products.find(p=>p.collection===event.target.value);
          if(first)onSyntheticColor(first.label);
        }}>
          {[...new Set(products.map(p=>p.collection))].map(name=><option key={name}>{name}</option>)}
        </select></label>
        <label>Color<select value={String(values.skirtingColor??'')} onChange={event=>onSyntheticColor(event.target.value)}>
          {!selected&&<option value={String(values.skirtingColor??'')}>{String(values.skirtingColor||'Choose a finish')}</option>}
          {products.filter(p=>p.collection===collection).map(item=><option key={item.id} value={item.label}>{item.color}</option>)}
        </select></label>
        <div className="consultation-skirt-catalog">
          {products.filter(p=>p.collection===collection).map(item=>
            <button type="button" key={item.id} className={String(values.skirtingColor)===item.label?'selected':''}
              aria-label={item.label} aria-pressed={String(values.skirtingColor)===item.label} onClick={()=>onSyntheticColor(item.label)}>
              <img src={item.swatch} loading="lazy" alt=""/>
              <span>{item.color}</span>
            </button>)}
        </div>
      </RoomSettingsGroup>}
      <RoomSettingsGroup title="Deck and stairs" icon="layout">
      <div>
        <strong className="consultation-small-heading">Which deck sides receive skirting?</strong>
        <div className="consultation-side-chips">
          {exposed.map(edge=><button type="button" key={edge.index} onClick={()=>toggle(edge.index)}
            aria-pressed={picked.includes(edge.index)}>
            {picked.includes(edge.index)?'✓ ':'+'} Side {edge.index+1} · {edge.length.toFixed(1)} ft
          </button>)}
        </div>
      </div>
      <div className="consultation-skirting-finish">
        {!lattice&&<label className="consultation-checkbox"><input type="checkbox" checked={values.skirtingStairsEnabled!==false}
          onChange={e=>change({skirtingStairsEnabled:e.target.checked})}/>Match skirting along both stair sides</label>
        }
        {values.multiTierEnabled===true&&<label className="consultation-checkbox"><input type="checkbox" checked={lowerEnabled}
          onChange={e=>change({lowerSkirtingEnabled:e.target.checked,
            lowerSkirtingEdges:e.target.checked?JSON.stringify(lower?.exposedSegments.map(s=>s.index)??[]):'[]',
            lowerSkirtingMaterial:String(values.skirtingMaterial??'kdat'),
            lowerSkirtingOrientation:String(values.skirtingOrientation??'vertical'),
            lowerSkirtingColor:String(values.skirtingColor??'Natural / stain-ready'),
            lowerSkirtingStairsEnabled:lattice?false:values.lowerSkirtingStairsEnabled!==false,
            lowerSkirtingGradeConfirmed:false})}/>
          Also enclose the lower deck tier</label>}
      </div>
      </RoomSettingsGroup>
      <RoomSettingsGroup title="Access" icon="door">
        <div className="consultation-cover-pills">
          <button type="button" onClick={()=>addAccess('opening')}>+ Add access opening</button>
          {!lattice&&<button type="button" onClick={()=>addAccess('hinged-gate')}>+ Hinged skirting gate</button>}
        </div>
      {!!openings.length&&<div className="consultation-access-placement">
        <strong className="consultation-small-heading">Access openings & gates — exact location</strong>
        {openings.map((opening,index)=>{
          const edge=deck.edgeSegments.find(e=>e.index===opening.edgeIndex);
          const measuredSide=plan.sides.find(s=>s.edgeIndex===opening.edgeIndex);
          const gradeAt=(station:number)=>measuredSide
            ?measuredSide.startHeightFt+
              (measuredSide.endHeightFt-measuredSide.startHeightFt)*station/measuredSide.lengthFt
            :Math.max(.5,Number(values.deckHeight??5)-.9);
          const maxGateHeight=Math.max(.5,
            Math.min(gradeAt(opening.offset),gradeAt(opening.offset+opening.width))-.18);
          const changeOpening=(data:Partial<SkirtOpening>)=>
            change({skirtingOpenings:JSON.stringify(openings.map((o,i)=>i===index?{...o,...data}:o)),
              skirtingGradeConfirmed:false});
          return <div className="consultation-access-row" key={'access-'+index}>
            <label>Type<select value={opening.kind}
              onChange={e=>changeOpening({kind:e.target.value as SkirtOpening['kind']})}>
              <option value="opening">Uncovered opening</option>
              {opening.kind==='removable'&&<option value="removable">Legacy removable panel — choose replacement</option>}
              {!lattice&&<option value="hinged-gate">Hinged skirting gate</option>}
              {lattice&&opening.kind==='hinged-gate'&&<option value="hinged-gate">Legacy gate — choose open access</option>}
            </select></label>
            <label>Deck side<select value={opening.edgeIndex}
              onChange={e=>changeOpening({edgeIndex:Number(e.target.value),offset:0})}>
              {exposed.filter(edge=>picked.includes(edge.index)).map(edge=>
                <option key={edge.index} value={edge.index}>Side {edge.index+1} · {edge.length.toFixed(1)} ft</option>)}
            </select></label>
            <label>From corner (ft)<input type="number" min={0} step={.25}
              max={Math.max(0,(edge?.length??0)-opening.width)}
              value={opening.offset}
              onChange={e=>changeOpening({offset:Number(e.target.value)})}/></label>
            <label>Opening width (ft)<input type="number" min={1} step={.25}
              max={Math.max(1,(edge?.length??0)-opening.offset)}
              value={opening.width}
              onChange={e=>changeOpening({width:Number(e.target.value)})}/></label>
            {opening.kind==='hinged-gate'&&<label>Gate height (ft)<input type="number"
              min={.5} step={1/12}
              max={maxGateHeight}
              value={opening.heightFt??maxGateHeight}
              onChange={e=>changeOpening({heightFt:Number(e.target.value)})}/></label>}
            <button type="button" className="ghost-btn small-btn"
              onClick={()=>change({skirtingOpenings:JSON.stringify(openings.filter((_,i)=>i!==index))})}>Remove</button>
          </div>;
        })}
        <small className="muted">Offsets are measured from the start corner of the selected deck side. Changes update the cut plan and 3D.</small>
      </div>}
      </RoomSettingsGroup>
      <RoomSettingsGroup title="Measurements" icon="basics">
      <div className="consultation-skirt-summary">
        <span>{plan.sides.length} deck side(s)</span>
        {!lattice&&<span>{stairs.sides.length} stair side panels</span>}
        {!lattice&&<span>{plan.finishStock.length+stairs.finishStock.length} purchased finish boards</span>}
        {!lattice&&<span>{plan.frameStock.length+stairs.frameStock.length} 2×4 support stock</span>}
        {lattice&&<span>Measured lattice panel area; supplier cuts pending</span>}
        <span>{openings.length} access item(s)</span>
      </div>
      {!!plan.issues.length&&<div className="consultation-visual-note" role="status">{plan.issues.join(' · ')}</div>}
      <details className="consultation-subsettings">
        <summary>Measured side elevations, access opening positions & slope/grade verification</summary>
        <div className="consultation-subsettings-content">
          <p className="consultation-visual-note">Required before supplier order: verify grade at each end and whether ground contact, access panels, or drainage change the finish.</p>
          <DeckSkirtingEditor values={values} onValuesChange={onValuesChange}/>
        </div>
      </details>
      </RoomSettingsGroup>
    </RoomSettingsCarousel>}
  </section>;
}
