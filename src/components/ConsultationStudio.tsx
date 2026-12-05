import {legacyTakeoffKeys} from '../lib/workspaceAccount';
import {photoCanvasForExport} from '../lib/housePhotoCamera';
import {StudioEstimate} from './StudioEstimate';
import {companyConstructionDefaults} from '../lib/companyConstructionDefaults';
import {readConstructionPreferences} from '../lib/constructionPreferences';
import {EstimatorQuoteStart} from './EstimatorQuoteStart';
import {currentCloudUser,type EstimatorQuoteStart as LinkedQuote} from '../lib/consultationCloud';
import {WoodRoofControls} from './WoodRoofControls';
import {planStudioWoodRoof} from '../lib/studioWoodRoof';
import {AddressParcelLookup} from './AddressParcelLookup';
import {ClientPresentation} from './ClientPresentation';
import {PropertySitePlan} from './PropertySitePlan';
import {HouseContextControls} from './HouseContextControls';
import {PrivateDepthContext} from '../lib/houseFacadeRelief';
import {formatSceneHour} from '../lib/solarLighting';
import type {HouseDepth} from '../lib/houseDepth';
import {PhotoHouseBuilder} from './PhotoHouseBuilder';
import { enclosureQuickAction } from '../lib/consultationEnclosureAction';
import { EstimatorLeadPicker } from './EstimatorLeadPicker';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { DeckDesigner } from './DeckDesigner';
import { ConsultationTechnicalSettings } from './ConsultationTechnicalSettings';
import { buildDeckModel, buildLowerTierDeckModel } from '../lib/deckModel';
import { loadConsultations, saveConsultations, makeConsultationProject, updateConsultation,
  type ConsultationProject,
  type PhotoCalibration } from '../lib/consultationProject';
import { saveHousePhoto, readHousePhoto, deleteHousePhoto } from '../lib/consultationPhoto';
import { createEstimateHandoff, parseEstimateResponse, downloadJson } from '../lib/estimatingBridge';
import { StaffLibrary } from './StaffLibrary';
import { ConsultationCloudPanel } from './ConsultationCloudPanel';
import { ConsultationFinishDock } from './ConsultationFinishDock';
import { ConsultationDetailsPanel, type ConsultationDetailSection } from './ConsultationDetailsPanel';
import { openConsultationInTakeoff } from '../lib/consultationTakeoffBridge';
import { changeCoverFinishStyle,finishDockDetailSection,selectStudioWoodRoof } from '../lib/consultationFinishDock';
import { WorkspaceIcon } from './WorkspaceIcon';
import './ConsultationWorkbench.css';
const HouseDepthPreview=lazy(()=>import('./HouseDepthPreview'));

const Live3D=lazy(()=>import('./Consultation3D').then((module)=>({default:module.Consultation3D})));
type Step='photo'|'layout'|'options'|'render';
const STEPS:{id:Step;name:string;hint:string}[]=[
  {id:'photo',name:'Property',hint:'Customer & site reference'},
  {id:'layout',name:'Draw the design',hint:'Shape, stairs & outdoor areas'},
  {id:'options',name:'Choose finishes',hint:'Explore materials in live 3D'},
  {id:'render',name:'Review & export',hint:'Present, drawings & material list'},
];
function savePreview(photoUrl:string|null,calibration:PhotoCalibration){
  const webgl=document.querySelector<HTMLCanvasElement>('.consultation-3d-frame canvas');
  if(!webgl)throw new Error('3D scene is not available.');
  const photoMatched=!!webgl.closest('[data-photo-view="calibrated"]');
  if(photoMatched){photoUrl=null;calibration={scale:1,offsetX:0,offsetY:0,rotationDeg:0};}
  const frame=photoMatched?photoCanvasForExport(webgl):webgl;
  const width=1600,height=photoMatched?Math.round(width*frame.height/frame.width):1000,c=document.createElement('canvas');
  c.width=width;c.height=height;
  const context=c.getContext('2d');if(!context)throw new Error('Canvas export is unavailable.');
  context.fillStyle='#e7edf2';context.fillRect(0,0,width,height);
  return new Promise<void>((resolve,reject)=>{
    const overlay=()=>{
      context.save();
      context.translate(width/2+calibration.offsetX/100*width,height/2+calibration.offsetY/100*height);
      context.rotate(calibration.rotationDeg*Math.PI/180);
      context.scale(calibration.scale,calibration.scale);
      context.drawImage(frame,-width/2,-height/2,width,height);
      context.restore();
      context.fillStyle='rgba(11,22,34,.80)';
      context.fillRect(0,height-56,width,56);
      context.font='22px Arial';context.fillStyle='white';
      context.fillText('S&S DESIGN BUILD  ·  CONCEPT VISUALIZATION  ·  VERIFY DIMENSIONS, MATERIALS AND PERSPECTIVE',25,height-20);
      c.toBlob((blob)=>{
        if(!blob){reject(new Error('Image export failed.'));return;}
        const a=document.createElement('a'),url=URL.createObjectURL(blob);
        a.href=url;a.download='sns-consultation-concept.png';a.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),1000);
        resolve();
      },'image/png');
    };
    if(!photoUrl){overlay();return;}
    const img=new Image();
    img.onload=()=>{
      const factor=Math.max(width/img.width,height/img.height);
      context.drawImage(img,(width-img.width*factor)/2,(height-img.height*factor)/2,img.width*factor,img.height*factor);
      overlay();
    };
    img.onerror=()=>{reject(new Error('Could not include the house photograph.'));};
    img.src=photoUrl;
  });
}
function ConsultationEditor({project,onChange,saveError}:{project:ConsultationProject;onChange:(changes:Partial<ConsultationProject>)=>void;saveError:string}){
  const navigate=useNavigate();
  const [step,setStep]=useState<Step>(()=>{
    const stage=new URLSearchParams(window.location.search).get('stage');
    return STEPS.some(item=>item.id===stage)?stage as Step:'photo';
  });
  const [photoVersion,setPhotoVersion]=useState(0);
  const [photoSource,setPhotoSource]=useState<{url:string;version:number}|null>(null);
  const [savingPhoto,setSavingPhoto]=useState(false);
  const photoUrl=!savingPhoto&&photoSource?.version===photoVersion?photoSource.url:null;
  const latestProject=useRef(project);latestProject.current=project;
  const [privateDepth,setPrivateDepth]=useState<{url:string;field:HouseDepth}|null>(null);
  useEffect(()=>{
    setPrivateDepth(null);
    if(!photoUrl?.startsWith('blob:'))return;
    let active=true;
    import('../lib/houseDepth').then(({readHouseDepth})=>readHouseDepth(project.id,photoUrl)).then(field=>{
      if(active&&field)setPrivateDepth({url:photoUrl,field});
    }).catch(()=>{});
    return ()=>{active=false;};
  },[project.id,photoUrl]);
  const [showSourceDepth,setShowSourceDepth]=useState(false);
  const [photoError,setPhotoError]=useState('');
  const [notice,setNotice]=useState('');
  const [overlay,setOverlay]=useState(false);
  const [timeOfDay,setTimeOfDay]=useState(14);
  const [viewFraction,setViewFraction]=useState(1);
  const [fitRequest,setFitRequest]=useState(0);
  const projectMenuRef=useRef<HTMLDetailsElement>(null);
  const viewMenuRef=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    const closeOutside=(event:PointerEvent)=>{
      if(!(event.target instanceof Node))return;
      for(const menu of [projectMenuRef.current,viewMenuRef.current])
        if(menu?.open&&!menu.contains(event.target))menu.open=false;
    };
    const closeEscape=(event:KeyboardEvent)=>{
      if(event.key!=='Escape')return;
      for(const menu of [projectMenuRef.current,viewMenuRef.current])if(menu?.open){
        menu.open=false;menu.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown',closeOutside);
    document.addEventListener('keydown',closeEscape);
    return ()=>{document.removeEventListener('pointerdown',closeOutside);document.removeEventListener('keydown',closeEscape);};
  },[]);
  const [roomDraft,setRoomDraft]=useState<Partial<ConsultationProject>|null>(null);
  const liveProject=useMemo(()=>roomDraft?{...project,...roomDraft}:project,[project,roomDraft]);
  const saveRoom=()=>{
    if (!roomDraft) return;
    onChange(roomDraft);
    setRoomDraft(null);
  };
  const stageRoom=(patch:Partial<ConsultationProject>)=>setRoomDraft(current=>({...current,...patch}));
  const stageRoomAndFollowSystem=(patch:Partial<ConsultationProject>)=>{
    stageRoom(patch);
    if(patch.coverScreenStyle==='elite-add-a-room')setInspectorSection('sunroom');
    else if(patch.coverScreenStyle==='dolce-standard'||patch.coverScreenStyle==='dolce-open-view')
      setInspectorSection('screen');
    const woodEnclosure=patch.values?.woodEnclosure;
    if(woodEnclosure==='screen'||woodEnclosure==='sunroom')setInspectorSection(woodEnclosure);
  };
  const [requestedSection,setInspectorSection]=useState<ConsultationDetailSection|null>(null);
  const woodRoomOpen=(requestedSection==='screen'||requestedSection==='sunroom')&&liveProject.coverFamily==='none'&&
    (liveProject.values.woodRoofEnabled===true||liveProject.values.woodRoofEnabled==='true');
  const room=liveProject.values.woodEnclosure;
  const inspectorSection=woodRoomOpen&&(room==='screen'||room==='sunroom')?room:requestedSection;
  const activeRoom=inspectorSection==='screen'||inspectorSection==='sunroom';
  const designing=step==='options'||step==='render';
  const [detailsFocusRequest,setDetailsFocusRequest]=useState(0);
  useEffect(()=>{
    if(!inspectorSection||!detailsFocusRequest)return;
    const frame=window.requestAnimationFrame(()=>{
      const panel=document.getElementById('studio-detail-options');
      panel?.focus({preventScroll:true});
    });
    return ()=>window.cancelAnimationFrame(frame);
  },[inspectorSection,detailsFocusRequest]);
  const [layoutMode,setLayoutMode]=useState<'points'|'stairs'|'railing'|'concrete'>('points');
  const [renderBusy,setRenderBusy]=useState(false);
  const [presenting,setPresenting]=useState(false);
  const [viewportHeight,setViewportHeight]=useState(236);
  const [bridgeError,setBridgeError]=useState('');
  const model=useMemo(()=>buildDeckModel(project.values),[project.values]);
  const lowerModel=useMemo(()=>buildLowerTierDeckModel(project.values),[project.values]);
  const woodReview=useMemo(()=>step==='render'?planStudioWoodRoof(project):null,[step,project.values,project.coverFamily]);
  const totalDeckArea=model.area+(lowerModel?.area??0);
  const totalStairs=model.stairCount+(lowerModel?.stairCount??0);
  const handoff=useMemo(()=>createEstimateHandoff(project),[project]);
  useEffect(()=>{
    const resize=()=>setViewportHeight(Math.round((window.innerWidth < 640 ? 198 :
      window.innerWidth < 1100 ? 186 : 290)*viewFraction));
    resize();window.addEventListener('resize',resize);
    return ()=>window.removeEventListener('resize',resize);
  },[viewFraction]);
  useEffect(()=>{
    let alive=true,activeUrl:string|null=null;
    readHousePhoto(project.id).then((blob)=>{
      if(!alive)return;
      if(blob){activeUrl=URL.createObjectURL(blob);setPhotoSource({url:activeUrl,version:photoVersion});}
      else setPhotoSource(null);
    }).catch((error)=>{if(alive)setPhotoError(String(error));});
    return ()=>{alive=false;if(activeUrl)URL.revokeObjectURL(activeUrl);};
  // onPhoto increments photoVersion after the private blob is saved. Watching
  // photoPresent as well can create a second blob URL for the same photo when
  // the parent project update arrives, remounting the in-progress house editor.
  },[project.id,photoVersion]);
  const setClient=(name:keyof ConsultationProject['client'],value:string)=>
    onChange({client:{...project.client,[name]:value}});
  const setValue=(key:string,value:string|number|boolean)=>
    onChange({values:{...project.values,[key]:value}});
  const updateValues=(updater:(current:Record<string,string|number|boolean>)=>Record<string,string|number|boolean>)=>
    onChange({values:updater(project.values)});
  const setCalibration=(name:keyof PhotoCalibration,value:number)=>
    onChange({calibration:{...project.calibration,[name]:value}});
  const onPhoto=async (event:ChangeEvent<HTMLInputElement>)=>{
    const input=event.currentTarget,file=input.files?.[0];if(!file||savingPhoto)return;
    setSavingPhoto(true);setPhotoError('');setNotice('');
    try{
      const saved=await saveHousePhoto(project.id,file);
      onChange({photoPresent:true,values:{...latestProject.current.values,housePhotoFacade:'',housePhotoModel:''}});setPhotoVersion((n)=>n+1);
      setNotice('Photo saved privately on this browser ('+(saved.bytes/1024/1024).toFixed(1)+' MB).');
    }catch(error){setPhotoError(error instanceof Error?error.message:String(error));}
    finally{input.value='';setSavingPhoto(false);}
  };
  const onImport=async(event:ChangeEvent<HTMLInputElement>)=>{
    const file=event.target.files?.[0];if(!file)return;
    setBridgeError('');
    try{
      if(file.size>512*1024)throw new Error('Pricing response must be smaller than 512 KB.');
      const response=parseEstimateResponse(await file.text(),project);
      onChange({estimatingResponse:response});
      setNotice('Estimator pricing imported for this design revision. The saved quote tier is shown first.');
    }catch(error){setBridgeError(error instanceof Error?error.message:String(error));}
    event.target.value='';
  };
  const preview=async()=>{
    setRenderBusy(true);setNotice('');
    try{await savePreview(overlay?photoUrl:null,overlay?project.calibration:{scale:1,offsetX:0,offsetY:0,rotationDeg:0});setNotice('Concept PNG downloaded.');}
    catch(error){setNotice(error instanceof Error?error.message:String(error));}
    finally{setRenderBusy(false);}
  };
  const changeStep=(next:Step)=>{
    saveRoom();setStep(next);window.scrollTo({top:0,behavior:'instant'});
  };
  const openPlans=()=>{
    try{const current=roomDraft?updateConsultation(project,roomDraft):project;saveRoom();navigate(openConsultationInTakeoff(current).href);}
    catch(error){setNotice(error instanceof Error?error.message:'Could not open the Takeoff copy. Keep this design open and try again.');}
  };
  const editLayout=(mode:'points'|'stairs'|'railing'|'concrete')=>{
    setLayoutMode(mode);changeStep('layout');
  };
  const requestDetails=(section:string)=>{
    saveRoom();
    if(section==='wood'){
      const patch=selectStudioWoodRoof(liveProject);
      if(patch.values)onChange(patch);
      setInspectorSection('wood');return;
    }
    if(section==='view-screen'||section==='view-sunroom'){
      setInspectorSection(section==='view-screen'?'screen':'sunroom');
      return;
    }
    if(section==='privacy'){setInspectorSection('privacy');setDetailsFocusRequest(value=>value+1);return;}
    if(section==='notes'){setInspectorSection('notes');return;}
    if(section==='screen'||section==='sunroom'){
      const action=enclosureQuickAction(liveProject,section);
      if(Object.keys(action.patch).length)onChange(action.patch);
      setInspectorSection(section);
      setNotice('');
      setDetailsFocusRequest(value=>value+1);return;
    }
    if(section==='concrete'){editLayout('concrete');return;}
    if(section==='stairs'&&totalStairs===0){editLayout('stairs');return;}
    if(section==='railing'&&model.railingRun+model.stairRailSideCount+
      (lowerModel?.railingRun??0)+(lowerModel?.stairRailSideCount??0)===0){editLayout('railing');return;}
    setInspectorSection(finishDockDetailSection(project,section));
    setDetailsFocusRequest(value=>value+1);
  };
  const stageNav=<nav className="consultation-step-nav workspace-tabs" aria-label="Sales consultation stages">
    {STEPS.map(s=><button type="button" key={s.id} aria-current={step===s.id?'step':undefined}
      className={step===s.id?'active':''} onClick={event=>{
        event.currentTarget.closest('details')?.removeAttribute('open');changeStep(s.id);
      }}>{s.name}</button>)}
  </nav>;
  const projectMenu=<details ref={projectMenuRef} className="studio-project-menu" onKeyDown={event=>{
    if(event.key==='Escape'){
      event.currentTarget.open=false;
      event.currentTarget.querySelector('summary')?.focus();
    }
  }}>
    <summary>Project</summary>
    <div className="workspace-popover">
      <strong>{project.client.name||project.title}</strong>
      {stageNav}
      <button type="button" onClick={openPlans}>Plans &amp; materials</button>
      <button type="button" onClick={()=>{saveRoom();navigate('/consultation');}}>All consultations</button>
    </div>
  </details>;
  return <PrivateDepthContext.Provider value={privateDepth?.url===photoUrl?privateDepth:null}><div className="consultation-studio">
    {!designing&&<><div className="consultation-titlebar">
      <div>
        <h2>{project.client.name?project.client.name+"'s outdoor living design":project.title}</h2>
        <p className="muted">{project.client.address||'Explore your outdoor living design together.'}</p>
      </div>
      <div className="studio-project-meta"><span>{totalDeckArea.toFixed(0)} sq ft deck</span>
        <span>{totalStairs} stair {totalStairs===1?'flight':'flights'}</span>
        <span className={saveError?'studio-save-error':'studio-save-status'} role="status">{saveError?'Save needs attention':'Saved on this device'} · Rev {project.revision}</span>
        <button type="button" className="ghost-btn small-btn" onClick={openPlans}>Plans & materials</button>
      </div>
    </div>{stageNav}</>}
    <div hidden={step!=='photo'&&step!=='layout'}><AddressParcelLookup address={project.client.address} stored={project.values.propertySitePlan} onFound={site=>setValue('propertySitePlan',JSON.stringify(site))}/></div>
    {step==='photo'&&<section className="consultation-panel">
      <div className="consultation-panel-copy"><h3>Client & property</h3>
        <p>Add the customer's details and an optional property photo. You can start drawing at any time.</p></div>
      <div className="consultation-photo-grid">
        <div className="consultation-photo-drop">
          {photoUrl?<img src={photoUrl} alt="Client's house"/>:<div className="consultation-photo-placeholder">
            <span aria-hidden="true">⌂</span><strong>Front or rear of the house</strong>
            <small>Include the left and right corners of the wall.</small>
          </div>}
          <label className="consultation-upload">{savingPhoto?'Saving house photo…':photoUrl?'Replace house photo':'Choose house photo'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onPhoto} disabled={savingPhoto}/>
          </label>
          {!!photoUrl&&<button type="button" className="ghost-btn small-btn" onClick={async()=>{
            await deleteHousePhoto(project.id);onChange({photoPresent:false,values:{...project.values,housePhotoFacade:''}});setPhotoVersion((n)=>n+1);setNotice('Local property photo cleared.');
          }}>Remove saved photo</button>}
          {photoError&&<p role="alert">{photoError}</p>}
        </div>
        <div className="consultation-form">
          <EstimatorLeadPicker key={project.id} linked={!!project.ghlContactId} onSelect={({id,...client})=>onChange({ghlContactId:id,client})}/>
          <label>Customer name<input value={project.client.name} onChange={(e)=>setClient('name',e.target.value)} placeholder="Homeowner's name"/></label>
          <label>Property address<input value={project.client.address} onChange={(e)=>setClient('address',e.target.value)} placeholder="Project location"/></label>

          <div className="consultation-form-two">
            <label>Phone<input value={project.client.phone} onChange={(e)=>setClient('phone',e.target.value)} placeholder="Phone"/></label>
            <label>Email<input type="email" value={project.client.email} onChange={(e)=>setClient('email',e.target.value)} placeholder="Email"/></label>
          </div>
          <label>Initial project scope<select value={project.kind} onChange={(e)=>{
            if(e.target.value===project.kind)return;
            onChange(changeCoverFinishStyle(project,e.target.value==='covered-deck'?'Moderno':'none'));
          }}>
            <option value="deck">Deck / multi-tier deck</option>
            <option value="covered-deck">Deck with a patio cover</option>
          </select></label>
          <p className="studio-field-help">Add screens, a sunroom, concrete areas and lighting as you develop the design. Photos are saved on this device; private cloud sync is available under Save & sync.</p>
        </div>
      </div>
      {photoUrl&&<PhotoHouseBuilder key={photoUrl} projectId={project.id} onDepthReady={field=>setPrivateDepth({url:photoUrl,field})} url={photoUrl} model={model} stored={project.values.housePhotoModel}
       onSave={house=>setValue('housePhotoModel',JSON.stringify(house))} onView={detail=>{
         setOverlay(false);setFitRequest(current=>current+1);changeStep('layout');
         setNotice(detail||'House ready in the design and drawing.');
       }}/>}

      {photoUrl&&<details className="photo-source-depth" onToggle={e=>setShowSourceDepth(e.currentTarget.open)}><summary>Explore original photo depth</summary>{showSourceDepth&&<Suspense fallback={null}><HouseDepthPreview projectId={project.id} photoUrl={photoUrl} onDepthReady={field=>setPrivateDepth({url:photoUrl,field})}/></Suspense>}</details>}
      {!!project.values.housePhotoModel&&<button type="button" className="ghost-btn small-btn" onClick={()=>{
       if(window.confirm('Remove the photo-built house from this design? Your property photo will be kept.')){
        setValue('housePhotoModel','');setPhotoVersion(n=>n+1);
       }
      }}>Remove photo-built house from design</button>}
    </section>}
    {step==='layout'&&<section className="consultation-panel">
      <div className="consultation-panel-copy">
        <h3>Draw the deck together</h3>
        <p>Start with the footprint. Then place stairs, choose railing sides and draw concrete areas. Select a dimension to adjust it.</p>
      </div>
      <div className="consultation-quick-inputs">
        <label>Main deck height above grade (ft)<input type="number" min={.35} max={26} step="any"
          value={String(project.values.deckHeight??8)}
          onChange={e=>setValue('deckHeight',e.target.value)}
          onBlur={e=>setValue('deckHeight',Math.max(.35,Math.min(26,Number(e.target.value)||8)))}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label>
        {(project.values.multiTierEnabled===true||project.values.multiTierEnabled==='true')&&
          <label>Lower deck height above grade (ft)<input type="number" min={.35} max={26} step="any"
            value={String(project.values.lowerDeckHeight??3)}
            onChange={e=>setValue('lowerDeckHeight',e.target.value)}
            onBlur={e=>setValue('lowerDeckHeight',Math.max(.35,Math.min(26,Number(e.target.value)||3)))}
            onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label>}
        <label>Attachment<select value={String(project.values.attachment??'siding')} onChange={(e)=>setValue('attachment',e.target.value)}>
          <option value="siding">Attached to siding / suitable ledger structure</option>
          <option value="brick">Brick / masonry — independent gravity support</option>
          <option value="freestanding">Freestanding</option>
        </select></label>
        <label className="consultation-checkbox"><input type="checkbox" checked={project.values.multiTierEnabled===true}
          onChange={(e)=>setValue('multiTierEnabled',e.target.checked)}/>Add lower deck tier</label>
      </div>
      <DeckDesigner values={project.values} onValuesChange={updateValues} allowSiteConcrete requestedMode={layoutMode}/>
      <fieldset className="consultation-fee-inputs">
        <legend>Existing concrete to remove</legend>
        <p className="studio-field-help">Measure only concrete that the design cannot cover or reuse. Other demolition remains a separate scope.</p>
        <label>Concrete tear-out (sq ft)<input type="number" min="0" step="0.01" value={Number(project.values.tearOutSqFt??0)||0}
          onChange={e=>setValue('tearOutSqFt',Math.max(0,Number(e.target.value)||0))}/></label>
      </fieldset>
      <PropertySitePlan project={project} onChange={onChange}/>
      <HouseContextControls photoUrl={photoUrl} model={model} values={project.values} onChange={values=>onChange({values})}/>
      <ConsultationTechnicalSettings values={project.values} onValuesChange={updateValues}/>
      <p className="consultation-engineering-note">Dimensioned geometry is reused in the 3D scene and material estimator. Structural sizes and foundations require field verification before ordering.</p>
    </section>}
    {designing&&<section className="studio-live-section" aria-label="Live design workbench">
      <div className="studio-workbench">
        <div className="studio-scene-column">
          <div className="studio-preview-stage">
            <Suspense fallback={<div className="consultation-3d-loading">Loading your 3D design…</div>}>
              <Live3D project={liveProject} photoUrl={photoUrl} photoMode={overlay}
                viewportHeight={viewportHeight} timeOfDay={timeOfDay} fitRequest={fitRequest}/>
            </Suspense>
            <div className="studio-scene-time" role="group" aria-label="Scene time and view">
              <label>Time
                <input type="range" min="6" max="22" step="0.5" value={timeOfDay}
                  aria-label="Time of day" onChange={event=>setTimeOfDay(Number(event.target.value))}/>
                <output>{formatSceneHour(timeOfDay)}</output>
              </label>
              {photoUrl&&<button type="button" title="House photo" aria-pressed={overlay}
                onClick={()=>setOverlay(value=>!value)}>{overlay?'Orbit view':'House photo'}</button>}
            </div>
            <div className="studio-preview-tools">
              <details ref={viewMenuRef} className="studio-view-menu">
                <summary className="workspace-icon-button" aria-label="View options"><WorkspaceIcon name="more"/></summary>
                <div className="workspace-popover">
              <button type="button" className="ghost-btn small-btn" onClick={()=>setFitRequest(current=>current+1)}>Fit design</button>
              <label className="studio-view-size">View height<input type="range" min="1" max="2.5" step=".1" value={viewFraction} onChange={event=>setViewFraction(Number(event.target.value))}/></label>
              <button type="button" className="secondary-btn small-btn" disabled={renderBusy} onClick={preview}>
                {renderBusy?'Saving…':'Save image'}</button>
                </div>
              </details>
              {step!=='render'&&<button type="button" className="workspace-icon-button" aria-label="Expand preview"
                onClick={()=>setPresenting(true)}><WorkspaceIcon name="expand"/></button>}
            </div>
          </div>
          <ConsultationFinishDock project={liveProject} onChange={onChange} onRequestDetails={requestDetails}
            projectMenu={projectMenu} onEditLayout={()=>editLayout('points')}
            onShowFinishes={()=>{saveRoom();setInspectorSection(null);}}
            detailSection={inspectorSection}
            details={inspectorSection&&<ConsultationDetailsPanel key={inspectorSection} photoUrl={photoUrl} project={liveProject}
              onChange={activeRoom?stageRoomAndFollowSystem:onChange} roomSave={activeRoom?{dirty:!!roomDraft,save:saveRoom}:undefined}
              section={inspectorSection} onEditLayout={editLayout}/>}/>
        </div>
      </div>
      {overlay&&<div className="consultation-calibration">
        <p className="muted">Align the preliminary 3D perspective by hand. Use the 3D viewport to orbit the design, then move and scale it on the home photograph.</p>
        {([
          ['scale','Design scale',.5,2.8,.05],
          ['offsetX','Move horizontally (%)',-80,80,1],
          ['offsetY','Move vertically (%)',-80,80,1],
          ['rotationDeg','Screen rotation (degrees)',-45,45,1],
        ] as const).map(([key,label,min,max,step])=><label key={key}>{label} <strong>{project.calibration[key]}</strong>
          <input type="range" min={min} max={max} step={step} value={project.calibration[key]}
            onChange={(e)=>setCalibration(key,Number(e.target.value))}/></label>)}
      </div>}
      {step==='render'&&<div className="studio-plan-access">
        <button type="button" className="primary-btn" onClick={()=>setPresenting(true)}>Present design</button>
        <div><h4>Plans, quantities & exports</h4>
          <p>Open this revision in Takeoff to review framing and installation drawings, the concrete site plan and the full material order. Your consultation stays saved.</p></div>
        <button type="button" className="secondary-btn" onClick={openPlans}>Open plans & exports →</button>
      </div>}
      {step==='render'&&<details className="studio-material-review">
        <summary>Current material list · {handoff.materials.length} lines</summary>
        <div className="studio-material-table"><table>
          <thead><tr><th scope="col">Material / selection</th><th scope="col">Group</th><th scope="col" className="quantity">Quantity</th></tr></thead>
          <tbody>{handoff.materials.map((item,index)=><tr key={item.category+'-'+item.name+'-'+index}>
            <td><strong>{item.name}</strong>{item.color&&<small>{item.color}</small>}
              <small>{item.stockRecommendation}</small>{item.notes&&<small>{item.notes}</small>}</td>
            <td>{item.category}</td><td className="quantity">{item.quantity.toLocaleString('en-US',{maximumFractionDigits:2})} {item.unit}</td>
          </tr>)}</tbody>
        </table></div>
      </details>}
      {step==='render'&&(project.values.woodRoofEnabled===true||project.values.woodRoofEnabled==='true')&&
        <details className="studio-material-review">
          <summary>Wood engineering settings</summary>
          <WoodRoofControls values={woodReview?.values??project.values} model={woodReview?.model}
            onValuesChange={updateValues} studio studioView="engineering"/>
          {!!woodReview?.issues.length&&<details><summary>Construction and ordering checks</summary>
            <ul>{woodReview.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>
          </details>}
        </details>}
      {step==='render'&&<><fieldset className="consultation-fee-inputs">
        <legend>Final pricing decisions</legend>
        <p className="studio-field-help">Estimator applies any verified jurisdiction engineering and Montgomery County, Tennessee survey rules. Requested engineering uses the same catalog services and is counted only once per structure.</p>
        <label className="consultation-checkbox"><input type="checkbox" checked={project.values.concretePumping===true||project.values.concretePumping==='true'}
          onChange={e=>setValue('concretePumping',e.target.checked)}/> Concrete pumping needed</label>
        <label className="consultation-checkbox"><input type="checkbox" checked={project.values.requestDeckEngineering===true||project.values.requestDeckEngineering==='true'||Number(project.values.deckEngineeringFee??0)>0}
          onChange={e=>updateValues(old=>({...old,requestDeckEngineering:e.target.checked,deckEngineeringFee:0}))}/> Request deck engineering</label>
        {project.coverFamily!=='none'&&<label className="consultation-checkbox"><input type="checkbox" checked={project.values.requestPatioCoverEngineering===true||project.values.requestPatioCoverEngineering==='true'||Number(project.values.patioCoverEngineeringFee??0)>0}
          onChange={e=>updateValues(old=>({...old,requestPatioCoverEngineering:e.target.checked,patioCoverEngineeringFee:0}))}/> Request patio-cover engineering</label>}
        {project.coverFamily==='none'&&(project.values.woodRoofEnabled===true||project.values.woodRoofEnabled==='true')&&<label className="consultation-checkbox"><input type="checkbox" checked={project.values.requestWoodRoofEngineering===true||project.values.requestWoodRoofEngineering==='true'||Number(project.values.patioCoverEngineeringFee??0)>0}
          onChange={e=>updateValues(old=>({...old,requestWoodRoofEngineering:e.target.checked,patioCoverEngineeringFee:0}))}/> Request wood-roof engineering</label>}
      </fieldset><StudioEstimate project={project} handoff={handoff}/>
      <details className="studio-estimator-exchange">
        <summary>Quote options and files</summary>
        <div className="consultation-handoff"><div>
          <details><summary>Estimate files</summary>
            <button className="secondary-btn" onClick={()=>downloadJson('EZTakeoff-'+project.id+'-revision-'+project.revision+'-estimate-request.json',handoff)}>Export dimensions &amp; options (JSON)</button>
            <label className="consultation-upload">Import pricing file<input type="file" accept=".json,application/json" onChange={onImport}/></label>
            {bridgeError&&<p role="alert">{bridgeError}</p>}
          </details>
        </div></div>
      </details></>}
    </section>}
    {presenting&&<ClientPresentation project={liveProject} photoUrl={photoUrl}
      initialTimeOfDay={timeOfDay} onClose={()=>setPresenting(false)}/>}
    {saveError&&<div className="studio-storage-alert" role="alert">{saveError}</div>}
    {notice&&<div className="consultation-notice" role="status">{notice}</div>}
    {!activeRoom&&<footer className="consultation-footer">
      <button type="button" className="ghost-btn" disabled={step==='photo'} onClick={()=>changeStep(STEPS[Math.max(0,STEPS.findIndex(s=>s.id===step)-1)].id)}>Previous</button>
      <span>{STEPS.findIndex(s=>s.id===step)+1} / 4 · {totalDeckArea.toFixed(1)} sq ft</span>
      {step!=='render'&&<button type="button" className="secondary-btn" onClick={()=>changeStep(STEPS[Math.min(3,STEPS.findIndex(s=>s.id===step)+1)].id)}>Continue →</button>}
    </footer>}
  </div></PrivateDepthContext.Provider>;
}
export function ConsultationStudio(){
  const {projectId,estimatorDesignId}=useParams<{projectId:string;estimatorDesignId:string}>();
  const navigate=useNavigate();
  const location=useLocation();
  const syncPanel=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    const closeOutside=(event:PointerEvent)=>{
      if(event.target instanceof Node&&syncPanel.current?.open&&!syncPanel.current.contains(event.target))
        syncPanel.current.open=false;
    };
    document.addEventListener('pointerdown',closeOutside);
    return ()=>document.removeEventListener('pointerdown',closeOutside);
  },[]);
  const [projects,setProjects]=useState<ConsultationProject[]>(loadConsultations);
  const [recovering,setRecovering]=useState(false),[recovery,setRecovery]=useState('');
  const recoverDevice=async()=>{
    const user=currentCloudUser();
    if(!user||recovering)return;
    setRecovering(true);
    try{
      const {listEstimatorDesigns,mayRecoverUnassignedDrafts}=await import('../lib/consultationCloud');
      const {recoverLegacyPhoto}=await import('../lib/consultationPhoto');
      const recovered:ConsultationProject[]=[];
      const admin=await mayRecoverUnassignedDrafts().catch(()=>false);
      const claimKey='sns-legacy-workspace-recovery-owner';
      if(admin&&currentCloudUser()?.id===user.id&&!localStorage.getItem(claimKey))localStorage.setItem(claimKey,user.id);
      const offlineAdmin=admin&&localStorage.getItem(claimKey)===user.id;
      let takeoffs=0;
      if(offlineAdmin&&currentCloudUser()?.id===user.id){
        for(const name of legacyTakeoffKeys()){
          const scoped=name+':'+user.id,raw=localStorage.getItem(name);
          if(raw&&!localStorage.getItem(scoped)){localStorage.setItem(scoped,raw);takeoffs++;}
        }
      }
      for(const old of loadConsultations(true)){
        if(!/^[0-9a-f-]{36}$/i.test(old.id))continue;
        const [authorized]=await listEstimatorDesigns(old.id);
        if(currentCloudUser()?.id!==user.id)return;
        const unassigned=offlineAdmin&&!old.ghlContactId&&!old.pendingEstimatorQuoteId&&!old.estimatingResponse;
        if(authorized||unassigned){
          await recoverLegacyPhoto(old.id,user.id);
          recovered.push(old);
        }
      }
      if(currentCloudUser()?.id!==user.id)return;
      setProjects(current=>[...current,...recovered.filter(old=>!current.some(p=>p.id===old.id))]);
      setRecovery(recovered.length+' accessible device design'+(recovered.length===1?'':'s')+' recovered.'+(takeoffs?' Takeoffs recovered: '+takeoffs+'.':''));
    }catch{setRecovery('Reconnect to Estimator to recover accessible device designs.');}
    finally{setRecovering(false);}
  };
  const [search,setSearch]=useState('');
  const [saveError,setSaveError]=useState('');
  useEffect(()=>{
    try{saveConsultations(projects);setSaveError('');}
    catch{setSaveError('This browser could not save your latest changes. Keep this page open and use Save & sync or export the design before leaving.');}
  },[projects]);
  useEffect(()=>{
    const panel=syncPanel.current;
    if(location.hash==='#studio-sync'&&panel){
      panel.open=true;
      panel.querySelector('summary')?.focus({preventScroll:true});
      panel.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  },[location.hash,location.key]);
  const project=projects.find((p)=>p.id===projectId);
  const [creating,setCreating]=useState(false);
  const [createError,setCreateError]=useState('');
  const create=async(linkedQuote?:LinkedQuote)=>{
    if(creating)return;
    setCreating(true);setCreateError('');
    const account=currentCloudUser()?.id;
    let defaults;
    try { defaults=await companyConstructionDefaults(); }
    catch { /* Legacy shared settings are optional; device defaults remain available. */ }
    const id=crypto.randomUUID(),draft=makeConsultationProject(id,
      defaults?{...defaults.preferences,...readConstructionPreferences()}:undefined);
    if(linkedQuote){
      if(!account||account!==currentCloudUser()?.id){setCreating(false);return;}
      draft.client=linkedQuote.client;
      draft.ghlContactId=linkedQuote.ghlContactId;
      draft.pendingEstimatorQuoteId=linkedQuote.id;
      draft.title=linkedQuote.client.name||draft.title;
    }
    setProjects(current=>[draft,...current]);
    setCreating(false);
    const linked=linkedQuote?'?quoteId='+encodeURIComponent(linkedQuote.id):'';
    navigate('/consultation/'+id+linked);
  };
  const update=(changes:Partial<ConsultationProject>)=>{
    if(!projectId)return;
    setProjects((current)=>current.map((p)=>p.id===projectId?updateConsultation(p,changes):p));
  };
  const openRemote=(remote:ConsultationProject)=>{
      const prior=projects.find(p=>p.id===remote.id);
      if(prior&&(prior.revision!==remote.revision||prior.updatedAt!==remote.updatedAt)&&
        !window.confirm('Replace the design draft on this device with the saved cloud revision?'))return false;
      // Opening a cloud revision replaces only that matching local record.
      // A photo that was already saved in this browser is kept unchanged.
      setProjects(current=>{
        const prior=current.find(p=>p.id===remote.id);
        return [{...remote,values:{fasciaHouseSide:true,...remote.values},photoPresent:prior?.photoPresent??remote.photoPresent??false},
          ...current.filter(p=>p.id!==remote.id)];
      });
      navigate('/consultation/'+remote.id);
      return true;
  };
  const photoRestored=(id:string)=>{
      setProjects(current=>current.map(p=>p.id===id?
        updateConsultation(p,{photoPresent:true,values:{...p.values,housePhotoFacade:''}}):p));
  };
  const query=search.trim().toLowerCase();
  const matchingProjects=projects.filter(p=>[p.client.name,p.client.address,p.title].some(value=>value?.toLowerCase().includes(query)));
  if(estimatorDesignId)return <div className="consultations-shell">
    <ConsultationCloudPanel key={estimatorDesignId} project={null} estimatorDesignId={estimatorDesignId} onOpen={openRemote} onPhotoRestored={photoRestored}/>
  </div>;
  const quoteStartId=new URLSearchParams(location.search).get('quoteId');
  if(!projectId&&quoteStartId)return <div className="consultations-shell"><EstimatorQuoteStart key={quoteStartId} id={quoteStartId} creating={creating} onCreate={create}/>{createError&&<p role="alert">{createError}</p>}</div>;
  return <div className={'consultations-shell studio-workspace'+(project?' studio-workspace--editing':'')}>
    {!project&&<div className="consultations-banner">
      <h2>Sales Consultation Studio</h2>
      <div className="consultations-banner-actions">
        <button type="button" className="primary-btn small-btn" disabled={creating} onClick={()=>create()}>+ New consultation</button>
      </div>
    </div>}
    {createError&&<p role="alert">{createError}</p>}
    <details className="studio-save-sync" id="studio-sync" ref={syncPanel}>
      <summary>Save & sync <span>Private cloud projects and property photos</span></summary>
      {location.pathname==='/staff/library'&&<StaffLibrary onOpen={openRemote} onPhotoRestored={photoRestored}/>}
      {!project&&(loadConsultations(true).length>0||legacyTakeoffKeys().length>0)&&<div><button type="button" className="ghost-btn" disabled={recovering} onClick={()=>void recoverDevice()}>{recovering?'Recovering…':'Recover earlier designs on this device'}</button>{recovery&&<span role="status">{recovery}</span>}</div>}
      <ConsultationCloudPanel project={project??null} onOpen={openRemote} onPhotoRestored={photoRestored}/>
      {location.pathname!=='/staff/library'&&<div className="studio-sync-recovery"><Link className="ghost-btn small-btn" to="/staff/library#studio-sync">Earlier project recovery</Link></div>}
    </details>
    {project?<ConsultationEditor key={project.id} project={project} onChange={update} saveError={saveError}/>:
      <section className="consultation-list">
        <div className="consultation-list-heading">
          <h3>Saved consultations</h3>
          {projects.length>0&&<input type="search" aria-label="Search consultations" placeholder="Search customer or address" value={search} onChange={(e)=>setSearch(e.target.value)}/>}
        </div>
        {projects.length===0&&<div className="consultation-empty">
          <strong>No consultations created yet</strong>
          <p>Start a new project to upload the house photo, draw a deck, configure products and preview it in 3D.</p>
        </div>}
        {projects.length>0&&matchingProjects.length===0&&<div className="consultation-empty" role="status">
          <strong>No consultations match your search</strong>
          <button type="button" className="ghost-btn" onClick={()=>setSearch('')}>Clear search</button>
        </div>}
        {matchingProjects.map((p)=>
          <button type="button" key={p.id} className="consultation-project-row" onClick={()=>navigate('/consultation/'+p.id)}>
            <strong>{p.client.name||p.title}</strong>
            <span>{p.client.address||'Property address not entered'}</span>
            <small>{p.kind==='covered-deck'?'Covered deck':'Deck'} · Revision {p.revision} · {new Date(p.updatedAt).toLocaleDateString()}</small>
          </button>)}
      </section>}
  </div>;
}
