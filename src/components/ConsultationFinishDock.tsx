import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { DraftNumberInput } from './DraftNumberInput';
import { WorkspaceIcon } from './WorkspaceIcon';
import type { ConsultationProject } from '../lib/consultationProject';
import {
  deckVisualProducts, deckCollections, getDeckVisualProduct, selectableRailProducts,
  coverVisualProducts, getCoverVisualProduct, coverFrameColors, coverRoofColors, coverCeilingFinishes,
  getCoverFinish, getCoverRoofFinish, getCoverCeilingFinish, getCoverCeilingPhoto,
  type CoverFamily, type CoverColor, type CoverRoofColor, type CoverCeilingFinish,
} from '../data/visualCatalog';
import { railingPhotos, coverPhotos } from '../data/consultationPhotos';
import {
  getFinishDockTabs, getBoardFinishState, changeBoardFinish, changeFinishCourseCount, finishDockRailProduct,
  changeRailingFinishStyle, changeCoverFinishStyle, coverFinishStyleIssue, changeSunroomFinish, changePostCapLighting,
  drinkRailBoardProducts, sunroomFinishChoices, railingFinishSwatch, finishDockCategoryTabs, getOverheadAddonFinish,
  type FinishDockCategory, type FinishDockTab, type BoardFinishTarget,
} from '../lib/consultationFinishDock';
import { currentEliteSunroomSettings, type EliteSunroomFinish } from '../lib/eliteSunroomStudio';
import { readSiteConcreteAreas, updateSiteConcreteArea, type SiteConcreteArea } from '../lib/siteConcrete';
import {
  SIKA_CONCRETE_STAMPS, SIKA_CONCRETE_COLORS, SIKA_CONCRETE_BORDERS,
  DEFAULT_CONCRETE_BORDER_WIDTH_IN, resolveConcreteAppearance,
} from '../lib/sikaConcreteCatalog';
import { getLightingOptions, getOverheadAddonAvailability, planLightingAddons } from '../lib/lightingAddons';
import { PATIO_FAN_DIAMETERS_IN, readPatioFanDiameterIn } from '../lib/studioOverheadLayout';
import { getLightingProduct } from '../data/lightingCatalog';
import './ConsultationFinishDock.css';

interface DockChoice {
  id:string;
  label:string;
  detail?:string;
  image?:string;
  color?:string;
  disabled?:boolean;
  reason?:string;
  sourceUrl?:string;
  visual?:'label';
  grain?:boolean;
}
type AddonMode='fans'|'can-lights'|'outlets'|'post'|'post-cap'|'stair'|'deck';
const human=(value:string)=>value.replace(/-/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase());
const boardName=(value:string)=>{
  const board=getDeckVisualProduct(value);
  return board?board.color:value||'Choose a finish';
};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,Number.isFinite(value)?value:min));
const scrollBehavior=():ScrollBehavior=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';

function Chevron({direction}:{direction:'left'|'right'|'down'}){
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"
    className={'finish-dock-chevron finish-dock-chevron--'+direction}>
    <path d="m9 5 7 7-7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}
function ExternalLinkIcon(){
  return <svg className="finish-dock-external-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M8 4H4v12h12v-4M10 3h7v7M9 11l8-8" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}
function ChoicePreview({choice}:{choice:DockChoice}){
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[choice.image]);
  return <span className={'finish-dock-sample'+(choice.visual==='label'?' finish-dock-sample--label':'')}
    style={choice.color?{backgroundColor:choice.color,backgroundImage:choice.grain?'repeating-linear-gradient(7deg, #0000 0px, #00000013 1px, #ffffff0d 2px, #0000 5px), repeating-linear-gradient(1deg, #ffffff10 0px, #0000 3px, #00000016 5px, #0000 9px)':undefined}:undefined}>
    {choice.image&&!failed?<img src={choice.image} alt="" loading="lazy"
      onError={()=>setFailed(true)} referrerPolicy="no-referrer"/>:
      !choice.color&&<span>{choice.visual==='label'?choice.label:
        choice.image?'Reference unavailable':choice.id==='none'?'None':'Reference in details'}</span>}
  </span>;
}
function DockCarousel({choices,selected,onSelect,label}:{
  choices:DockChoice[];selected:string;onSelect:(id:string)=>void;label:string;
}){
  const viewport=useRef<HTMLDivElement>(null);
  const [edges,setEdges]=useState({left:false,right:false});
  const signature=choices.map(choice=>choice.id).join('|');
  const measure=()=>{
    const node=viewport.current;if(!node)return;
    const next={left:node.scrollLeft>2,right:node.scrollLeft+node.clientWidth<node.scrollWidth-2};
    setEdges(previous=>previous.left===next.left&&previous.right===next.right?previous:next);
  };
  useEffect(()=>{
    const node=viewport.current;if(!node)return;
    const centerSelection=()=>{
      const picked=node.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if(picked)node.scrollTo({left:Math.max(0,node.scrollLeft+picked.getBoundingClientRect().left-
        node.getBoundingClientRect().left-(node.clientWidth-picked.offsetWidth)/2),behavior:'auto'});
      else node.scrollTo({left:0,behavior:'auto'});
    };
    centerSelection();measure();
    let measuredWidth=node.clientWidth;
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{
      if(node.clientWidth!==measuredWidth){measuredWidth=node.clientWidth;centerSelection();}
      measure();
    });
    observer?.observe(node);
    return ()=>observer?.disconnect();
  },[signature,selected]);
  const slide=(direction:number)=>{
    const node=viewport.current;if(!node)return;
    node.scrollBy({left:direction*Math.max(220,node.clientWidth*.78),behavior:scrollBehavior()});
  };
  const moveFocus=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const current=buttons.indexOf(document.activeElement as HTMLButtonElement);
    if(current<0)return;
    event.preventDefault();
    const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:
      clamp(current+(event.key==='ArrowLeft'?-1:1),0,buttons.length-1);
    buttons[next]?.focus();
  };
  return <div className="finish-dock-carousel">
    <button type="button" className="finish-dock-arrow" aria-label={'Previous '+label}
      disabled={!edges.left} onClick={()=>slide(-1)}><Chevron direction="left"/></button>
    <div className="finish-dock-options" ref={viewport} onScroll={measure}
      role="group" aria-label={label} onKeyDown={moveFocus}>
      {choices.map(choice=><button type="button" key={choice.id}
        className={'finish-dock-choice'+(selected===choice.id?' is-selected':'')}
        aria-pressed={selected===choice.id} disabled={choice.disabled}
        title={choice.reason??choice.detail??choice.label}
        onClick={()=>{if(choice.id!==selected)onSelect(choice.id);}}>
        <ChoicePreview choice={choice}/>
        {selected===choice.id&&<span className="finish-dock-check" aria-hidden="true">✓</span>}
        <strong>{choice.label}</strong>
        <small>{choice.disabled?choice.reason:choice.detail}</small>
      </button>)}
    </div>
    <button type="button" className="finish-dock-arrow" aria-label={'More '+label}
      disabled={!edges.right} onClick={()=>slide(1)}><Chevron direction="right"/></button>
  </div>;
}
function ModeButtons({items,value,onChange,label}:{
  items:{id:string;label:string}[];value:string;onChange:(value:string)=>void;label:string;
}){
  return <div className="finish-dock-modes" role="group" aria-label={label}>
    {items.map(item=><button type="button" key={item.id} aria-pressed={value===item.id}
      className={value===item.id?'is-active':''} onClick={()=>onChange(item.id)}>{item.label}</button>)}
  </div>;
}

export interface ConsultationFinishDockProps {
  project:ConsultationProject;
  onChange:(patch:Partial<ConsultationProject>)=>void;
  /** Layout-dependent additions open the corresponding existing editor. */
  onRequestDetails?:(section:string)=>void;
  details?:ReactNode;
  detailSection?:string|null;
  onShowFinishes?:()=>void;
  projectMenu?:ReactNode;
  onEditLayout?:()=>void;
}

/** A compact catalog at the bottom of the live 3D workbench. Every selection
 * updates the same saved project values used by drawings and takeoff. */
export function ConsultationFinishDock({project,onChange,onRequestDetails,details,detailSection,onShowFinishes,projectMenu,onEditLayout}:ConsultationFinishDockProps){
  const uid=useId().replace(/:/g,'');
  const [activeId,setActiveId]=useState('deck');
  const [revealed,setRevealed]=useState<FinishDockCategory|null>(null);
  const [menuOpen,setMenuOpen]=useState(false);
  const [collection,setCollection]=useState('All collections');
  const [modes,setModes]=useState<Record<string,string>>({});
  const [areaId,setAreaId]=useState('');
  const [announcement,setAnnouncement]=useState('');
  const tabsRef=useRef<HTMLDivElement>(null);
  const addButton=useRef<HTMLButtonElement>(null);
  const addMenu=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!menuOpen)return;
    const placeMenu=()=>{
      const menu=addMenu.current, anchor=addButton.current;
      if(!menu||!anchor)return;
      const box=anchor.getBoundingClientRect();
      const viewport=window.visualViewport;
      const top=viewport?.offsetTop??0;
      const headerBottom=document.querySelector('.workspace-header')?.getBoundingClientRect().bottom??top;
      const above=box.top-Math.max(top,headerBottom);
      const below=top+(viewport?.height??window.innerHeight)-box.bottom;
      menu.dataset.side=below>=above?'below':'above';
      menu.style.maxHeight=Math.max(0,Math.max(above,below)-16)+'px';
    };
    placeMenu();
    const closeOutside=(event:PointerEvent)=>{
      if(event.target instanceof Node&&!addMenu.current?.contains(event.target)&&!addButton.current?.contains(event.target))setMenuOpen(false);
    };
    document.addEventListener('pointerdown',closeOutside);
    window.addEventListener('scroll',placeMenu,true);
    window.addEventListener('resize',placeMenu);
    window.visualViewport?.addEventListener('resize',placeMenu);
    return ()=>{
      document.removeEventListener('pointerdown',closeOutside);
      window.removeEventListener('scroll',placeMenu,true);
      window.removeEventListener('resize',placeMenu);
      window.visualViewport?.removeEventListener('resize',placeMenu);
    };
  },[menuOpen]);
  const installedTabs=useMemo(()=>getFinishDockTabs(project),[project.values,project.coverFamily,project.coverScreenStyle,project.coverWallSections,project.coverPrivacyWallGaps]);
  const tabs:FinishDockTab[]=revealed&&!installedTabs.some(tab=>tab.category===revealed)
    ?[...installedTabs,...finishDockCategoryTabs(revealed).slice(0,1)]:installedTabs;
  const active=tabs.find(tab=>tab.id===activeId)??tabs[0];
  const lightingPlan=useMemo(()=>active.category==='add-ons'?planLightingAddons(project):null,[active.category,project]);
  const areas=useMemo(()=>readSiteConcreteAreas(project.values.siteConcreteAreas),[project.values.siteConcreteAreas]);
  const area=areas.find(item=>item.id===areaId)??areas[0];
  const concreteIssues=active.category==='concrete'&&area?resolveConcreteAppearance(area).issues:[];
  const mode=modes[active.category]??active.mode??(active.category==='add-ons'?'post':'style');
  const activateTab=(item:FinishDockTab)=>{
    if(item.category==='screen'||item.category==='sunroom'){
      onRequestDetails?.('view-'+item.category);
    }else if(['wood','privacy','skirting','gates','house'].includes(item.category))onRequestDetails?.(item.category);
    else onShowFinishes?.();
    setActiveId(item.id);
    setModes(previous=>({...previous,[item.category]:item.mode??(item.category==='add-ons'?'post':'style')}));
  };
  const setMode=(value:string)=>{
    const direct=tabs.find(item=>item.category===active.category&&item.mode===value);
    if(direct)setActiveId(direct.id);
    setModes(previous=>({...previous,[active.category]:value}));
  };
  const values=project.values;
  const updateValues=(changes:Partial<typeof values>,label:string)=>{
    if(Object.entries(changes).every(([key,value])=>values[key]===value))return;
    onChange({values:{...values,...changes} as typeof values});setAnnouncement(label);
  };
  const updateProject=(patch:Partial<ConsultationProject>,label:string)=>{
    if(Object.entries(patch).every(([key,value])=>project[key as keyof ConsultationProject]===value))return;
    onChange(patch);setAnnouncement(label);
  };
  const openCategory=(category:FinishDockCategory)=>{
    setRevealed(category);activateTab(installedTabs.find(tab=>tab.category===category)??finishDockCategoryTabs(category)[0]);
    setMenuOpen(false);
  };
  useEffect(()=>{
    const node=tabsRef.current;
    if(!node)return;
    const centerTab=(behavior:ScrollBehavior)=>{
      const picked=node.querySelector<HTMLButtonElement>('[aria-selected="true"]');
      if(picked)node.scrollTo({left:Math.max(0,node.scrollLeft+picked.getBoundingClientRect().left-
        node.getBoundingClientRect().left-(node.clientWidth-picked.offsetWidth)/2),behavior});
    };
    centerTab(scrollBehavior());
    let measuredWidth=node.clientWidth;
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{
      if(node.clientWidth!==measuredWidth){measuredWidth=node.clientWidth;centerTab('auto');}
    });
    observer?.observe(node);
    return ()=>observer?.disconnect();
  },[active.id,detailSection]);
  const selectedTab=(item:FinishDockTab)=>details?item.category===detailSection:active.id===item.id;
  const roomView=detailSection==='screen'||detailSection==='sunroom';
  const displayTabs=tabs;
  const tabKeys=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const current=displayTabs.findIndex(tab=>tab.id===document.activeElement?.getAttribute('data-tab-id'));
    const origin=current>=0?current:Math.max(0,displayTabs.findIndex(selectedTab));
    const index=event.key==='Home'?0:event.key==='End'?displayTabs.length-1:
      (origin+(event.key==='ArrowLeft'?-1:1)+displayTabs.length)%displayTabs.length;
    const next=displayTabs[index];
    if(!next)return;
    event.preventDefault();activateTab(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[index]?.focus();
  };
  const requestDetails=(section:string)=>{
    setMenuOpen(false);onRequestDetails?.(section);
    if(['deck','skirting','gates','stairs','railing','cover','privacy','wood','house','screen','sunroom','concrete'].includes(section)){
      const category=section as FinishDockCategory;
      setRevealed(category);
      setActiveId((installedTabs.find(item=>item.category===category)??finishDockCategoryTabs(category)[0]).id);
    }
    if(!onRequestDetails)setAnnouncement('Use the design settings to edit '+section.replace(/-/g,' ')+'.');
  };

  let choices:DockChoice[]=[],selected='',selectedTitle='',selectedDetail='';
  let controls:ReactNode=null,extra:ReactNode=null;
  let selectChoice:(id:string)=>void=()=>{};
  let note='Manufacturer references. Delivered color and grain vary with lighting.';
  const boardTargets:Partial<Record<FinishDockCategory,BoardFinishTarget>>={
    deck:'deck','picture-frame':'picture-frame',breaker:'breaker',stairs:'stairs',
    fascia:'fascia',risers:'risers','drink-rail':'drink-rail',
  };
  const boardTarget=active.category==='stairs'&&mode==='side-fascia'?'stair-fascia':boardTargets[active.category];
  if(boardTarget){
    const state=getBoardFinishState(values,boardTarget,active.course);
    const products=(boardTarget==='drink-rail'?drinkRailBoardProducts:deckVisualProducts)
      .filter(board=>collection==='All collections'||board.collection===collection);
    choices=[...state.matchOptions.map(option=>({id:option.value,label:option.label,
      detail:option.resolved?boardName(option.resolved):'Check the approved stair details',
      image:getDeckVisualProduct(option.resolved)?.swatch,grain:true,
      color:getDeckVisualProduct(option.resolved)?.approximateColor,
      visual:option.value==='open'?'label' as const:undefined,
    })),...products.map(board=>({id:board.label,label:board.color,
      detail:board.collection+' · '+(board.family==='pvc'?'PVC':'Composite')+(board.isVerifiedVisual?'':' · approximate 3D'),
      image:board.swatch,grain:true,color:board.approximateColor,sourceUrl:board.sourcePage,
    }))];
    if(!getDeckVisualProduct(state.value)&&!state.matchOptions.some(option=>option.value===state.value))
      choices.unshift({id:state.value,label:state.value||'Existing selection',detail:'Saved material · reference unavailable'});
    selected=state.value;
    const special=state.matchOptions.find(option=>option.value===selected);
    selectedTitle=special?special.label:boardName(state.resolved);
    selectedDetail=special&&state.resolved?boardName(state.resolved):getDeckVisualProduct(state.resolved)?.collection??state.label;
    selectChoice=id=>{
      const next=changeBoardFinish(values,boardTarget,id,active.course);
      if(next===values)return;
      onChange({values:next});
      setAnnouncement(state.label+' updated to '+(choices.find(choice=>choice.id===id)?.label??id));
    };
    controls=<>
      {active.category==='stairs'&&<ModeButtons value={mode==='side-fascia'?'side-fascia':'style'}
        items={[{id:'style',label:'Treads'},{id:'side-fascia',label:'Side fascia'}]}
        label="Stair finish part" onChange={setMode}/>}
      <label className="finish-dock-select"><span className="finish-dock-sr-only">Decking collection</span>
        <select aria-label="Decking collection" value={collection} onChange={event=>setCollection(event.target.value)}>
          {['All collections',...deckCollections].map(item=><option key={item}>{item}</option>)}
        </select></label>
    </>;
    if(active.category==='picture-frame'||active.category==='breaker')extra=<label className="finish-dock-inline-setting">
      {values.multiTierEnabled===true||String(values.multiTierEnabled)==='true'?'Main courses':'Courses'} <select aria-label={active.category==='picture-frame'?'Picture frame course count':'Breaker board course count'}
        value={Number(values[active.category==='picture-frame'?'pictureFrameCount':'breakerBoardCount']??0)}
        onChange={event=>{
          const count=Number(event.target.value);
          const next=changeFinishCourseCount(values,active.category as 'picture-frame'|'breaker',count);
          if(next===values)return;
          onChange({values:next});
          setAnnouncement((active.category==='picture-frame'?'Picture frame':'Breaker board')+' courses: '+count);
        }}>{[0,1,2,3].map(count=><option key={count} value={count}>{count===0?'None':count}</option>)}</select>
    </label>;
    if(active.category==='drink-rail'){
      note=state.unavailableReason??'Compatible full-profile, square-shouldered boards for the drink rail.';
      if(state.unavailableReason){
        choices=choices.map(choice=>({...choice,disabled:true,reason:'Preview unavailable for this railing'}));
        extra=<button type="button" className="finish-dock-text-button" onClick={()=>openCategory('railing')}>
          Choose railing style
        </button>;
      }
    }
  }else if(active.category==='railing'){
    const rail=finishDockRailProduct(values);
    if((values.drinkRail===true||values.drinkRail==='true')&&!rail.geometry.includes('drink'))
      note='Your saved drink rail is kept. Choose a Drink Rail style to edit its board finish.';
    const railMode=['color','infill'].includes(mode)||mode==='drink'&&rail.geometry.includes('drink')?mode:'style';
    controls=<ModeButtons value={railMode} onChange={setMode} label="Railing selection"
      items={[{id:'style',label:'Style'},{id:'color',label:'Color'},{id:'infill',label:'Infill'},
        ...(rail.geometry.includes('drink')?[{id:'drink',label:'Drink rail board'}]:[])]}/>;
    if(railMode==='style'){
      choices=(selectableRailProducts.some(p=>p.id===rail.id)?selectableRailProducts:[rail,...selectableRailProducts]).map(item=>({id:item.id,label:item.label,detail:human(item.family),
        disabled:!selectableRailProducts.some(p=>p.id===item.id),reason:!selectableRailProducts.some(p=>p.id===item.id)?'Retired · saved design only; choose an active style to replace.':undefined,
        image:railingPhotos[item.id]?.url,sourceUrl:item.sourcePage}));
      selected=rail.id;selectedTitle=rail.label;selectedDetail=human(String(values.railingColor??rail.colors[0]));
      selectChoice=id=>{
        const next=changeRailingFinishStyle(values,id);if(next===values)return;
        onChange({values:next});setAnnouncement('Railing style updated');
      };
    }else if(railMode==='color'){
      choices=rail.colors.map(color=>({id:color,label:human(color),color:railingFinishSwatch(color)}));
      selected=String(values.railingColor??rail.colors[0]);selectedTitle=human(selected);selectedDetail=rail.label;
      selectChoice=id=>updateValues({railingColor:id},'Railing finish updated to '+human(id));
    }else if(railMode==='infill'){
      choices=rail.infills.map(infill=>({id:infill,label:human(infill),visual:'label'}));
      selected=String(values.railingInfill??rail.infills[0]);selectedTitle=human(selected);selectedDetail=rail.label;
      selectChoice=id=>updateValues({railingInfill:id,
        ...(rail.family==='wood'?{spindleType:id==='round-black'?'black-round':'wood'}:{})},
        'Railing infill updated to '+human(id));
    }else{
      const board=getBoardFinishState(values,'drink-rail');
      choices=[...board.matchOptions.map(item=>({id:item.value,label:item.label,
        detail:boardName(item.resolved),image:getDeckVisualProduct(item.resolved)?.swatch,grain:true})),
        ...drinkRailBoardProducts.map(item=>({id:item.label,label:item.color,
          detail:item.collection,image:item.swatch,grain:true,sourceUrl:item.sourcePage}))];
      selected=board.value;selectedTitle=board.value==='match'?'Match deck board':boardName(board.resolved);
      selectedDetail='Compatible full-profile, square-shouldered board';
      selectChoice=id=>{const next=changeBoardFinish(values,'drink-rail',id);if(next!==values)onChange({values:next});};
    }
    extra=<>
      <label className="finish-dock-inline-setting">Height <select aria-label="Railing height"
        value={String(values.railingHeightIn??36)} onChange={event=>updateValues({railingHeightIn:event.target.value},'Railing height updated')}>
        <option value="36">36″</option><option value="42">42″</option></select></label>
      {rail.family!=='wood'&&<label className="finish-dock-inline-setting">Max panel <select aria-label="Maximum railing panel length"
        value={String(Math.min(Number(values.railingMaxPanelFt??8),rail.maxPanelFt??6))}
        onChange={event=>updateValues({railingMaxPanelFt:event.target.value},'Railing panel limit updated')}>
        <option value="6">6 ft</option>{rail.maxPanelFt===8&&<option value="8">8 ft</option>}
      </select></label>}
      <label className="finish-dock-inline-setting">Graspable stair handrail <input type="checkbox"
        checked={values.graspableHandrailEnabled===true||values.graspableHandrailEnabled==='true'}
        onChange={event=>updateValues({graspableHandrailEnabled:event.target.checked},'Stair handrail updated')}/></label>
      {(values.graspableHandrailEnabled===true||values.graspableHandrailEnabled==='true')&&<>
        <label className="finish-dock-inline-setting">Side <select aria-label="Graspable handrail side"
          value={String(values.graspableHandrailSide??'left')}
          onChange={event=>updateValues({graspableHandrailSide:event.target.value},'Stair handrail side updated')}>
          <option value="left">Left</option><option value="right">Right</option><option value="both">Both</option>
        </select></label>
        <label className="finish-dock-inline-setting">Handrail color <select aria-label="Graspable handrail color"
          value={String(values.graspableHandrailColor??'black')}
          onChange={event=>updateValues({graspableHandrailColor:event.target.value},'Stair handrail color updated')}>
          <option value="black">Black</option><option value="white">White</option><option value="bronze">Bronze</option>
        </select></label>
      </>}
    </>;
  }else if(active.category==='cover'){
    const cover=getCoverVisualProduct(project.coverFamily);
    const solid=project.coverFamily!=='none'&&['solid-studio','solid-truss-ends','full-trusses'].includes(cover.family);
    const coverModes=[{id:'style',label:'Style'},...(project.coverFamily==='none'?[]:[{id:'color',label:'Frame color'}]),
      ...(solid&&(project.coverRoofFinish??'panel')==='panel'?[{id:'roof',label:'Roof color'}]:[]),
      ...(solid?[{id:'ceiling',label:'Ceiling'}]:[])];
    const coverMode=coverModes.some(item=>item.id===mode)?mode:'style';
    controls=<ModeButtons items={coverModes} value={coverMode} onChange={setMode} label="Patio cover selection"/>;
    if(coverMode==='style'){
      choices=coverVisualProducts.map(item=>({id:item.id,label:item.name,
        detail:item.id==='none'?'Open-air deck':'Renaissance',image:coverPhotos[item.id]?.url,
        visual:item.id==='none'?'label':undefined,sourceUrl:item.sourcePage,
        disabled:!!coverFinishStyleIssue(project,item.id),reason:coverFinishStyleIssue(project,item.id)}));
      selected=project.coverFamily;selectedTitle=cover.name;selectedDetail='Renaissance patio covers';
      selectChoice=id=>updateProject(changeCoverFinishStyle(project,id as CoverFamily),'Patio cover updated to '+id);
    }else if(coverMode==='color'){
      choices=coverFrameColors.map(color=>({id:color,label:color,color:getCoverFinish(color)}));
      selected=project.coverColor;selectedTitle=selected;selectedDetail=cover.name+' · frame';
      selectChoice=id=>updateProject({coverColor:id as CoverColor},'Patio cover frame updated to '+id);
    }else if(coverMode==='roof'){
      choices=coverRoofColors.map(color=>({id:color,label:color,color:getCoverRoofFinish(color)}));
      selected=project.coverRoofColor??'White';selectedTitle=selected;selectedDetail='Exterior roof panels';
      selectChoice=id=>updateProject({coverRoofColor:id as CoverRoofColor},'Roof panel finish updated to '+id);
    }else{
      choices=coverCeilingFinishes.map(color=>({id:color,label:color,
        detail:getCoverCeilingPhoto(color)?'S&S finish photo · approximate color':undefined,
        image:getCoverCeilingPhoto(color),color:getCoverCeilingFinish(color)}));
      selected=project.coverCeilingFinish??'White';selectedTitle=selected;selectedDetail='Ceiling / underside';
      selectChoice=id=>updateProject({coverCeilingFinish:id as CoverCeilingFinish},'Ceiling finish updated to '+id);
    }
  }else if(active.category==='screen'){
    choices=[{id:'match',label:'Match patio cover',detail:project.coverColor,color:getCoverFinish(project.coverColor)},
      ...coverFrameColors.map(color=>({id:color,label:color,color:getCoverFinish(color)}))];
    selected=project.coverScreenColor??'match';selectedTitle=selected==='match'?'Match patio cover':selected;
    selectedDetail='Dolce screen framing & kick panels';
    selectChoice=id=>updateProject({coverScreenColor:id as 'match'|CoverColor},'Screen room finish updated');
  }else if(active.category==='sunroom'){
    const sunroom=currentEliteSunroomSettings(project);
    const same=sunroom.framingColor===sunroom.panelColor&&sunroom.framingColor===sunroom.windowColor;
    choices=sunroomFinishChoices.map(color=>({id:color.id,label:color.label,color:color.color}));
    selected=same?sunroom.framingColor:'';selectedTitle=same?human(selected):'Mixed finishes';
    selectedDetail='Elite frame, panels & windows';
    selectChoice=id=>updateProject(changeSunroomFinish(project,id as EliteSunroomFinish),'Sunroom finishes updated to '+human(id));
    note='Change individual frame, panel and window finishes in sunroom details.';
  }else if(active.category==='concrete'&&area){
    const concreteMode=['color','border','border-color'].includes(mode)?mode:'style';
    controls=<>
      <label className="finish-dock-select"><span className="finish-dock-sr-only">Concrete area</span>
        <select aria-label="Concrete area" value={area.id} onChange={event=>setAreaId(event.target.value)}>
          {areas.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <ModeButtons value={concreteMode} onChange={setMode} label="Concrete finish selection"
        items={[{id:'style',label:'Style'},{id:'color',label:'Color'},{id:'border',label:'Border'},{id:'border-color',label:'Border color'}]}/>
    </>;
    const catalog=concreteMode==='style'?SIKA_CONCRETE_STAMPS:concreteMode==='border'?SIKA_CONCRETE_BORDERS:SIKA_CONCRETE_COLORS;
    choices=catalog.map(item=>({id:item.id,label:item.name,detail:item.description,
      image:'imageUrl' in item?item.imageUrl:undefined,color:'swatch' in item?item.swatch:undefined,
      sourceUrl:item.sourceUrl,visual:['none','plain'].includes(item.id)?'label':undefined}));
    const changeArea=(patch:Partial<SiteConcreteArea>,label:string)=>updateValues({
      siteConcreteAreas:updateSiteConcreteArea(values.siteConcreteAreas,area.id,patch),
    },area.name+' '+label);
    if(concreteMode==='style'){
      selected=area.stampId??'plain';selectChoice=id=>changeArea({stampId:id},'style updated');
    }else if(concreteMode==='color'){
      selected=area.colorId??'natural';selectChoice=id=>changeArea({colorId:id},'color updated');
    }else if(concreteMode==='border'){
      selected=area.borderStampId??'none';
      selectChoice=id=>{
        const option=SIKA_CONCRETE_BORDERS.find(item=>item.id===id);
        changeArea({borderStampId:id,borderWidthIn:id==='none'?0:
          Number(area.borderWidthIn)>0?area.borderWidthIn:option?.defaultWidthIn??DEFAULT_CONCRETE_BORDER_WIDTH_IN},'border updated');
      };
    }else{
      const matching=SIKA_CONCRETE_COLORS.find(item=>item.id===(area.colorId??'natural'));
      choices.unshift({id:'match',label:'Match concrete color',detail:matching?.name,color:matching?.swatch});
      selected=area.borderColorId??'match';selectChoice=id=>changeArea({borderColorId:id},'border color updated');
    }
    selectedTitle=choices.find(choice=>choice.id===selected)?.label??selected;selectedDetail=area.name;
    if(area.borderStampId&&area.borderStampId!=='none')extra=<label className="finish-dock-inline-setting">
      Border width <input type="number" min={1} max={72} step={1} aria-label="Concrete border width in inches"
        value={area.borderWidthIn??DEFAULT_CONCRETE_BORDER_WIDTH_IN}
        onChange={event=>changeArea({borderWidthIn:clamp(Number(event.target.value),1,72)},'border width updated')}/> in
    </label>;
    note='Sika manufacturer references. Pattern and color preview is approximate; verify a physical sample.';
  }else if(active.category==='add-ons'){
    const wood=values.woodRoofEnabled===true||values.woodRoofEnabled==='true';
    const addonMode:AddonMode=['fans','can-lights','post','post-cap','stair','deck'].includes(mode)||wood&&mode==='outlets'?mode as AddonMode:'post';
    controls=<ModeButtons value={addonMode} onChange={setMode} label="Add-on category" items={[
      {id:'fans',label:wood?'Ceiling fans':'Fans'},{id:'can-lights',label:'Can lights'},
      ...(wood?[{id:'outlets',label:'Outlets'}]:[]),{id:'post',label:'Post lights'},
      {id:'post-cap',label:'Post caps'},{id:'stair',label:'Riser lights'},{id:'deck',label:'Deck lights'},
    ]}/>;
    if(addonMode==='outlets'){
      selectedTitle='Post outlets';
      extra=<div className="finish-dock-inline-settings">
        <label className="finish-dock-inline-setting">Quantity <DraftNumberInput min={0} max={20} step={1}
          value={Number(values.woodOutlets??0)}
          onValueChange={value=>updateValues({woodOutlets:Math.round(clamp(value,0,20))},'Outlet quantity updated')}/></label>
      </div>;
    }else if(addonMode==='fans'||addonMode==='can-lights'){
      const fan=addonMode==='fans',availability=getOverheadAddonAvailability(project);
      const enabled=wood||(fan?availability.fans:availability.canLights);
      const countKey=wood?(fan?'woodFans':'woodLights'):(fan?'patioFanCount':'patioCanLightCount');
      const finishKey=wood?'woodFixtureFinish':fan?'patioFanFinish':'patioCanLightFinish';
      const maxCount=wood?(fan?12:40):fan?4:24;
      const lightKey=wood?'woodFanLight':'patioFanLight';
      const layoutKey=fan?'patioFanLayout':'patioCanLightLayout';
      selected=wood?(values.woodFixtureFinish==='white'?'white':'black'):getOverheadAddonFinish(values,fan?'fan':'can-light');
      choices=['black','white'].map(color=>({id:color,label:human(color),color:railingFinishSwatch(color),
        detail:fan?'Generic outdoor fan':'Generic recessed light',disabled:!enabled,reason:enabled?undefined:availability.reason}));
      selectedTitle=Number(values[countKey]??0)+' '+(fan?'fan':'can light')+(Number(values[countKey]??0)===1?'':'s');
      selectedDetail=enabled?'Generic layout · choose final fixture in details':availability.reason??'A solid patio cover is required';
      selectChoice=id=>updateValues({[finishKey]:id,[countKey]:Math.max(1,Number(values[countKey])||0)},human(id)+' '+(fan?'fan':'can light')+' selected');
      extra=<div className="finish-dock-inline-settings">
        <label className="finish-dock-inline-setting">Quantity <DraftNumberInput min={0} max={maxCount} step={1}
          aria-label={fan?'Patio fan quantity':'Patio can light quantity'} value={Number(values[countKey]??0)} disabled={!enabled}
          onValueChange={value=>updateValues({[countKey]:Math.round(clamp(value,0,maxCount))},'Add-on quantity updated')}/></label>
        {!wood&&<label className="finish-dock-inline-setting">Layout <select aria-label={fan?'Fan layout':'Can light layout'}
          disabled={!enabled} value={String(values[layoutKey]??(fan?'centered':'grid'))}
          onChange={event=>updateValues({[layoutKey]:event.target.value},'Add-on layout updated')}>
          {(fan?['centered','front','rear']:['grid','perimeter']).map(item=><option key={item} value={item}>{human(item)}</option>)}
        </select></label>}
        {fan&&wood&&<label className="finish-dock-inline-setting">Drop (in) <DraftNumberInput min={6} max={48} step={1}
          value={Number(values.woodFanDropIn??12)} onValueChange={value=>updateValues({woodFanDropIn:clamp(value,6,48)},'Fan drop updated')}/></label>}
        {fan&&!wood&&<label className="finish-dock-inline-setting">Blade diameter <select aria-label="Fan blade diameter"
          disabled={!enabled} value={readPatioFanDiameterIn(values.patioFanDiameterIn)}
          onChange={event=>updateValues({patioFanDiameterIn:readPatioFanDiameterIn(event.target.value)},'Fan blade diameter updated')}>
          <option value="auto">Auto fit</option>
          {PATIO_FAN_DIAMETERS_IN.map(diameter=><option key={diameter} value={diameter}>{diameter} inches</option>)}
        </select></label>}
        {fan&&!wood&&<label className="finish-dock-inline-setting">Mount <select aria-label="Fan mounting style"
          disabled={!enabled} value={String(values.patioFanMount??'auto')}
          onChange={event=>updateValues({patioFanMount:event.target.value},'Fan mounting style updated')}>
          <option value="auto">Auto fit</option>
          <option value="standard">Standard · 12-inch preview drop</option>
          <option value="low-profile">Low profile · 8-inch preview drop</option>
        </select></label>}
        {fan&&!wood&&['Fresco','Classico'].includes(project.coverFamily)&&<label className="finish-dock-inline-setting">Attachment <select aria-label="Fan attachment surface"
          disabled={project.coverFamily==='Fresco'||!enabled} value={project.coverFamily==='Fresco'?'truss':String(values.patioFanAttachment??'truss')}
          onChange={event=>updateValues({patioFanAttachment:event.target.value},'Fan attachment updated')}>
          <option value="truss">Truss · verify fan-rated support</option><option value="panel">Between trusses · approved support required</option>
        </select></label>}
        {fan&&<label className="finish-dock-inline-setting">Light <select aria-label="Fan integrated light"
          disabled={!enabled} value={values[lightKey]===true||values[lightKey]==='true'?'yes':'no'}
          onChange={event=>updateValues({[lightKey]:event.target.value==='yes'},'Fan integrated light updated')}>
          <option value="no">Fan only</option><option value="yes">With integrated light</option>
        </select></label>}
        {!wood&&enabled&&Number(values[countKey])>0&&<details className="finish-dock-inline-setting"><summary>Individual positions {fan?'· snap to valid fan-beam or truss':''}</summary>
          <p className="muted">Across is left to right; along is rear to front. Invalid locations remain unplaced and are reported. Fans snap to a valid support station.</p>
          {Array.from({length:Math.min(fan?4:24,Math.max(0,Math.round(Number(values[countKey])||0)))},(_,i)=>{const prefix=fan?'patioFan':'patioCanLight',customKey=prefix+'Custom'+i;return <div key={i} className="finish-dock-inline-settings">
            <label><input type="checkbox" checked={values[customKey]===true||values[customKey]==='true'} onChange={e=>updateValues({[customKey]:e.target.checked},'Custom fixture placement updated')}/> Fixture {i+1}: manual</label>
            {(values[customKey]===true||values[customKey]==='true')&&(['Across','Along'] as const).map(axis=><label key={axis}>{axis} (%)<input type="number" min={0} max={100} step={1} value={Number(values[prefix+axis+i]??50)} onChange={e=>updateValues({[prefix+axis+i]:clamp(Number(e.target.value),0,100)},'Fixture position updated')}/></label>)}
          </div>;})}</details>}
        {!enabled&&Number(values[countKey])>0&&<button type="button" className="finish-dock-text-button"
          onClick={()=>updateValues({[countKey]:0},'Incompatible overhead add-on removed')}>Remove saved {fan?'fans':'lights'}</button>}
      </div>;
      note='Generic fixture layout. Final fixture, support and electrical specifications remain in project details.';
    }else{
      const options=getLightingOptions(project,addonMode);
      const fixtureKey=addonMode==='post'?'lightingPostFixture':addonMode==='post-cap'?'lightingPostCapFixture':
        addonMode==='stair'?'lightingStairFixture':'lightingDeckFixture';
      selected=String(values[fixtureKey]??'none');
      choices=options.filter(item=>item.enabled||item.id===selected).map(item=>({id:item.id,label:item.label,disabled:!item.enabled,reason:item.reason,
        sourceUrl:getLightingProduct(item.id)?.sourceUrl,image:getLightingProduct(item.id)?.imageUrl,
        visual:getLightingProduct(item.id)?.imageUrl?undefined:'label'}));
      selectedTitle=choices.find(choice=>choice.id===selected)?.label??human(selected);
      selectedDetail=addonMode==='stair'?'Stair risers':addonMode==='deck'?'Deck surface':'Railing posts';
      selectChoice=id=>{
        if(addonMode==='post-cap'){
          const next=changePostCapLighting(values,id);if(next===values)return;
          onChange({values:next});setAnnouncement('Post-cap lighting updated');
        }else updateValues({[fixtureKey]:id},selectedDetail+' lighting updated');
      };
      const patternKey=addonMode==='post'?'lightingPostPattern':addonMode==='post-cap'?'lightingPostCapPattern':'lightingStairPattern';
      extra=<div className="finish-dock-inline-settings">
        {addonMode==='deck'?<label className="finish-dock-inline-setting">Spacing <input type="number" min={2} max={12} step={1}
          aria-label="Deck light spacing in feet" value={Number(values.lightingDeckSpacingFt??6)}
          onChange={event=>updateValues({lightingDeckSpacingFt:clamp(Number(event.target.value),2,12)},'Deck light spacing updated')}/> ft</label>:
          <label className="finish-dock-inline-setting">Placement <select aria-label="Lighting placement pattern"
            value={String(values[patternKey]??'all')} onChange={event=>updateValues({[patternKey]:event.target.value},'Lighting placement updated')}>
            <option value="all">Every {addonMode==='stair'?'riser':'post'}</option>
            <option value="alternating">Every other {addonMode==='stair'?'riser':'post'}</option>
          </select></label>}
        {addonMode==='stair'&&<label className="finish-dock-inline-setting">Per riser <select aria-label="Lights per riser"
          value={Number(values.lightingStairPerRiser??1)} onChange={event=>updateValues({lightingStairPerRiser:Number(event.target.value)},'Riser light quantity updated')}>
          <option value={1}>1 centered</option><option value={2}>2 evenly spaced</option></select></label>}
        {(values.multiTierEnabled===true||String(values.multiTierEnabled)==='true')&&<label className="finish-dock-inline-setting">
          Tier <select aria-label="Lighting deck tier" value={String(values.lightingTier??'all')}
            onChange={event=>updateValues({lightingTier:event.target.value},'Lighting tier updated')}>
            <option value="all">Both tiers</option><option value="main">Main deck</option><option value="lower">Lower deck</option></select></label>}
      </div>;
      note='Compatible TimberTech fixtures for the selected railing and stairs. Switch to evening view to preview illumination.';
      if(getLightingProduct(selected)?.geometryFidelity==='mounting-symbol')
        note='Placement preview; confirm the fixture profile with your supplier.';
    }
    if(lightingPlan&&addonMode!=='outlets'&&!(wood&&(addonMode==='fans'||addonMode==='can-lights'))){
      const category=addonMode==='fans'?'fan':addonMode==='can-lights'?'can-light':addonMode;
      const fan=category==='fan'?lightingPlan.fixtures.find(fixture=>fixture.category==='fan'):undefined;
      if(fan)selectedDetail=Math.round(fan.sizeFt[0]*12)+' in blades · '+Math.round(fan.sizeFt[1]*12)+' in drop';
      if(lightingPlan.requestedCounts[category]>0)selectedDetail=
        lightingPlan.placedCounts[category]+' of '+lightingPlan.requestedCounts[category]+' placed · '+selectedDetail;
    }
  }
  const selectedChoice=choices.find(choice=>choice.id===selected);
  const installed=(category:FinishDockCategory)=>installedTabs.some(tab=>tab.category===category);
  const featureItems=[
    ...(onEditLayout?[{label:'Draw the design',action:()=>{setMenuOpen(false);onEditLayout();}}]:[]),
    ...(!installed('picture-frame')?[{label:'Add picture frame',action:()=>{
      onShowFinishes?.();
      onChange({values:changeFinishCourseCount(values,'picture-frame',1)});
      setActiveId('picture-frame-1');setRevealed(null);setMenuOpen(false);
    }}]:[]),
    ...(!installed('breaker')?[{label:'Add breaker boards',action:()=>{
      onShowFinishes?.();
      onChange({values:changeFinishCourseCount(values,'breaker',1)});
      setActiveId('breaker-1');setRevealed(null);setMenuOpen(false);
    }}]:[]),
    ...(!installed('skirting')?[{label:'Add skirting',action:()=>requestDetails('skirting')}]:[]),
    ...(!installed('gates')?[{label:'Add gate',action:()=>requestDetails('gates')}]:[]),
    ...(!installed('stairs')?[{label:'Add stairs',action:()=>requestDetails('stairs')}]:[]),
    ...(!installed('railing')?[{label:'Add railing',action:()=>requestDetails('railing')}]:[]),
    ...(project.coverFamily==='none'?[{label:'Add patio cover',action:()=>openCategory('cover')}]:[]),
    ...(project.coverFamily!=='none'&&!installed('privacy')?[{label:'Add privacy wall',action:()=>requestDetails('privacy')}]:[]),
    ...(!installed('wood')?[{label:project.coverFamily==='none'?'Add wood roof':'Switch to wood roof',
      action:()=>requestDetails('wood')}]:[]),
    ...(!installed('house')?[{label:'Add house context',action:()=>requestDetails('house')}]:[]),
    ...(!installed('screen')?[{label:'Add screen room',action:()=>requestDetails('screen')}]:[]),
    ...(!installed('sunroom')?[{label:'Add sunroom',action:()=>requestDetails('sunroom')}]:[]),
    {label:'Draw concrete area',action:()=>requestDetails('concrete')},
    ...(!installed('add-ons')?[{label:'Add lighting & fans',action:()=>openCategory('add-ons')}]:[]),
  ];
  return <section className="consultation-finish-dock" aria-label="Live design finish catalog">
    <div className={'finish-dock-navigation workspace-tabs'+(roomView?' studio-room-navigation':'')}>
      {projectMenu}
      <div className="finish-dock-tabs" role="tablist" aria-label="Design finish categories" ref={tabsRef} onKeyDown={tabKeys}>
        {displayTabs.map(item=><button type="button" role="tab" key={item.id} id={uid+'-tab-'+item.id}
          aria-selected={selectedTab(item)} aria-controls={uid+'-panel'} data-tab-id={item.id} tabIndex={selectedTab(item)||(!displayTabs.some(selectedTab)&&active.id===item.id)?0:-1}
          className={!details&&active.id===item.id?'is-active':''} onClick={()=>activateTab(item)}>
            {item.category==='screen'?'Screen rooms':item.category==='sunroom'?'Sunrooms':item.label}
          </button>)}
      </div>
      <div className="finish-dock-add">
        <button type="button" className="finish-dock-add-button" ref={addButton}
          aria-label="Add a feature" title="Add a feature" aria-expanded={menuOpen}
          aria-controls={uid+'-add-menu'} aria-haspopup="menu"
          onClick={()=>setMenuOpen(previous=>!previous)}><WorkspaceIcon name="plus"/></button>
        {menuOpen&&<div ref={addMenu} className="finish-dock-add-menu" id={uid+'-add-menu'} role="menu" aria-label="Add a feature"
          onKeyDown={event=>{
            if(event.key==='Escape'){setMenuOpen(false);addButton.current?.focus();return;}
            if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
            event.preventDefault();
            const items=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
            const current=items.indexOf(document.activeElement as HTMLButtonElement);
            const next=event.key==='Home'?0:event.key==='End'?items.length-1:
              (current+(event.key==='ArrowUp'?-1:1)+items.length)%items.length;
            items[next]?.focus();
          }}>
          {featureItems.map(item=><button type="button" role="menuitem" key={item.label} onClick={item.action}>{item.label}<ExternalLinkIcon/></button>)}
        </div>}
      </div>
    </div>
    {details?<div id={uid+'-panel'} role="region" aria-label="Design settings" className="finish-dock-details">{details}</div>:<div id={uid+'-panel'} role="tabpanel" aria-labelledby={uid+'-tab-'+active.id} className="finish-dock-panel">
      <div className="finish-dock-toolbar">
        <div className="finish-dock-selection">
          <span>{active.label}</span><strong title={selectedTitle}>{selectedTitle||'Choose a feature'}</strong>
          <small>{selectedDetail}</small>
        </div>
        <div className="finish-dock-controls">{controls}</div>
      </div>
      {choices.length?<DockCarousel choices={choices} selected={selected} onSelect={selectChoice}
        label={active.label+' choices'}/>:mode==='outlets'?null:<div className="finish-dock-empty">
        Draw this feature to choose its finish.
        <button type="button" onClick={()=>requestDetails(active.category)}>Open design settings</button>
      </div>}
      {!!lightingPlan?.issues.length&&<details className="finish-dock-placement-issues">
        <summary>{lightingPlan.issues.length} lighting placement {lightingPlan.issues.length===1?'check':'checks'}</summary>
        <ul>{lightingPlan.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>
      </details>}
      {concreteIssues.length>0&&<div className="finish-dock-placement-issues" role="status">
        {concreteIssues.map(issue=><p key={issue}>{issue}</p>)}
      </div>}
      <div className="finish-dock-footer">
        <div className="finish-dock-note">{note}
          {selectedChoice?.sourceUrl&&<> <a href={selectedChoice.sourceUrl} target="_blank" rel="noreferrer">Product reference <ExternalLinkIcon/></a></>}
        </div>
        {extra}
        {onRequestDetails&&!['add-ons','wood','privacy','skirting','gates','house','screen','sunroom'].includes(active.category)&&
          <button type="button" className="finish-dock-text-button" onClick={()=>requestDetails(
          active.category==='breaker'?'breaker-boards':active.category==='deck'?'materials':active.category
        )}>{active.category==='concrete'?'Edit concrete drawing':'Configure '+active.label.toLowerCase()} <ExternalLinkIcon/></button>}
      </div>
    </div>}
    <span className="finish-dock-sr-only" role="status" aria-live="polite">{announcement}</span>
  </section>;
}
