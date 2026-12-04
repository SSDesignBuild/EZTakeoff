import {privacyGuardGeometryKey} from '../lib/renaissancePrivacyWallGeometry';
import {CoverReceiverControls} from './CoverReceiverControls';
import {StudioRoofPanelControls} from './StudioRoofPanelControls';
import type { ScreenDoorWall } from "../lib/pcaScreenDoorGeometry";
import { OWNER_CALC_BASIS,OWNER_CALC_PANELS,ownerCalcComparison,type OwnerCalcPanelId } from '../lib/renaissanceOwnerEstimate';
import { buildDeckModel } from '../lib/deckModel';
import { planRenaissanceCoverWalls,spanConfigurationKey } from '../lib/renaissanceCoverWallLayout';
import { measuredWallLabels,wallLabel,wallTreatment } from '../lib/enclosurePerimeter';
import { screenDoorPrivacyConflictWalls,screenDoorSelectionForRun } from '../lib/screenWallScope';
import { StudioScreenRoomEditor } from './StudioScreenRoomEditor';
import { RoomActions, RoomHeader, RoomSettingsCarousel, RoomSettingsGroup, type RoomSaveState } from './RoomConfiguration';
import { useEffect, useMemo, useRef, useState } from 'react';
import { railingPhotos, coverPhotos, type PhotoReference } from '../data/consultationPhotos';
import { hasRenaissanceReferenceChart, maxReferenceOverhangFt } from '../lib/renaissanceGuidance';
import type { ConsultationProject } from '../lib/consultationProject';
import { changeCoverFinishStyle, coverFinishStyleIssue } from '../lib/consultationFinishDock';
import {
  deckVisualProducts, deckCollections, getDeckVisualProduct,
  selectableRailProducts, getRailVisualProduct, coverVisualProducts, getCoverVisualProduct,
  type RailVisualProduct, type RailInfill,
} from '../data/visualCatalog';
import {lowerTierBoardFamily,lowerTierNeedsBoard,lowerTierNeedsRail,
  lowerTierRailType,railProductForType,selectedLowerBoard,selectedLowerRail} from '../lib/lowerTierSelection';

type Values=ConsultationProject['values'];
/** A second product choice appears only when the lower tier actually differs.
 * Matching historical tiers continue to inherit the main selection. */
export function LowerTierBoardPicker({values,onValues}:{values:Values;onValues:(values:Values)=>void}){
  if(!lowerTierNeedsBoard(values))return null;
  const family=lowerTierBoardFamily(values),selected=selectedLowerBoard(values);
  const options=family==='pressure-treated'?['Pressure treated 5/4x6']:
    deckVisualProducts.map(product=>product.label);
  return <section className="consultation-option-card">
    <h4>Lower tier board finish</h4>
    <p className="muted">This tier uses a different decking family. Choose its actual material before pricing or saving client images.</p>
    <label>Lower tier product and color
      <select value={selected??''} onChange={event=>onValues({...values,lowerDeckingMaterial:event.target.value})}>
        <option value="">Select the lower board</option>
        {options.map(label=><option key={label} value={label}>{label}</option>)}
      </select>
    </label>
  </section>;
}
export function LowerTierRailPicker({values,onValues}:{values:Values;onValues:(values:Values)=>void}){
  if(!lowerTierNeedsRail(values))return null;
  const options=railProductForType(lowerTierRailType(values)),selected=selectedLowerRail(values);
  const style=options.find(p=>p.id===values.lowerRailingVisualId)??null;
  return <section className="consultation-option-card">
    <h4>Lower tier railing finish</h4>
    <p className="muted">Select the actual lower rail style, infill and color. The main tier choice is not applied to this different rail type.</p>
    <label>Lower rail product
      <select value={style?.id??''} onChange={event=>{
        const product=options.find(p=>p.id===event.target.value);
        onValues({...values,lowerRailingVisualId:product?.id??'',
          lowerRailingColor:product?.colors[0]??'',lowerRailingInfill:product?.infills[0]??''});
      }}>
        <option value="">Select the lower rail</option>
        {options.map(product=><option key={product.id} value={product.id}>{product.label}</option>)}
      </select>
    </label>
    {style&&<><label>Lower rail color
      <select value={selected?.color??''} onChange={event=>onValues({...values,lowerRailingColor:event.target.value})}>
        {!selected&&<option value="">Select a color</option>}
        {style.colors.map(color=><option key={color} value={color}>{color}</option>)}
      </select>
    </label><label>Lower rail infill
      <select value={selected?.infill??''} onChange={event=>onValues({...values,lowerRailingInfill:event.target.value})}>
        {!selected&&<option value="">Select infill</option>}
        {style.infills.map(infill=><option key={infill} value={infill}>{infill}</option>)}
      </select>
    </label></>}
  </section>;
}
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
  const timer=useRef<number|null>(null);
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
      railingMaxPanelFt:String(Math.min(Number(values.railingMaxPanelFt??8),style.maxPanelFt??6)),
      drinkRail:style.geometry.includes('drink'),
      ...(style.geometry.includes('drink')?{railingPostTermination:'flush-drink',railingPostCap:'none'}:
        values.railingPostTermination==='flush-drink'?{railingPostTermination:'at-top',railingPostCap:'standard'}:{}),
      spindleType:style.family==='wood'?(infill==='round-black'?'black-round':'wood'):values.spindleType});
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
            onChange={(e)=>onValues({...values,railingInfill:e.target.value,
              ...(selected.family==='wood'?{spindleType:e.target.value==='round-black'?'black-round':'wood'}:{})})}>
            {selected.infills.map((item)=><option key={item} value={item}>{item.replace(/-/g,' ')}</option>)}
          </select></label>
        <label>Railing height
          <select value={String(values.railingHeightIn??'36')} onChange={(e)=>onValues({...values,railingHeightIn:e.target.value})}>
            <option value="36">36 inches</option><option value="42">42 inches</option>
          </select></label>
        {selected.family!=='wood'&&<label>Maximum railing panel length
          <select value={String(Math.min(Number(values.railingMaxPanelFt??8),selected.maxPanelFt??6))} onChange={e=>onValues({...values,railingMaxPanelFt:e.target.value})}>
            <option value="6">6 ft panels only</option>{selected.maxPanelFt===8&&<option value="8">Allow 8 ft panels</option>}
          </select><small>{selected.maxPanelFt===8?'6 and 8 ft nominal sections are published for this product.':'8 ft panel stock is not verified for this product.'}</small></label>}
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
        <label className="consultation-checkbox"><input type="checkbox"
          checked={values.graspableHandrailEnabled===true||values.graspableHandrailEnabled==='true'}
          onChange={event=>onValues({...values,graspableHandrailEnabled:event.target.checked})}/>
          Add separate graspable stair handrail</label>
        {(values.graspableHandrailEnabled===true||values.graspableHandrailEnabled==='true')&&<>
          <label>Handrail side<select value={String(values.graspableHandrailSide??'left')}
            onChange={event=>onValues({...values,graspableHandrailSide:event.target.value})}>
            <option value="left">Left side</option><option value="right">Right side</option>
            <option value="both">Both sides</option>
          </select></label>
          <label>Handrail finish<select value={String(values.graspableHandrailColor??'black')}
            onChange={event=>onValues({...values,graspableHandrailColor:event.target.value})}>
            <option value="black">Black</option><option value="white">White</option>
            <option value="bronze">Bronze</option>
          </select></label>
        </>}
        <p className="muted">Confirm the adopted local stair code. Handrail continuity, returns, brackets and anchorage require the selected product detail.</p>
      </div>
      {selected.sourcePage&&<a href={selected.sourcePage} target="_blank" rel="noreferrer">Manufacturer specifications</a>}
      {selected.takeoffSystem!=='timbertech-ire'&&<p className="manufacturer-selection-caution">
        Visualization is style-specific. This railing family still needs a manufacturer-specific SKU/kit purchase scheduler;
        the external estimator handoff is flagged until that mapping is verified.
      </p>}
    </div>
  </section>;
}
export function ManufacturerCoverPicker({project,onChange,section='cover',roomSave}:{
  section?:'cover'|'screen'|'privacy';
  project:ConsultationProject;onChange:(changes:Partial<ConsultationProject>)=>void;
  roomSave?:RoomSaveState;
}){
  const selected=getCoverVisualProduct(project.coverFamily);
  const [ownerCalcPanel,setOwnerCalcPanel]=useState<OwnerCalcPanelId>('3-024-1');
  const wallModel=useMemo(()=>buildDeckModel(project.values),[project.values]);
  const wallPlan=useMemo(()=>planRenaissanceCoverWalls(wallModel,project,[0,0],Math.max(.35,Math.min(26,Number(project.values.deckHeight??5)))),[wallModel,project]);
  const wallNames=useMemo(()=>measuredWallLabels(wallModel,wallPlan.rawRuns),[wallModel,wallPlan]);
  const displayWall=(id:ScreenDoorWall)=>wallNames[id]??(id.includes(':bay-')?(wallNames[id.split(':bay-')[0]]??wallLabel(id.split(':bay-')[0] as ScreenDoorWall))+' / bay '+id.split(':bay-')[1]:wallLabel(id));
  const privacyDoorConflicts=screenDoorPrivacyConflictWalls(project,wallPlan.rawRuns);

  const referenceCharted=hasRenaissanceReferenceChart(project.coverFamily);
  const maxOverhang=maxReferenceOverhangFt(project.coverFamily);
  // Fresco translucent panels, Aria shade tubes and Solé louvers do not use
  // the insulated-roof panel skins available to Moderno/Contempo/Classico.
  const hasInsulatedPanels=['solid-studio','solid-truss-ends','full-trusses'].includes(selected.family);
  if(section==='screen'&&project.coverFamily!=='none'){
    const system=<label>Enclosure / screen wall system
      <select value={project.coverScreenStyle==='lumino-sunroom'?'none':(project.coverScreenStyle??'none')}
        onChange={e=>onChange({coverScreenStyle:e.target.value as NonNullable<ConsultationProject['coverScreenStyle']>})}>
        <option value="none">No screens · open patio</option>
        <option value="dolce-open-view">Dolce · open-view screened walls</option>
        <option value="dolce-standard">Dolce · standard screened panels</option>
        {['Moderno','Contempo','Classico'].includes(project.coverFamily)&&
          <option value="elite-add-a-room">Elite Add-A-Room · manufacturer-calculated sunroom</option>}
      </select></label>;
    if(!project.coverScreenStyle||project.coverScreenStyle==='none')return <section className="room-config room-config--reference">
      <RoomHeader title="Screen rooms" icon="layers" selector={null}/>
      <RoomSettingsCarousel label="Enclosure settings"><RoomSettingsGroup title="System" summary="No screens" wide>{system}</RoomSettingsGroup></RoomSettingsCarousel>
      <RoomActions save={roomSave}/>
    </section>;
    return <StudioScreenRoomEditor project={project} rawRuns={wallPlan.rawRuns} screenRuns={wallPlan.screenRuns}
      bottom={wallPlan.bottomY} displayWall={displayWall} onChange={onChange} roomSave={roomSave}
      projectGroups={<>{system}
        {!!wallPlan.issues.length&&<details className="renaissance-screen-options">
          <summary>Measured wall checks ({wallPlan.issues.length})</summary>
          {wallPlan.issues.map(issue=><p key={issue} className="consultation-visual-note" role="alert">{issue}</p>)}
        </details>}
        {wallPlan.screenRuns.some(run=>['inside','outside'].includes(wallTreatment(project,run.id))&&screenDoorSelectionForRun(project,run,wallPlan.screenRuns))&&
          <p className="consultation-visual-note" role="status">Independent screen doors need an approved stair opening or railing gate.</p>}
      </>}/>;
  }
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
        </>}{section==='privacy'&&<div className="renaissance-screen-options">
          <strong>Privacy walls</strong>
          <p className="consultation-visual-note">Choose individual sides and a material for each measured panel. Privacy replaces the screen on that side. Renaissance shade tubes use the supplied 2″ tube detail; T&C 1×5 aluminum slats and PT wood have distinct appearances. Supplier spans, anchors and stock require review.</p>
          <div className="consultation-skirting-finish">
            {wallPlan.rawRuns.map(({id:side})=>
              <label key={'privacy-gap-'+side}>{displayWall(side)} privacy
                <select value={project.coverPrivacyWallGaps?.[side]??0}
                  onChange={e=>onChange({coverPrivacyWallGaps:{
                    ...project.coverPrivacyWallGaps,[side]:Number(e.target.value) as 0|2|4|6,
                  }})}>
                  <option value={0}>No privacy wall</option>
                  <option value={2}>2″ clear spacing</option>
                  <option value={4}>4″ clear spacing</option>
                  <option value={6}>6″ clear spacing</option>
                </select>
              </label>)}
          </div>
          {wallPlan.rawRuns.filter(w=>(project.coverPrivacyWallGaps?.[w.id]??0)>0).map(w=>{
            const ext=project.coverPrivacyWallExtents?.[w.id]??{};
            const update=(patch:typeof ext)=>onChange({coverPrivacyWallExtents:{...project.coverPrivacyWallExtents,[w.id]:{...ext,...patch}}});
            return <div key={'privacy-extent-'+w.id} className="consultation-skirting-finish" data-wall-id={w.id}>
              <strong>{displayWall(w.id)} panel extent</strong>
              <label>Privacy material<select value={project.coverPrivacyMaterial?.[w.id]??'aluminum'} onChange={e=>onChange({coverPrivacyMaterial:{...project.coverPrivacyMaterial,[w.id]:e.target.value as 'aluminum'|'wood-1x6'|'tc-1x5'}})}><option value="aluminum">Renaissance 2 × 2 shade tubes</option><option value="wood-1x6">PT 1 × 6 wood slats</option><option value="tc-1x5">T&C 1 × 5 aluminum slats</option></select></label>
              {project.coverPrivacyMaterial?.[w.id]==='tc-1x5'&&<small>T&C slat spacing and finish are visual design selections. Confirm the supplier's actual extrusion, support, and attachment detail before ordering.</small>}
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

      </div>
      {section==='cover'&&<><div className="consultation-skirting-finish">
        <label>Frame width (ft) · 0 = follow deck
          <input type="number" min={0} max={100} step={.5} value={project.coverWidthFt??0}
            onChange={e=>onChange({coverWidthFt:Number(e.target.value)})}/></label>
        <label>Frame projection (ft) · 0 = follow deck
          <input type="number" min={0} max={80} step={.5} value={project.coverProjectionFt??0}
            onChange={e=>onChange({coverProjectionFt:Number(e.target.value)})}/></label>
        <details><summary>Extend the frame past the deck</summary>
          {([['Left','coverExtendLeftFt'],['Right','coverExtendRightFt'],['Front','coverExtendFrontFt']] as const).map(([label,key])=><label key={key}>{label} extension (ft)<input type="number" min={0} max={40} step={.25} value={project[key]??0} onChange={e=>onChange({[key]:Math.max(0,Math.min(40,Number(e.target.value)))})}/></label>)}
        </details>
        <label>Clear headroom above deck (ft)
          <input type="number" min={7} max={16} step={.25} value={project.coverHeightFt??9}
            onChange={e=>onChange({coverHeightFt:Number(e.target.value)})}/></label>
      </div>
      <p className="consultation-visual-note">Outside roof dimensions including overhangs: {wallPlan.plan.roofWidthFt.toFixed(2)} ft wide × {wallPlan.plan.roofProjectionFt.toFixed(2)} ft projection.</p>
      {hasInsulatedPanels&&<StudioRoofPanelControls project={project} frame={wallPlan} onChange={onChange}/>}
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
          {(['Left','Right'] as const).map(side=>{
            const key=side==='Left'?'coverLeftOverhangFt':'coverRightOverhangFt';
            return <label key={key}>{side} roof overhang (ft)<input type="number" min={0} max={maxOverhang} step={.25} value={project[key]??project.coverSideOverhangFt??1}
              onChange={e=>onChange({[key]:Math.max(0,Math.min(maxOverhang,Number(e.target.value)))})}/></label>;
          })}
          <label>Front roof overhang (ft)
            <input type="number" min={0} max={maxOverhang} step={.25} value={project.coverFrontOverhangFt??1}
              onChange={e=>onChange({coverFrontOverhangFt:Math.max(0,Math.min(maxOverhang,Number(e.target.value)||0)),coverFlushFront:Number(e.target.value)===0})}/></label>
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
      {section==='cover'&&['Moderno','Contempo','Classico'].includes(project.coverFamily)&&<>
        <label>Roof covering
          <select value={project.coverRoofFinish??'panel'} onChange={e=>onChange({
            coverRoofFinish:e.target.value as 'panel'|'shingles'|'metal',
          })}>
            <option value="panel">Insulated panel finish</option>
            <option value="shingles">Asphalt shingles over insulated panel</option>
            <option value="metal">Metal roofing over insulated panel</option>
          </select>
          <small>Roof covering follows the selected shape. The Studio lean-to is 0.5:12; asphalt shingles require at least 2:12 and remain a visual preview with pricing held at this slope. Confirm overlay loads and fasteners with the supplier and engineer.</small>
        </label>
        {project.coverRoofFinish==='shingles'&&<label>Shingle preview color
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(project.coverShingleColor??'')?project.coverShingleColor:'#4c4b49'}
            onChange={e=>onChange({coverShingleColor:e.target.value})}/>
          <small>Match the approved house shingle sample before ordering.</small>
        </label>}
        {project.coverRoofFinish==='metal'&&<>
          <label>Metal roof appearance<select value={project.coverMetalStyle??'standing-seam'}
            onChange={e=>onChange({coverMetalStyle:e.target.value as 'standing-seam'|'ribbed'})}>
            <option value="standing-seam">Standing seam</option><option value="ribbed">Ribbed panel</option>
          </select></label>
          <label>Metal roof preview color<input type="color"
            value={/^#[0-9a-f]{6}$/i.test(project.coverMetalColor??'')?project.coverMetalColor:'#57595b'}
            onChange={e=>onChange({coverMetalColor:e.target.value})}/></label>
          <small>Metal style and color are design previews until a supplier assembly and installed catalog service are selected.</small>
        </>}
      </>}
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
