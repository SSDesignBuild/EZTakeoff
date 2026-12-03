import {privacyGuardGeometryKey} from '../lib/renaissancePrivacyWallGeometry';
import {CoverReceiverControls} from './CoverReceiverControls';
import {StudioRoofPanelControls} from './StudioRoofPanelControls';
import type { ScreenDoorWall } from "../lib/pcaScreenDoorGeometry";
import { OWNER_CALC_BASIS,OWNER_CALC_PANELS,ownerCalcComparison,type OwnerCalcPanelId } from '../lib/renaissanceOwnerEstimate';
import { buildDeckModel } from '../lib/deckModel';
import { planRenaissanceCoverWalls,spanConfigurationKey } from '../lib/renaissanceCoverWallLayout';
import { measuredWallLabels,wallLabel,wallSystem,wallTreatment,wallUprights,wallChairRail,wallOpenView,isSolidEnclosureRoof,hasScreenWalls,hasSunroomWalls,type WallSectionChoice } from '../lib/enclosurePerimeter';
import { screenDoorChoicesForEditing,screenDoorPrivacyConflictWalls,screenDoorSelectionForRun,screenEntriesForRun,screenRunPieces,nextScreenEntryStation } from '../lib/screenWallScope';
import { useEffect, useMemo, useRef, useState } from 'react';
import { railingPhotos, coverPhotos, type PhotoReference } from '../data/consultationPhotos';
import { hasRenaissanceReferenceChart, maxReferenceOverhangFt } from '../lib/renaissanceGuidance';
import { effectivePcaKickPlateIn } from '../lib/pcaScreenDoorGeometry';
import type { ConsultationProject,ScreenWallDoorChoice } from '../lib/consultationProject';
import { changeCoverFinishStyle, coverFinishStyleIssue } from '../lib/consultationFinishDock';
import {
  deckVisualProducts, deckCollections, getDeckVisualProduct,
  selectableRailProducts, getRailVisualProduct, coverVisualProducts, getCoverVisualProduct,
  type RailVisualProduct, type RailInfill,
} from '../data/visualCatalog';

type Values=ConsultationProject['values'];
export function ManufacturerBoardPicker({values,onValues}:{
  values:Values;onValues:(values:Values)=>void;
}){
  const [search,setSearch]=useState('');
  const [collection,setCollection]=useState('All');
  const [broken,setBroken]=useState<Set<string>>(new Set());
  const filtered=useMemo(()=>deckVisualProducts.filter((item)=>
    (collection==='All'||item.collection===collection) &&
    (item.collection+' '+item.color+' '+item.family).toLowerCase().includes(search.toLowerCase())
  ),[search,collection]);
  const current=getDeckVisualProduct(values.deckingMaterial);
  const choose=(value:string)=>onValues({...values,deckingMaterial:value,deckingType:'composite'});
  return <section className="consultation-option-card manufacturer-board-picker">
    <header className="consultation-option-head">
      <div><h4>Deck board finishes · TimberTech and Trex</h4>
        <p className="muted">Choose manufacturer colors. Trex images are linked references; unverified textures use a clearly marked approximate preview.</p>
      </div>
      <input type="search" value={search} placeholder="Filter color / grain" aria-label="Search decking colors"
        onChange={(e)=>setSearch(e.target.value)}/>
    </header>
    <div className="manufacturer-collection-tabs" role="group" aria-label="Filter decking collection">
      {['All',...deckCollections].map((name)=><button type="button" key={name}
        aria-pressed={collection===name} className={collection===name?'selected':''}
        onClick={()=>setCollection(name)}>{name}</button>)}
    </div>
    {!current&&<p className="manufacturer-selection-caution" role="status">
      Current selection: <strong>{String(values.deckingMaterial??'none')}</strong>.
      A manufacturer image is not yet verified for this choice. Select a verified TimberTech board below for textured rendering.
      Existing Admin Takeoff products remain available in Admin mode.
    </p>}
    <div className="manufacturer-board-grid">
      {filtered.map((item)=><button type="button" key={item.id}
        className={'manufacturer-board-card'+(values.deckingMaterial===item.label?' selected':'')}
        aria-pressed={values.deckingMaterial===item.label} onClick={()=>choose(item.label)}>
        <div className="manufacturer-board-image">
          {item.swatch&&!broken.has(item.id)
            ? <img src={item.swatch} alt={item.collection+' '+item.color+' manufacturer decking grain swatch'}
                loading="lazy" referrerPolicy="no-referrer" onError={()=>setBroken((prev)=>new Set([...prev,item.id]))}/>
            : !item.isVerifiedVisual
              ? <div className="manufacturer-image-missing" style={{background:item.approximateColor,color:"#fff",textShadow:"0 1px 3px #000"}}>Approximate color reference</div>
              : <div className="manufacturer-image-missing">Manufacturer photograph unavailable<br/>Check manufacturer color sample</div>}
          {values.deckingMaterial===item.label&&<span className="manufacturer-selected-mark">Selected ✓</span>}
        </div>
        <div className="manufacturer-board-metadata">
          <strong>{item.color}</strong>
          <span>{item.collection} · {item.family==='pvc'?'Advanced PVC':'Composite'}</span>
          <small>{item.isVerifiedVisual?item.grain.replace(/-/g,' ')+' grain':(item.swatch&&!broken.has(item.id)?'Linked manufacturer swatch · approximate 3D':'Reference color · approximate 3D')}</small>
        </div>
      </button>)}
    </div>
    <footer className="manufacturer-source-footer">
      <span>{filtered.length} color records · Photographs are manufacturer references; actual delivered product and lighting vary.</span>
      <a href="https://www.timbertech.com/colors/" target="_blank" rel="noreferrer">TimberTech color guide</a>
      <a href="https://www.trex.com/products/decking/enhance/" target="_blank" rel="noreferrer">Trex Enhance color guide</a>
    </footer>
  </section>;
}
/**
 * An unavailable manufacturer CDN must not leave a blank card indefinitely.
 * Start the deadline only when a lazy photo nears the viewport: starting it
 * on mount would incorrectly time out photos further down long catalogs.
 */
function ProductPhoto({photo,name,fallback}:{photo?:PhotoReference;name:string;fallback:string}){
  const [failed,setFailed]=useState(false);
  const container=useRef<HTMLDivElement>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const loaded=useRef(false);
  const cancelTimeout=()=>{
    if(timer.current!==null){window.clearTimeout(timer.current);timer.current=null;}
  };
  useEffect(()=>{
    setFailed(false);
    loaded.current=false;
    if(!photo?.url)return;
    const beginDeliveryDeadline=()=>{
      if(timer.current!==null||loaded.current)return;
      timer.current=window.setTimeout(()=>{
        timer.current=null;
        if(!loaded.current)setFailed(true);
      },12000);
    };
    let observer:IntersectionObserver|null=null;
    if(container.current&&typeof IntersectionObserver!=='undefined'){
      observer=new IntersectionObserver((entries)=>{
        if(entries.some(entry=>entry.isIntersecting)){beginDeliveryDeadline();observer?.disconnect();}
      },{rootMargin:'250px'});
      observer.observe(container.current);
    }else beginDeliveryDeadline();
    return ()=>{observer?.disconnect();cancelTimeout();};
  },[photo?.url]);
  if(!photo||failed)return <div ref={container} className="manufacturer-photo manufacturer-photo--missing">
    <strong>Manufacturer photograph unavailable</strong>
    <span>View {name} in the manufacturer gallery to verify the finish.</span>
    {fallback&&<small className="photo-source-text">Manufacturer gallery linked in product details</small>}
  </div>;
  return <div ref={container} className="manufacturer-photo">
    <img src={photo.url} loading="lazy" alt={name+' installed project photograph'}
      referrerPolicy="no-referrer"
      onLoad={()=>{loaded.current=true;cancelTimeout();}}
      onError={()=>{cancelTimeout();setFailed(true);}}/>
    <span className="photo-credit">{photo.credit}</span>
    {photo.qualifier&&<span className="photo-qualifier">{photo.qualifier}</span>}
  </div>;
}
export function ManufacturerRailPicker({values,onValues}:{
  values:Values;onValues:(values:Values)=>void;
}){
  const selected=getRailVisualProduct(values.railingVisualId);
  const [filter,setFilter]=useState('All');
  const selectedColor=String(values.railingColor??'black');
  const selectedInfill=String(values.railingInfill??selected.infills[0]) as RailInfill;
  const hasDrinkBoard=selected.geometry.includes('drink');
  const drinkBoardName=String(values.drinkRailMaterial??'match');
  const drinkBoard=getDeckVisualProduct(drinkBoardName==='match'?values.deckingMaterial:drinkBoardName);
  const drinkOptions=deckVisualProducts.filter(board=>board.manufacturer!=='Trex'&&!/^(Terrain|Prime|Reliaboard)/i.test(board.collection));
  const choose=(style:RailVisualProduct)=>{
    const color=style.colors.includes(selectedColor)?selectedColor:style.colors[0];
    const infill=style.infills.includes(selectedInfill)?selectedInfill:style.infills[0];
    const railType=style.family==='metal'?'aluminum':style.family==='wood'?'wood':'vinyl-composite';
    onValues({...values,railingVisualId:style.id,railingType:railType,
      railingSystem:style.takeoffSystem==='timbertech-ire'?'timbertech-ire':'standard',
      railingTopProfile:style.geometry==='ire-modern'?'modern':style.geometry==='ire-drink'?'drink':'classic',
      railingColor:color,railingInfill:infill,
      drinkRail:style.geometry.includes('drink'),
      ...(style.geometry.includes('drink')?{railingPostTermination:'flush-drink',railingPostCap:'none'}:
        values.railingPostTermination==='flush-drink'?{railingPostTermination:'at-top',railingPostCap:'standard'}:{}),
      spindleType:style.geometry==='wood-round-aluminum'?'black-round':style.geometry==='wood-picket'?'wood-pickets':values.spindleType});
  };
  return <section className="consultation-option-card manufacturer-rail-picker">
    <header className="consultation-option-head">
      <div><h4>Railing systems · actual installation photos</h4>
        <p className="muted">Metal · PVC · Composite · Pressure-treated · Vinyl</p>
      </div>
      <div className="manufacturer-collection-tabs" role="group" aria-label="Railing material filters">
        {['All','metal','pvc','composite','vinyl','wood'].map((value)=>
          <button type="button" className={filter===value?'selected':''} key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>
            {value==='All'?'All styles':value.toUpperCase()}</button>)}
      </div>
    </header>
    <div className="manufacturer-rail-grid">
      {selectableRailProducts.filter((style)=>filter==='All'||style.family===filter).map((style)=>{
        const active=selected.id===style.id;
        return <button type="button" className={'manufacturer-rail-card'+(active?' selected':'')} key={style.id}
          aria-pressed={active} onClick={()=>choose(style)}>
          <ProductPhoto photo={railingPhotos[style.id]} name={style.label} fallback={style.sourcePage}/>
          <strong>{style.label}</strong>
          <small>{style.summary}</small>
          <span className="manufacturer-rail-family">{style.family.toUpperCase()} · {style.colors.join(' / ')}</span>
        </button>;
      })}
    </div>
    <div className="manufacturer-selected-rail">
      <strong>{selected.label}</strong>
      {!selectableRailProducts.some(p=>p.id===selected.id)&&<p className="muted">Retired style preserved in this saved project. Select an active style to replace it.</p>}
      <div className="manufacturer-selected-rail-hero">
        <ProductPhoto photo={railingPhotos[selected.id]}
          name={selected.label} fallback={selected.sourcePage}/>
        <p className="muted">Larger manufacturer style reference. Compare actual infill, top profile and posts before confirming.</p>
      </div>
      <div className="manufacturer-rail-config">
        <label>Railing finish
          <select value={selected.colors.includes(selectedColor)?selectedColor:selected.colors[0]}
            onChange={(e)=>onValues({...values,railingColor:e.target.value})}>
            {selected.colors.map((color)=><option key={color} value={color}>{color.replace(/-/g,' ')}</option>)}
          </select></label>
        <label>Infill style
          <select value={selected.infills.includes(selectedInfill)?selectedInfill:selected.infills[0]}
            onChange={(e)=>onValues({...values,railingInfill:e.target.value})}>
            {selected.infills.map((item)=><option key={item} value={item}>{item.replace(/-/g,' ')}</option>)}
          </select></label>
        <label>Railing height
          <select value={String(values.railingHeightIn??'36')} onChange={(e)=>onValues({...values,railingHeightIn:e.target.value})}>
            <option value="36">36 inches</option><option value="42">42 inches</option>
          </select></label>
        {hasDrinkBoard&&<label>Drink rail board color
          <select aria-label="Drink rail board color" value={drinkBoardName}
            onChange={event=>onValues({...values,drinkRail:true,drinkRailMaterial:event.target.value,
              railingPostTermination:'flush-drink',railingPostCap:'none'})}>
            <option value="match">Match deck board color</option>
            {!drinkOptions.some(board=>board.label===drinkBoardName)&&drinkBoardName!=='match'&&
              <option value={drinkBoardName}>{drinkBoardName}</option>}
            {drinkOptions.map(board=><option key={board.id} value={board.label}>
              {board.collection} · {board.color}
            </option>)}
          </select>
          {drinkBoard&&<img src={drinkBoard.swatch} alt={drinkBoard.color+' drink rail board sample'}
            style={{width:120,height:48,objectFit:'cover',borderRadius:4,marginTop:6}}/>}
          <small>Continuous board over the posts, with mitered corners. Select a compatible full-profile, square-shouldered board.</small>
        </label>}
        <label>Stair railing — installed sides
          <select aria-label="Choose whether stairs have the selected railing"
            value={(values.stairRailingLeft!==false && String(values.stairRailingLeft??'true')!=='false'?'L':'')+
              (values.stairRailingRight!==false && String(values.stairRailingRight??'true')!=='false'?'R':'')}
            onChange={e=>onValues({...values,
              stairRailingLeft:e.target.value.includes('L'),
              stairRailingRight:e.target.value.includes('R')})}>
            <option value="LR">Both sides · chosen deck railing</option>
            <option value="L">Left side only</option>
            <option value="R">Right side only</option>
            <option value="">No stair railing · verify code/egress</option>
          </select></label>
        <p className="muted">Stair guardrails use the same selected finish and balusters. The stair editor can independently override the left/right sides of each additional flight. Guardrail requirements must be checked for each project.</p>
      </div>
      {selected.sourcePage&&<a href={selected.sourcePage} target="_blank" rel="noreferrer">Manufacturer specifications</a>}
      {selected.takeoffSystem!=='timbertech-ire'&&<p className="manufacturer-selection-caution">
        Visualization is style-specific. This railing family still needs a manufacturer-specific SKU/kit purchase scheduler;
        the external estimator handoff is flagged until that mapping is verified.
      </p>}
    </div>
  </section>;
}
export function ScreenWallEntryControls({project,runs,bottom,displayWall,onChange}:{
  project:ConsultationProject;runs:ReturnType<typeof planRenaissanceCoverWalls>['screenRuns'];bottom:number;
  displayWall:(id:ScreenDoorWall)=>string;onChange:(changes:Partial<ConsultationProject>)=>void;
}){
  const doorChoices=screenDoorChoicesForEditing(project,runs);
  const updateScreenDoor=(id:ScreenDoorWall,patch:Partial<ScreenWallDoorChoice>)=>{
    const current=screenDoorChoicesForEditing(project,runs);
    const run=runs.find(item=>item.id===id);
    if(!run)return;
    const length=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
    const before=current[id]??{enabled:false,positionInches:length*6,positionPercent:50,
      model:project.coverDoorModel??'A-100',finish:project.coverDoorFinish??'match',
      hinge:project.coverDoorHinge??'left',swing:project.coverDoorSwing??'out',
      pet:project.coverDoorPet??'none',kickPlateIn:project.coverDoorKickPlateIn??8};
    const next:Partial<Record<ScreenDoorWall,ScreenWallDoorChoice>>={...current,[id]:{...before,...patch}};
    const primaryRun=runs.find(item=>next[item.id]?.enabled);
    const primary=primaryRun?next[primaryRun.id]:undefined;
    const primaryLength=primaryRun?Math.hypot(primaryRun.to[0]-primaryRun.from[0],primaryRun.to[1]-primaryRun.from[1]):0;
    const primaryPercent=primary?.positionInches!==undefined&&primaryLength>0
      ?primary.positionInches/(primaryLength*12)*100:primary?.positionPercent??50;
    onChange({coverWallDoors:next,coverDoorEnabled:!!primary,
      ...(primary&&primaryRun?{
        coverDoorSide:primaryRun.id,coverDoorPositionPercent:primaryPercent,
        coverDoorModel:primary.model??'A-100',coverDoorFinish:primary.finish??'match',
        coverDoorHinge:primary.hinge??'left',coverDoorSwing:primary.swing??'out',
        coverDoorPet:primary.pet??'none',coverDoorKickPlateIn:primary.kickPlateIn??8,
      }:{})});
  };
  return <>
          <p className="consultation-visual-note">Choose a single door or French pair on each measured wall. Entry centers follow stair openings where present.</p>
          <div className="consultation-skirting-finish">
            {runs.map(run=>{
              const length=Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]);
              const choice=doorChoices[run.id]??{enabled:false,positionInches:length*6,
                model:project.coverDoorModel??'A-100',finish:project.coverDoorFinish??'match',
                hinge:project.coverDoorHinge??'left',swing:project.coverDoorSwing??'out',
                pet:project.coverDoorPet??'none',kickPlateIn:project.coverDoorKickPlateIn??8};
              const extraEntries=Array.isArray(choice.additionalEntries)?choice.additionalEntries.filter(entry=>entry?.enabled):[];
              const entries=[choice,...extraEntries];
              const selectedDoors=screenEntriesForRun(project,run,runs);
              const planned=screenRunPieces(run,bottom,false,0,selectedDoors);
              const nextStation=nextScreenEntryStation(planned.entries,length);
              return <div key={'screen-entry-'+run.id} className="consultation-skirting-finish" data-wall-id={run.id}>
                <strong>{displayWall(run.id)} · {length.toFixed(2)} ft clear</strong>
                <label className="consultation-checkbox"><input type="checkbox" checked={choice.enabled}
                  onChange={e=>updateScreenDoor(run.id,{enabled:e.target.checked})}/>
                  Include one PCA 3068 entry on this wall
                </label>
                {choice.enabled&&<>
                  {entries.map((choice,entryIndex)=>{
                    const stair=run.stairCentersFt?.[entryIndex];
                    const stationIn=stair!==undefined?stair*12:choice.positionInches??length*(choice.positionPercent??50)*.12;
                    const doorHalfIn=choice.kind==='french'?36:18;
                    const min=doorHalfIn+1.44,max=Math.max(min,length*12-min);
                    const update=(patch:Partial<ScreenWallDoorChoice>)=>entryIndex===0?updateScreenDoor(run.id,patch):
                      updateScreenDoor(run.id,{additionalEntries:extraEntries.map((entry,i)=>i===entryIndex-1?{...entry,...patch}:entry)});
                    return <fieldset key={entryIndex} className="renaissance-door-config"><legend>Entry {entryIndex+1}</legend>
                  {stair!==undefined
                    ?<p className="consultation-visual-note">Entry center follows the measured stair station at {(stair*12).toFixed(1)} in from this wall's start. Review clear-width and column warnings.</p>
                    :<label>Door center from wall start (in)<input type="text" inputMode="decimal"
                      key={stationIn} defaultValue={Number(stationIn.toFixed(2))} disabled={length*12<doorHalfIn*2+4.2}
                      onFocus={e=>e.currentTarget.select()}
                      onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}
                      onBlur={e=>{const raw=e.currentTarget.value.trim(),n=Number(raw);
                        const committed=Math.min(max,Math.max(min,raw!==''&&Number.isFinite(n)?n:stationIn));
                        e.currentTarget.value=String(Number(committed.toFixed(2)));
                        update({positionInches:committed});}}/>
                    </label>}
                  <label>Door type<select value={choice.kind??'single'} onChange={e=>update({kind:e.target.value as 'single'|'french'})}>
                    <option value="single">Single · 36″ × 80″</option><option value="french">French pair · 72″ × 80″</option>
                  </select></label>
                  <label>{choice.kind==='french'?'Leaf style reference':'PCA single-leaf door model'}<select value={choice.model??'A-100'}
                    onChange={e=>update({model:e.target.value as 'A-100'|'A-500',pet:'none'})}>
                    <option value="A-100">Canoe Creek A-100 · 3068</option><option value="A-500">Westmore A-500 · 3068</option>
                  </select></label>
                  <label>Door finish<select value={choice.finish??'match'} onChange={e=>update({finish:e.target.value as NonNullable<ConsultationProject['coverDoorFinish']>})}>
                    {['match','White','Bronze','Black','Sandstone','Clay'].map(color=><option key={color} value={color}>{color==='match'?'Match wall finish':color}</option>)}
                  </select></label>
                  <label>Hinge side<select value={choice.hinge??'left'} onChange={e=>update({hinge:e.target.value as 'left'|'right'})}>
                    <option value="left">Left hand</option><option value="right">Right hand</option>
                  </select></label>
                  <label>Door swing<select value={choice.swing??'out'} onChange={e=>update({swing:e.target.value as 'in'|'out'})}>
                    <option value="out">Outswing</option><option value="in">Inswing</option>
                  </select></label>
                  <label>Integrated PCA pet door<select value={choice.pet??'none'} onChange={e=>update({pet:e.target.value as NonNullable<ConsultationProject['coverDoorPet']>})}>
                    <option value="none">No pet door</option><option value="small">Magnador small · 6″ × 8″ opening</option>
                    {choice.model!=='A-500'&&<><option value="medium">Magnador medium · 11″ × 13″ opening</option><option value="large">Magnador large · 13″ × 20″ opening</option></>}
                  </select></label>
                  {(choice.pet??'none')==='none'?<label>Kick plate height<select value={choice.kickPlateIn??8}
                    onChange={e=>update({kickPlateIn:Number(e.target.value)})}>
                    {[0,8,12,14,24].map(inches=><option value={inches} key={inches}>{inches===0?'No kick plate':inches+'″ kick plate'}</option>)}
                  </select></label>:<p className="consultation-visual-note" role="status">PCA solid kick panel: <strong>{effectivePcaKickPlateIn(choice.pet??'none',choice.kickPlateIn??8)}″ automatically</strong>. The modeled panel exceeds the manufacturer's pet-door frame.</p>}
                  {choice.kind==='french'&&<small>Confirm the French pair, astragal and inactive-leaf hardware with the supplier before ordering.</small>}
                      {entryIndex>0&&<button type="button" className="ghost-btn small-btn" onClick={()=>updateScreenDoor(run.id,{additionalEntries:extraEntries.filter((_,i)=>i!==entryIndex-1)})}>Remove entry {entryIndex+1}</button>}
                    </fieldset>;
                  })}
                  {planned.doorBlocked&&<p role="alert">An entry overlaps another opening or exceeds the wall clearance. Adjust its type or center.</p>}
                  <button type="button" className="ghost-btn small-btn" disabled={nextStation===null||planned.doorBlocked}
                    onClick={()=>{if(nextStation!==null)updateScreenDoor(run.id,{additionalEntries:[...extraEntries,{enabled:true,kind:'single',positionInches:nextStation*12}]});}}>Add another entry</button>
                </>}
              </div>;
            })}
          </div>
  </>;
}
export function ManufacturerCoverPicker({project,onChange,section='cover'}:{
  section?:'cover'|'screen'|'privacy';
  project:ConsultationProject;onChange:(changes:Partial<ConsultationProject>)=>void;
}){
  const selected=getCoverVisualProduct(project.coverFamily);
  const [ownerCalcPanel,setOwnerCalcPanel]=useState<OwnerCalcPanelId>('3-024-1');
  const wallModel=useMemo(()=>buildDeckModel(project.values),[project.values]);
  const wallPlan=useMemo(()=>planRenaissanceCoverWalls(wallModel,project,[0,0],Math.max(.35,Math.min(26,Number(project.values.deckHeight??5)))),[wallModel,project]);
  const wallNames=useMemo(()=>measuredWallLabels(wallModel,wallPlan.rawRuns),[wallModel,wallPlan]);
  const displayWall=(id:ScreenDoorWall)=>wallNames[id]??(id.includes(':bay-')?(wallNames[id.split(':bay-')[0]]??wallLabel(id.split(':bay-')[0] as ScreenDoorWall))+' / bay '+id.split(':bay-')[1]:wallLabel(id));
  const privacyDoorConflicts=screenDoorPrivacyConflictWalls(project,wallPlan.rawRuns);
  const setWall=(id:typeof wallPlan.rawRuns[number]['id'],patch:WallSectionChoice)=>onChange({coverWallSections:{...project.coverWallSections,[id]:{...project.coverWallSections?.[id],...patch}}});

  const referenceCharted=hasRenaissanceReferenceChart(project.coverFamily);
  const maxOverhang=maxReferenceOverhangFt(project.coverFamily);
  // Fresco translucent panels, Aria shade tubes and Solé louvers do not use
  // the insulated-roof panel skins available to Moderno/Contempo/Classico.
  const hasInsulatedPanels=['solid-studio','solid-truss-ends','full-trusses'].includes(selected.family);
  return <section className="consultation-option-card manufacturer-cover-picker">
    {project.coverFamily==='none'&&<><header className="consultation-option-head"><div><h4>Renaissance cover styles · installation gallery</h4>
      <p className="muted">Choose a true manufacturer model. The 3D assembly follows this family and your selected frame profile.</p></div>
    </header>
    <div className="manufacturer-cover-grid">
      {coverVisualProducts.map((item)=><button type="button" key={item.id}
        className={'manufacturer-cover-card'+(project.coverFamily===item.id?' selected':'')}
        aria-pressed={project.coverFamily===item.id}
        disabled={!!coverFinishStyleIssue(project,item.id)}
        title={coverFinishStyleIssue(project,item.id)}
        onClick={()=>{
          const patch=changeCoverFinishStyle(project,item.id);
          if(Object.keys(patch).length)onChange(patch);
        }}>
        {item.id==='none'?<div className="manufacturer-photo manufacturer-photo--missing">
          <strong>Open-air deck</strong><span>No cover or pergola included</span>
        </div>:<ProductPhoto photo={coverPhotos[item.id]} name={item.name+' Renaissance'} fallback={item.sourcePage}/>}

        <strong>{item.name}</strong>
        <small>{coverFinishStyleIssue(project,item.id)??item.description}</small>
      </button>)}
    </div></>}
    {project.coverFamily!=='none'&&<div className="manufacturer-cover-options">
      <div className="consultation-skirting-finish">
        {section==='cover'&&<><label>Renaissance structural frame profile
          <select value={project.coverFraming??'standard'}
            onChange={e=>onChange({coverFraming:e.target.value as 'standard'|'hd'|'wide'|'wide-insert'})}>
            <option value="standard">Standard (SD) · engineered extrusion</option>
            <option value="hd">Heavy Duty (HD) · engineered extrusion</option>
            <option value="wide">Wide (WD) · architectural open span</option>
            <option value="wide-insert">Wide + insert · reinforced visual configuration</option>
          </select></label>
        <label>Cover placement
          <select value={project.coverMount??'wall-attached'}
            onChange={e=>onChange({coverMount:e.target.value as 'wall-attached'|'freestanding'})}>
            <option value="wall-attached">Attached to house / existing structure</option>
            <option value="freestanding">Freestanding · posts front and back</option>
          </select></label>
        {project.coverMount!=='freestanding'&&<CoverReceiverControls project={project} onChange={onChange}/>}
        {['Fresco','Aria'].includes(project.coverFamily)&&
          <label>Projection truss connection to header
            <select value={project.coverTrussMount??'flush'}
              onChange={e=>onChange({coverTrussMount:e.target.value as 'flush'|'raised'})}>
              <option value="flush">Flush truss - truss crown aligned with header</option>
              <option value="raised">Raised truss - 6″ truss sits above header</option>
            </select>
            <small className="consultation-visual-note">
              Separate Renaissance 2025 manufacturer connection assemblies.
              Verify fasteners, anchorage and site-specific engineering before ordering.
            </small>
          </label>}
        {['Fresco','Classico','Aria','Contempo'].includes(project.coverFamily)&&
          <label>Decorative projection truss ends
            <select value={project.coverAccentEnd??(['Classico','Contempo'].includes(project.coverFamily)?'curved':'straight')}
              onChange={e=>onChange({coverAccentEnd:e.target.value as 'straight'|'curved'})}>
              <option value="straight">Straight-cut end</option>
              <option value="curved">{project.coverFamily==='Aria'?'Scalloped truss end':project.coverFamily==='Fresco'?'S-curve truss end':'Curved accent end'}</option>
            </select>
            <small className="consultation-visual-note">End profiles are design visuals; verify approved manufacturer cut style.</small>
          </label>}
        </>}{section==='screen'&&<><label>Enclosure / screen wall system
          <select value={project.coverScreenStyle==='lumino-sunroom'?'none':(project.coverScreenStyle??'none')}
            onChange={e=>onChange({coverScreenStyle:e.target.value as NonNullable<ConsultationProject['coverScreenStyle']>})}>
            <option value="none">No screens · open patio</option>
            <option value="dolce-open-view">Dolce · open-view screened walls</option>
            <option value="dolce-standard">Dolce · standard screened panels</option>

            {['Moderno','Contempo','Classico'].includes(project.coverFamily)&&
              <option value="elite-add-a-room">Elite Add-A-Room · manufacturer-calculated sunroom</option>}
          </select></label>
        {project.coverScreenStyle!=='none'&&project.coverScreenStyle&&<div className="renaissance-screen-options">
          <strong>Enclosure sections · actual deck edges</strong>
          <p className="consultation-visual-note">Choose open, screen or sunroom per wall. Uncovered railing remains. Each unposted screen corner shared by adjoining walls uses two 2 × 2⅞ framing members.</p>
          {wallPlan.issues.map(issue=><p key={issue} className="consultation-visual-note" role="alert">{issue}</p>)}
          <div className="studio-wall-cards" aria-label="Measured wall sections">
            {wallPlan.rawRuns.map(run=><div key={run.id} className="renaissance-screen-options">
              <strong>{displayWall(run.id)} · {Math.hypot(run.to[0]-run.from[0],run.to[1]-run.from[1]).toFixed(2)} ft</strong>
              <label>Wall system<select value={project.coverWallSections?.[run.id]?.system??'inherit'} onChange={e=>setWall(run.id,{system:e.target.value as WallSectionChoice['system']})}>
                <option value="inherit">Use room default</option><option value="open">Leave open</option><option value="screen">Screen room</option>
                {isSolidEnclosureRoof(project)&&<option value="sunroom">Elite sunroom</option>}
              </select></label>
              {wallSystem(project,run.id)==='screen'&&<>
                <label>Kick panel / guard<select value={wallTreatment(project,run.id)} onChange={e=>setWall(run.id,{treatment:e.target.value as WallSectionChoice['treatment']})}>
                  <option value="integrated-kick">24″ kick panel + chair rail</option><option value="integrated-picket">Integrated picket railing</option><option value="screens-only">Screen only</option><option value="inside">Screen inside independent guard</option><option value="outside">Screen outside independent guard</option>
                </select></label>
                <label>Intermediate uprights<input type="number" min={0} max={24} value={wallOpenView(project,run.id)?0:wallUprights(project,run.id)} onChange={e=>setWall(run.id,{uprights:Math.max(0,Math.min(24,Math.round(Number(e.target.value)||0)))})}/></label>
                <button type="button" className="secondary-btn small-btn" onClick={()=>{
                  const copy={...project.coverWallSections};
                  const patch={treatment:wallTreatment(project,run.id),uprights:wallOpenView(project,run.id)?0:wallUprights(project,run.id),chairRail:wallChairRail(project,run.id)??!wallOpenView(project,run.id)};
                  for(const other of [...wallPlan.rawRuns.filter(w=>wallSystem(project,w.id)==='screen'),...wallPlan.screenRuns])copy[other.id]={...copy[other.id],...patch};
                  onChange({coverWallSections:copy});
                }}>Apply this screen style to all screen walls</button>
                <label className="consultation-checkbox"><input type="checkbox" checked={wallChairRail(project,run.id)??!wallOpenView(project,run.id)} disabled={['integrated-kick','integrated-picket'].includes(wallTreatment(project,run.id))} onChange={e=>setWall(run.id,{chairRail:e.target.checked})}/> Intermediate chair rail</label>
              </>}
              {wallSystem(project,run.id)==='sunroom'&&<small>Configure windows, transom, kick and entry in Sunroom details.</small>}
            </div>)}
          </div>
          {wallPlan.screenRuns.filter(w=>w.id.includes(':bay-')).map(run=><div key={run.id} className="consultation-skirting-finish">
            <strong>{displayWall(run.id)} · {run.widthFt.toFixed(2)} ft clear</strong>
            <label>Intermediate uprights <input type="number" min={0} max={24} value={wallOpenView(project,run.id)?0:wallUprights(project,run.id)} onChange={e=>setWall(run.id,{uprights:Number(e.target.value)})}/></label>
            <small>Guard type follows the wall setting above. Select this clear bay in the door controls.</small>
          </div>)}
        </div>}
        </>}{section==='privacy'&&<div className="renaissance-screen-options">
          <strong>Renaissance 2026 shade-tube privacy walls</strong>
          <p className="consultation-visual-note">Choose individual sides. Each privacy wall REPLACES the Dolce screen on that side; no mesh overlap. Manufacturer 2″ shade tubes, 2.1″ receiver channels and spacers use 2″, 4″ or 6″ clear gaps. Structural spans and full stock cuts require review.</p>
          <div className="consultation-skirting-finish">
            {wallPlan.rawRuns.map(({id:side})=>
              <label key={'privacy-gap-'+side}>{displayWall(side)} privacy
                <select value={project.coverPrivacyWallGaps?.[side]??0}
                  onChange={e=>onChange({coverPrivacyWallGaps:{
                    ...project.coverPrivacyWallGaps,[side]:Number(e.target.value) as 0|2|4|6,
                  }})}>
                  <option value={0}>No privacy wall</option>
                  <option value={2}>2″ clear tube gap</option>
                  <option value={4}>4″ clear tube gap</option>
                  <option value={6}>6″ clear tube gap</option>
                </select>
              </label>)}
          </div>
          {wallPlan.rawRuns.filter(w=>(project.coverPrivacyWallGaps?.[w.id]??0)>0).map(w=>{
            const ext=project.coverPrivacyWallExtents?.[w.id]??{};
            const update=(patch:typeof ext)=>onChange({coverPrivacyWallExtents:{...project.coverPrivacyWallExtents,[w.id]:{...ext,...patch}}});
            return <div key={'privacy-extent-'+w.id} className="consultation-skirting-finish" data-wall-id={w.id}>
              <strong>{displayWall(w.id)} panel extent</strong>
              <label>Privacy material<select value={project.coverPrivacyMaterial?.[w.id]??'aluminum'} onChange={e=>onChange({coverPrivacyMaterial:{...project.coverPrivacyMaterial,[w.id]:e.target.value as 'aluminum'|'wood-1x6'}})}><option value="aluminum">Renaissance shade tubes</option><option value="wood-1x6">1 × 6 wood slats</option></select></label>
              <label>Privacy panel mounting<select value={project.coverPrivacyMount?.[w.id]??'center'} onChange={e=>onChange({coverPrivacyMount:{...project.coverPrivacyMount,[w.id]:e.target.value as 'center'|'inside'|'outside'}})}><option value="center">Centered on the measured wall line</option><option value="inside">Inside cover perimeter · 3⅜ in offset</option><option value="outside">Outside cover perimeter · 3⅜ in offset</option></select></label>
              <small>Inside/outside shifts the measured privacy assembly 3⅜ in from the wall line. Confirm receiver, post and anchor clearances with the supplier.</small>
              {project.coverPrivacyMaterial?.[w.id]==='wood-1x6'&&<><label>Support post (review)<select value={project.coverPrivacyWoodPostSize?.[w.id]??'4x4'} onChange={e=>onChange({coverPrivacyWoodPostSize:{...project.coverPrivacyWoodPostSize,[w.id]:e.target.value as '4x4'|'6x6'}})}><option value="4x4">4 × 4</option><option value="6x6">6 × 6</option></select></label><label>Requested max support bay (ft)<input type="number" min={2} max={12} step={.5} value={project.coverPrivacyWoodBayFt?.[w.id]??6} onChange={e=>onChange({coverPrivacyWoodBayFt:{...project.coverPrivacyWoodBayFt,[w.id]:Math.min(12,Math.max(2,Number(e.target.value)))}})}/></label><small>Actual dressed 3/4 × 5-1/2 in slats. Support and connection sizes require review; independent deck guards remain unless a measured transition proposal is recorded.</small></>}
              <label>Start along wall (%) <input type="number" min={0} max={99} value={ext.startPct??0} onChange={e=>update({startPct:Number(e.target.value)})}/></label>
              <label>End along wall (%) <input type="number" min={1} max={100} value={ext.endPct??100} onChange={e=>update({endPct:Number(e.target.value)})}/></label>
              <label>Bottom above deck (ft) <input type="number" min={0} step={.25} value={ext.bottomFt??0} onChange={e=>update({bottomFt:Number(e.target.value)})}/></label>
              <label>Top above deck (ft) <input type="number" min={0} step={.25} placeholder="Roof" value={ext.topFt??''} onChange={e=>update({topFt:e.target.value===''?undefined:Number(e.target.value)})}/></label>
              <button type="button" onClick={()=>update({startPct:0,endPct:100,bottomFt:0,topFt:undefined})}>Full opening</button>
              <small>Partial panels retain independent railing outside the measured panel.</small>
              {project.coverPrivacyMaterial?.[w.id]==='wood-1x6'&&project.coverPrivacyWallGaps?.[w.id]===2&&<><label>Guard transition reference<input value={project.coverPrivacyGuardProposal?.[w.id]?.reference??''} placeholder="Proposed detail / project reference" onChange={e=>onChange({coverPrivacyGuardProposal:{...project.coverPrivacyGuardProposal,[w.id]:{reference:e.target.value,geometryKey:''}}})}/></label><button type="button" className="secondary-btn small-btn" disabled={!project.coverPrivacyGuardProposal?.[w.id]?.reference.trim()} onClick={()=>{const run=wallPlan.wallRuns.find(r=>r.id===w.id);if(!run)return;onChange({coverPrivacyGuardProposal:{...project.coverPrivacyGuardProposal,[w.id]:{reference:project.coverPrivacyGuardProposal![w.id]!.reference,geometryKey:privacyGuardGeometryKey(run,wallPlan.bottomY,2,ext,project.coverPrivacyWoodPostSize?.[w.id],project.coverPrivacyWoodBayFt?.[w.id],Math.max(36,Math.min(42,Number(project.values.railingHeightIn??36))))}}});}}>Record proposed guard transition</button><small>Candidate geometry only. Check load resistance, connections, gaps and final guard requirements before issuing installation or purchasing.</small></>}
            </div>;
          })}
          {privacyDoorConflicts.length>0&&
            <p className="consultation-visual-note" role="alert">
              A saved PCA entry on {privacyDoorConflicts.map(displayWall).join(', ')} is suppressed while privacy replaces that screen wall. Clear the saved entry or remove the privacy panel; no unapproved tube cut is made.
              {privacyDoorConflicts.map(id=><button key={'clear-privacy-door-'+id} type="button" className="secondary-btn small-btn" onClick={()=>{
                if(project.coverWallDoors===undefined){onChange({coverDoorEnabled:false});return;}
                const next={...project.coverWallDoors,[id]:{...project.coverWallDoors[id],enabled:false}};
                onChange({coverWallDoors:next,coverDoorEnabled:Object.values(next).some(choice=>choice?.enabled)});
              }}>Clear PCA entry on {displayWall(id)}</button>)}
            </p>}
        </div>}
        {section==='screen'&&hasSunroomWalls(project)&&<div className="renaissance-screen-options">
          <strong>Elite Add-A-Room · insulated glass windows and Prime entry</strong>
          <p className="consultation-visual-note">The full Elite Sunroom section editor, finishes, doors and per-wall measurements appear below the cover options. This replaces Dolce mesh and uses the original Admin Sunrooms material engine.</p>
        </div>}

        {section==='screen'&&project.coverScreenStyle==='dolce-open-view'&&
          <p className="consultation-visual-note">Open-view has no intermediate vertical mullions. Structural corner posts remain.</p>}
        {section==='screen'&&hasScreenWalls(project)&&<div className="renaissance-screen-options">
          <strong>Per-wall Dolce screen entries</strong>
          <label>Screen / railing arrangement
            <select value={project.coverScreenRailTreatment??'integrated-kick'}
              onChange={e=>onChange({coverScreenRailTreatment:e.target.value as
                NonNullable<ConsultationProject['coverScreenRailTreatment']>})}>
              <option value="integrated-kick">Integrated Dolce kick panel — no overlapping railing</option>
              <option value="integrated-picket">Integrated Dolce pickets — no overlapping railing</option>
              <option value="inside">Screen mounted inside independent deck railing</option>
              <option value="outside">Screen mounted outside independent deck railing</option>
              <option value="screens-only">Full-height screen only — omit perimeter railing</option>
            </select></label>
          <ScreenWallEntryControls project={project} runs={wallPlan.screenRuns} bottom={wallPlan.plan.deckHeightFt} displayWall={displayWall} onChange={onChange}/>
          {['inside','outside'].includes(project.coverScreenRailTreatment??'integrated-kick')&&wallPlan.screenRuns.some(run=>screenDoorSelectionForRun(project,run,wallPlan.screenRuns))&&
            <small className="consultation-visual-note" role="status">Independent screen doors do not remove deck guardrails. Align access with an approved stair opening or separately reviewed railing gate.</small>}
        </div>}

      </div>
      {section==='cover'&&<><div className="consultation-skirting-finish">
        <label>Frame width (ft) · 0 = follow deck
          <input type="number" min={0} max={100} step={.5} value={project.coverWidthFt??0}
            onChange={e=>onChange({coverWidthFt:Number(e.target.value)})}/></label>
        <label>Frame projection (ft) · 0 = follow deck
          <input type="number" min={0} max={80} step={.5} value={project.coverProjectionFt??0}
            onChange={e=>onChange({coverProjectionFt:Number(e.target.value)})}/></label>
        <label>Clear headroom above deck (ft)
          <input type="number" min={7} max={16} step={.25} value={project.coverHeightFt??9}
            onChange={e=>onChange({coverHeightFt:Number(e.target.value)})}/></label>
      </div>
      <p className="consultation-visual-note">Outside roof dimensions including overhangs: {wallPlan.plan.roofWidthFt.toFixed(2)} ft wide × {wallPlan.plan.roofProjectionFt.toFixed(2)} ft projection.</p>
      {hasInsulatedPanels&&<StudioRoofPanelControls project={project} spanFt={wallPlan.plan.gable?wallPlan.plan.roofProjectionFt:wallPlan.plan.roofWidthFt} onChange={onChange}/>}
      <details className="consultation-subsettings">
        <summary>Structural layout options · post placement & roof overhangs</summary>
        <div className="consultation-subsettings-content consultation-skirting-finish">
          {project.coverFamily==='Classico'&&wallPlan.plan.gable===false&&<div className="consultation-visual-note">
            <strong>Supplied Classico calculation · estimating comparison</strong>
            <p>{OWNER_CALC_BASIS.windMph} mph · Non-HVHZ · Exposure B · 10 psf ground snow · Ss .282 · S1 .141 · SDC C · TL 12 · 12-in frost depth. Confirm that the screenshot's configuration and this project's actual loads match; not an approval.</p>
            <label>Compare insulated panel construction<select value={ownerCalcPanel} onChange={e=>setOwnerCalcPanel(e.target.value as OwnerCalcPanelId)}>
              {OWNER_CALC_PANELS.map(p=><option key={p.id} value={p.id}>{p.thicknessIn} in / {p.skinIn.toFixed(3)} skin / {p.foamLb}-lb foam · {p.limitFt} ft</option>)}
            </select></label>
            {(()=>{const c=ownerCalcComparison(wallPlan.plan.frameWidthFt,wallPlan.plan.frameProjectionFt,project.coverFraming??'standard',ownerCalcPanel);if(!c)return null;
             return <><p>{c.variants.map(v=>`${v.profile.toUpperCase()}: ${v.posts} posts (${v.limitFt} ft sample beam limit)`).join(' · ')}</p>
              <p>Selected panel: {c.maxProjectionFt} ft sample span limit. Assuming the frame projection is the unsupported panel run, {c.minimumIntermediateRows?`${c.minimumIntermediateRows} possible interior support row(s); conceptual stations ${c.conceptRowStationsFt.map(n=>n.toFixed(2)+' ft').join(', ')} from rear.`:'No extra row suggested by this span comparison alone.'}</p>
              {c.minimumIntermediateRows>0&&<p>{c.alternativePanels.length?`${c.alternativePanels.length} stronger panel option(s) fit this sample projection; compare before introducing a row.`:'No supplied panel option clears this comparison without further support review.'}</p>}
              <p>Separate Classico truss support limit shown in screenshot: {c.trussLimitFt} ft. {c.trussLengthComparisonExceeds?'Projection exceeds this length if it is the truss span. Confirm direction and support details.':'Confirm the truss span direction and support arrangement separately from the panel span.'}</p>
              <button type="button" disabled={!!project.coverSpanLimits||c.front.posts>18} onClick={()=>onChange({coverPostCount:c.front.posts})}>Preview calculated {c.front.posts}-post front layout</button>
              <small>Comparison only. Panel selection here does not change the physical roof or BOM. The post preview is manual/representative; confirm actual clear spans and overhangs. Interior row capacities, posts, footings and deck load path need separate approved calculations. No unsupported beam or material is added. Enter independently reviewed values below.</small></>;
            })()}
          </div>}
          <strong>Project-specific span schedule</strong>
          <p className="consultation-visual-note">Enter only the applicable engineer/supplier-approved values for this family, profile, projection and site load. These inputs control the support count; they do not independently certify the roof.</p>
          {(()=>{
            const defaults={family:project.coverFamily,variant:project.coverFraming??'standard' as const,projectionFt:wallPlan.plan.frameProjectionFt,configurationKey:spanConfigurationKey(project,wallPlan.plan.frameProjectionFt),maxBeamBayFt:0,maxProjectionFt:0,reference:''};
            const limits=project.coverSpanLimits?.configurationKey===defaults.configurationKey?project.coverSpanLimits:defaults;
            const update=(patch:Partial<typeof defaults>)=>onChange({coverSpanLimits:{...limits,...patch,family:defaults.family,variant:defaults.variant,projectionFt:defaults.projectionFt,configurationKey:defaults.configurationKey}});
            return <><label>Maximum approved beam bay (ft)<input type="number" min={0} step={.1} value={limits.maxBeamBayFt||''} onChange={e=>update({maxBeamBayFt:Number(e.target.value)})}/></label>
              <label>Maximum approved unsupported projection (ft)<input type="number" min={0} step={.1} value={limits.maxProjectionFt||''} onChange={e=>update({maxProjectionFt:Number(e.target.value)})}/></label>
              <label>Schedule / approval reference<input value={limits.reference} onChange={e=>update({reference:e.target.value})} placeholder="Project approval, site loads, revision"/></label>
              <button type="button" onClick={()=>onChange({coverSpanLimits:undefined})}>Clear project span limits</button>
              <small>{wallPlan.plan.postCountPerRow} planned posts per support row. Without matching approved inputs this is a representative preview only. Long projection with an intermediate row requires separate design review.</small></>;
          })()}
          <label>Front support posts (0 = automatic layout)
            <input type="number" min={0} max={18} step={1} value={project.coverPostCount??0}
              onChange={e=>onChange({coverPostCount:Number(e.target.value)})}/></label>
          {hasInsulatedPanels&&<div className="consultation-downspout-settings"><strong>Front gutter downspouts</strong>
            {wallPlan.frontPosts.map((_,index)=>{
              const choices=project.coverDownspoutPosts??(wallPlan.frontPosts.length>1?[0,wallPlan.frontPosts.length-1]:[0]);
              return <label key={index} className="consultation-checkbox"><input type="checkbox" checked={choices.includes(index)} onChange={e=>onChange({coverDownspoutPosts:e.target.checked?[...new Set([...choices,index])]:choices.filter(i=>i!==index)})}/>Post {index+1} of {wallPlan.frontPosts.length} (left to right)</label>;
            })}<small>Routes depend on actual support and fascia clearance; confirm field routing and connections.</small></div>}
          <label>Side roof overhang (ft)
            <input type="number" min={0} max={maxOverhang} step={.25} value={project.coverSideOverhangFt??1}
              onChange={e=>onChange({coverSideOverhangFt:Math.max(0,Math.min(maxOverhang,Number(e.target.value)||0))})}/></label>
          <label>Front roof overhang (ft)
            <input type="number" min={0} max={maxOverhang} step={.25} value={project.coverFrontOverhangFt??1}
              onChange={e=>onChange({coverFrontOverhangFt:Math.max(0,Math.min(maxOverhang,Number(e.target.value)||0))})}/></label>
          {referenceCharted&&<p className="consultation-engineering-note" role="status">
            Florida Engineering estimating charts limit these roof overhangs to 1 ft and show a maximum post height of 15 ft.
            Site-specific wind, exposure, projection, soil/footing and frame approval remain required.
            Previously saved overhangs exceeding 1 ft will be flagged for review.
          </p>}
          <p className="consultation-visual-note">Post count and beam profile affect the visualization. Do not assume fewer posts are allowed without manufacturer's signed span schedule, site wind/snow load and engineering approval.</p>
        </div>
      </details>
      {selected.roofStyles.length>1&&<label>Roof shape
        <select value={project.coverRoofStyle??'studio'}
          onChange={(e)=>onChange({coverRoofStyle:e.target.value as 'studio'|'gable'})}>
          <option value="studio">Studio / lean-to</option><option value="gable">Gable / A-frame</option>
        </select></label>}
      {selected.family==='lattice'&&<label>Shade lattice coverage: {project.coverShadePercent??65}%
        <input type="range" min={40} max={90} step={5} value={project.coverShadePercent??65}
          onChange={(e)=>onChange({coverShadePercent:Number(e.target.value)})}/></label>}
      {selected.family==='louvered'&&<label>Louver opening: {project.coverLouverAngle??12}°
        <input type="range" min={0} max={90} step={5} value={project.coverLouverAngle??12}
          onChange={(e)=>onChange({coverLouverAngle:Number(e.target.value)})}/></label>}
      </>}
    </div>}
    <p className="manufacturer-source-footer">Models now distinguish Standard / Heavy Duty / Wide framing, lean-to / gable, freestanding posts and optional Dolce screens using the supplied Renaissance design drawings. Manufacturer engineering, exact extrusion dimensions, loads and supplier BOM still require an approved project configuration.</p>
  </section>;
}
