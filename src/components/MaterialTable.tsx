import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { exportCanvasAsPng, exportCanvasesAsPdf, svgElementToExportCanvases, svgElementToCanvas } from '../lib/export';
import { MaterialItem } from '../lib/types';
import { renderMaterialExportPages,stackMaterialExportPages } from '../lib/materialExport';
import { ConstructionCadPanel } from './ConstructionCadPanel';
import { MaterialCutDetails } from './MaterialCutDetails';
import { materialDrawingLabel, mergeMaterialCutPlans } from '../lib/materialCutPlan';
import type { ConsultationProject } from '../lib/consultationProject';
import { buildProjectConstructionDrawingSet as buildConstructionDrawingSet } from '../lib/constructionProjectCad';
import { constructionVectorPdf } from '../lib/constructionCadExport';
import { materialOrderRowKey, materialOrderChanges, matchesMaterialReview, resetMaterialRowOverrides,
  captureMaterialOrder, restoreMaterialOrder, type MaterialOrderSnapshot } from '../lib/materialOrderReview';
import './OrderReview.css';

interface MaterialTableProps {
  items: MaterialItem[];
  validationIssues?: string[];
  orderNotes?: string[];
  project?: ConsultationProject;
  values: Record<string, string | number | boolean>;
  onValuesChange: (updater: (current: Record<string, string | number | boolean>) => Record<string, string | number | boolean>) => void;
}

interface CustomMaterialItem extends MaterialItem { id: string; }
interface DisplayMaterialItem extends MaterialItem {
  rowKey: string; source: 'estimate' | 'custom';
  calculatedQuantity?: number; calculatedUnit?: string; adjustmentFields?: string[];
  includesCustom?: boolean; categories?: string[];
}
interface RemovedMaterialRecord extends DisplayMaterialItem {
  reason: 'unspecified' | 'on-hand' | 'supplier-unavailable' | 'not-needed' | 'other';
  memo: string;
  removedAt: string;
}
const REMOVAL_REASONS:Record<RemovedMaterialRecord['reason'],string>={
  'unspecified':'Reason not yet selected',
  'on-hand':'Already on hand',
  'supplier-unavailable':'Supplier unavailable / substitute',
  'not-needed':'Not needed for this job',
  'other':'Other reason',
};

const infoFields = [
  { key: 'poJobName', label: 'P.O / Job name', type: 'text' as const },
  { key: 'drawingRevision', label: 'Drawing revision', type: 'text' as const },
  { key: 'jobAddress', label: 'Address', type: 'text' as const },
  { key: 'customerPhone', label: 'Customer phone', type: 'text' as const },
  { key: 'balanceDueCompletion', label: 'Balance due at completion', type: 'text' as const },
  { key: 'financedYesNo', label: 'Financed', type: 'select' as const, options: ['No', 'Yes'] },
  { key: 'deliverYesNo', label: 'Deliver', type: 'select' as const, options: ['No', 'Yes'] },
  { key: 'deliverDate', label: 'Deliver date', type: 'date' as const },
];

const customDefaults = { category: 'Custom items', name: '', quantity: '1', unit: 'ea', stockRecommendation: '', color: '', notes: '' };

function parseJsonArray<T>(raw: string | number | boolean | undefined, fallback: T[]): T[] {
  if (typeof raw !== 'string' || raw.trim() === '') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}


function projectExportTitle(baseTitle: string, values: Record<string, string | number | boolean>) {
  const job = String(values.poJobName ?? '').trim();
  const address = String(values.jobAddress ?? '').trim();
  const phone = String(values.customerPhone ?? '').trim();
  const balance = String(values.balanceDueCompletion ?? '').trim();
  const financed = String(values.financedYesNo ?? '').trim();
  const lines = [
    job || baseTitle,
    address,
    phone ? `Phone: ${phone}` : '',
    balance ? `Balance due at completion: ${balance}` : '',
    financed ? `Financed: ${financed}` : '',
    job ? baseTitle : '',
  ].filter(Boolean);
  return lines.join('\n');
}

function sanitizeFilePart(value: string) {
  return value.trim().replace(/[^a-z0-9-_ ]/gi, '').replace(/\s+/g, '-').toLowerCase() || 'sns-material-order-list';
}

async function renderCombinedSkirtingSheet(cards: Element[]) {
  if (!cards.length) return null;
  // Each side/flight gets BOTH finish and framing elevations grouped in one
  // card. One landscape sheet prevents an N-side project from producing N PDF
  // sheets with tiny, unlabeled sections.
  const groups = await Promise.all(cards.map(async (card) => {
    const svgs = Array.from(card.querySelectorAll<SVGSVGElement>('svg[data-export-skirting="true"]'));
    const views = await Promise.all(svgs.map((svg) => svgElementToCanvas(svg)));
    const tier = card.closest('[data-export-skirt-tier]')?.getAttribute('data-export-skirt-tier') ?? 'Deck';
    const name = svgs[0]?.getAttribute('data-export-skirt-label') ?? 'Skirting side';
    const layers = svgs.map((svg) => svg.getAttribute('data-export-skirt-layer') ?? 'finish');
    return {label:tier+' · '+name,views,layers};
  }));
  const width=2400,height=1650;
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);
  ctx.fillStyle='#171717';ctx.font='bold 52px Arial';
  ctx.fillText('S&S DESIGN BUILD  /  DECK & STAIR SKIRTING',64,83);
  ctx.fillStyle='#475569';ctx.font='28px Arial';
  ctx.fillText('FINISH + 2x4 SUPPORT ELEVATIONS  ·  ALL SIDES ON ONE SHEET',64,127);
  const count=groups.length;
  const cols=count<=3?1:count<=9?2:3;
  const rows=Math.ceil(count/cols);
  const gap=20,left=54,top=167,bottom=70;
  const tileW=(width-left*2-gap*(cols-1))/cols;
  const tileH=(height-top-bottom-gap*(rows-1))/rows;
  for(let i=0;i<groups.length;i++){
    const item=groups[i],x=left+(i%cols)*(tileW+gap),y=top+Math.floor(i/cols)*(tileH+gap);
    ctx.fillStyle=i%2===0?'#f8fafc':'#edf2f7';
    ctx.fillRect(x,y,tileW,tileH);
    ctx.strokeStyle='#cbd5e1';ctx.lineWidth=2;ctx.strokeRect(x,y,tileW,tileH);
    ctx.fillStyle='#0f172a';ctx.font='bold 26px Arial';
    ctx.fillText(item.label.slice(0,52),x+20,y+35,tileW-40);
    const innerTop=y+49,innerHeight=tileH-60;
    const layerHeight=innerHeight/Math.max(1,item.views.length);
    item.views.forEach((view,j)=>{
      if(!view)return;
      const xPad=16,yPad=7;
      const availableW=tileW-2*xPad,availableH=layerHeight-2*yPad;
      const factor=Math.min(availableW/view.width,availableH/view.height);
      const drawW=view.width*factor,drawH=view.height*factor;
      const dx=x+(tileW-drawW)/2,dy=innerTop+j*layerHeight+(layerHeight-drawH)/2;
      ctx.drawImage(view,dx,dy,drawW,drawH);
      ctx.fillStyle='#334155';ctx.font='bold 17px Arial';
      ctx.fillText((item.layers[j]??'').toUpperCase(),x+14,innerTop+j*layerHeight+20);
    });
  }
  ctx.fillStyle='#475569';ctx.font='22px Arial';
  ctx.fillText('Field verify sloping stair details, ground contact, finished grades and manufacturer clearances before fabrication.',64,height-25);
  return canvas;
}

export function MaterialTable({ items, values, onValuesChange, validationIssues = [],orderNotes = [],project }: MaterialTableProps) {
  const { serviceSlug } = useParams();
  const tableRef = useRef<HTMLDivElement | null>(null);
  const [customDraft, setCustomDraft] = useState(customDefaults);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState({ name: '', quantity: '', unit: '', stockRecommendation: '', color: '', notes: '' });
  const [stockView, setStockView] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const [query, setQuery] = useState(''), [categoryFilter, setCategoryFilter] = useState('');
  const [rowFilter, setRowFilter] = useState<'all' | 'adjusted' | 'custom'>('all');
  const [actionMessage, setActionMessage] = useState(''), [editError, setEditError] = useState('');
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [resetSnapshot, setResetSnapshot] = useState<MaterialOrderSnapshot | null>(null);
  const [customError, setCustomError] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null), editNameRef = useRef<HTMLInputElement | null>(null);
  const editQuantityRef = useRef<HTMLInputElement | null>(null);
  const customNameRef = useRef<HTMLInputElement | null>(null), customQuantityRef = useRef<HTMLInputElement | null>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>()), pendingFocus = useRef<string | null>(null);

  const customItems = useMemo(() => parseJsonArray<CustomMaterialItem>(values.customMaterialItems, []), [values.customMaterialItems]);
  const deletedKeys = useMemo(() => new Set(parseJsonArray<string>(values.deletedMaterialKeys, [])), [values.deletedMaterialKeys]);
  const removedLog = useMemo(() => parseJsonArray<RemovedMaterialRecord>(values.removedMaterialLog, []), [values.removedMaterialLog]);
  const removedRecords = useMemo<RemovedMaterialRecord[]>(() => {
    const records=new Map(removedLog.map((item)=>[item.rowKey,item]));
    // Older jobs saved only keys. Reconstruct those rows where they still match
    // the current estimate; keep the key even if the estimate has changed.
    deletedKeys.forEach((rowKey)=>{
      if(records.has(rowKey))return;
      const original=items.find((item)=>materialOrderRowKey(item)===rowKey);
      records.set(rowKey,{
        rowKey,source:'estimate',name:original?.name??rowKey.split('::')[1]??'Previously excluded line',
        category:original?.category??'Previously excluded',quantity:original?.quantity??0,unit:original?.unit??'ea',
        stockRecommendation:original?.stockRecommendation??'Current item no longer matches saved key',
        color:original?.color,notes:original?.notes,layoutLabel:original?.layoutLabel,
        reason:'unspecified',memo:'',removedAt:'',
      });
    });
    return [...records.values()];
  },[removedLog,deletedKeys,items]);
  const noteOverrides = useMemo(() => {
    const raw = values.materialNoteOverrides;
    if (typeof raw !== 'string' || raw.trim() === '') return {} as Record<string, string>;
    try { const parsed = JSON.parse(raw); return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}; } catch { return {} as Record<string, string>; }
  }, [values.materialNoteOverrides]);

  const parseOverrideMap = (raw: string | number | boolean | undefined) => {
    if (typeof raw !== 'string' || raw.trim() === '') return {} as Record<string, string>;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    } catch {
      return {} as Record<string, string>;
    }
  };

  const nameOverrides = useMemo(() => parseOverrideMap(values.materialNameOverrides), [values.materialNameOverrides]);
  const unitOverrides = useMemo(() => parseOverrideMap(values.materialUnitOverrides), [values.materialUnitOverrides]);
  const stockOverrides = useMemo(() => parseOverrideMap(values.materialStockOverrides), [values.materialStockOverrides]);
  const colorOverrides = useMemo(() => parseOverrideMap(values.materialColorOverrides), [values.materialColorOverrides]);

  const quantityOverrides = useMemo(() => {
    const raw = values.materialQuantityOverrides;
    if (typeof raw !== 'string' || raw.trim() === '') return {} as Record<string, number>;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
    } catch {
      return {} as Record<string, number>;
    }
  }, [values.materialQuantityOverrides]);

  const displayItems = useMemo<DisplayMaterialItem[]>(() => {
    const estimateItems = items.map((item) => ({ ...item, rowKey: materialOrderRowKey(item), source: 'estimate' as const }));
    const appendedCustom = customItems.map((item) => ({ ...item, rowKey: `custom:${item.id}`, source: 'custom' as const }));
    return [...estimateItems, ...appendedCustom]
      .map((item) => {
        const ordered = {
        ...item,
        name: nameOverrides[item.rowKey] ?? item.name,
        quantity: quantityOverrides[item.rowKey] ?? item.quantity,
        unit: unitOverrides[item.rowKey] ?? item.unit,
        stockRecommendation: stockOverrides[item.rowKey] ?? item.stockRecommendation,
        color: colorOverrides[item.rowKey] ?? item.color,
        notes: noteOverrides[item.rowKey] ?? item.notes,
        };
        return { ...ordered, calculatedQuantity: item.source === 'estimate' ? item.quantity : undefined,
          calculatedUnit: item.unit, adjustmentFields: materialOrderChanges(item, ordered),
          includesCustom: item.source === 'custom', categories: [item.category] };
      })
      .filter((item) => !deletedKeys.has(item.rowKey));
  }, [items, customItems, deletedKeys, nameOverrides, quantityOverrides, unitOverrides, stockOverrides, colorOverrides, noteOverrides]);

  useEffect(() => {
    if (editingKey) { editNameRef.current?.focus(); return; }
    if (pendingFocus.current) {
      const button = editButtons.current.get(pendingFocus.current);
      (button && !button.closest('details:not([open])') ? button : searchRef.current)?.focus();
      pendingFocus.current = null;
    }
  }, [editingKey, displayItems]);

  // Keep every purchasing specification intact. Size-only grouping silently mixes
  // different components such as 2x8 joists, beams, and rim boards.
  const stockOrderIdentity = (item: DisplayMaterialItem) => {
    const name = String(item.name ?? '').trim();
    const stockRecommendation = String(item.stockRecommendation ?? '').trim();
    const color = String(item.color ?? '').trim();
    const unit = String(item.unit ?? '').trim();
    return {
      name,
      key: [name.toLowerCase(), unit.toLowerCase(), stockRecommendation.toLowerCase(), color.toLowerCase()].join('||'),
    };
  };

  const stockOrderItems = useMemo<DisplayMaterialItem[]>(() => {
    const merged = new Map<string, DisplayMaterialItem>();
    // Cut rows describe already-purchased stock and must never count as
    // additional supplier quantities in Stock order view.
    displayItems.filter(item=>item.category!=='Deck finish cut schedule (not order)').forEach((item) => {
      const identity = stockOrderIdentity(item);
      const existing = merged.get(identity.key);
      if (!existing) {
        merged.set(identity.key, { ...item, name: identity.name, category: 'Stock order view', rowKey: `stock:${identity.key}`, source: item.source, notes: item.notes ?? '' });
        return;
      }
      existing.quantity = Number((existing.quantity + item.quantity).toFixed(2));
      existing.calculatedQuantity = existing.calculatedQuantity !== undefined && item.calculatedQuantity !== undefined &&
        existing.calculatedUnit === item.calculatedUnit ? existing.calculatedQuantity + item.calculatedQuantity : undefined;
      existing.adjustmentFields = [...new Set([...(existing.adjustmentFields ?? []), ...(item.adjustmentFields ?? [])])];
      existing.includesCustom = existing.includesCustom || item.includesCustom;
      existing.categories = [...new Set([...(existing.categories ?? []), ...(item.categories ?? [])])];
      existing.cutPlan = mergeMaterialCutPlans(existing.cutPlan, item.cutPlan);
      const drawingLabel = materialDrawingLabel(item);
      const label = drawingLabel ? ` ${drawingLabel}` : '';
      const useNote = item.category + (item.name !== existing.name ? ` - ${item.name}` : '') + label;
      existing.notes = Array.from(new Set([existing.notes, useNote].filter(Boolean).join(' · ').split(' · ').filter(Boolean))).join(' · ');
    });
    // The grouped view is derived only from installer records. It must never
    // apply independent saved edits that would change the actual supplier order.
    return Array.from(merged.values())
      .sort((a, b) => String(a.name).localeCompare(String(b.name)) || String(a.stockRecommendation).localeCompare(String(b.stockRecommendation)));
  }, [displayItems]);

  const activeItems = stockView ? stockOrderItems : displayItems;
  const grouped = useMemo(() => activeItems.reduce<Record<string, DisplayMaterialItem[]>>((acc, item) => {
    acc[item.category] = acc[item.category] ?? [];
    acc[item.category].push(item);
    return acc;
  }, {}), [activeItems]);
  // Filters affect review only. Export uses the complete grouped order above.
  const matchingItems = useMemo(() => activeItems.filter(item => matchesMaterialReview(item, query, categoryFilter) &&
    (rowFilter === 'all' || (rowFilter === 'adjusted' ? !!item.adjustmentFields?.length : item.includesCustom))),
    [activeItems, query, categoryFilter, rowFilter]);
  const visibleGrouped = useMemo(() => matchingItems.reduce<Record<string, DisplayMaterialItem[]>>((acc, item) => {
    (acc[item.category] ??= []).push(item); return acc;
  }, {}), [matchingItems]);
  const categories = useMemo(() => [...new Set(displayItems.map(item => item.category))].sort(), [displayItems]);
  const adjustedCount = displayItems.filter(item => item.adjustmentFields?.length).length;
  const clearFilters = () => { setQuery(''); setCategoryFilter(''); setRowFilter('all'); searchRef.current?.focus(); };

  const hiddenItemCount = removedRecords.length;
  const printGrouped = useMemo(()=>{
    const out={...grouped};
    // Supplier PDF/image exports exclude cut-only installer rows.
    delete out['Deck finish cut schedule (not order)'];
    if(removedRecords.length){
      out['REMOVED / DO NOT ORDER (reference only)']=removedRecords.map((row)=>({
        ...row, category:'REMOVED / DO NOT ORDER (reference only)',
        name:'EXCLUDED: '+row.name,
        notes:REMOVAL_REASONS[row.reason]+' · '+(row.memo||'No additional note')+' · '+(row.notes??''),
      }));
    }
    return out;
  },[grouped,removedRecords]);
  const exportBaseName = sanitizeFilePart(String(values.poJobName ?? 'sns-material-order-list'));
  const updateValue = (key: string, value: string) => onValuesChange((current) => ({ ...current, [key]: value }));
  const persistCustomItems = (nextItems: CustomMaterialItem[]) => {
    setResetSnapshot(null);
    onValuesChange((current) => ({ ...current, customMaterialItems: JSON.stringify(nextItems) }));
  };

  const addCustomItem = () => {
    if (!customDraft.name.trim()) { setCustomError('Enter a material name.'); customNameRef.current?.focus(); return; }
    const quantity = Number(customDraft.quantity);
    if (!customDraft.quantity.trim() || !Number.isFinite(quantity) || quantity < 0) {
      setCustomError('Enter a quantity of zero or greater.'); customQuantityRef.current?.focus(); return;
    }
    const nextItem: CustomMaterialItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      category: customDraft.category.trim() || 'Custom items',
      name: customDraft.name.trim(),
      quantity,
      unit: customDraft.unit.trim() || 'ea',
      stockRecommendation: customDraft.stockRecommendation.trim() || 'Custom order item',
      color: customDraft.color.trim() || undefined,
      notes: customDraft.notes.trim() || undefined,
    };
    persistCustomItems([...customItems, nextItem]);
    setCustomDraft(customDefaults); setCustomError('');
    setActionMessage(`Added ${nextItem.name}: ${nextItem.quantity} ${nextItem.unit} to the whole order.`);
    customNameRef.current?.focus();
  };

  const deleteRow = (item: DisplayMaterialItem) => {
    setResetSnapshot(null); setSavedKey(null);
    const index = matchingItems.findIndex(row => row.rowKey === item.rowKey);
    pendingFocus.current = matchingItems[index + 1]?.rowKey ?? matchingItems[index - 1]?.rowKey ?? 'search';
    const record:RemovedMaterialRecord={...item,reason:'unspecified',memo:'',removedAt:new Date().toISOString()};
    onValuesChange((current)=>({
      ...current,
      removedMaterialLog:JSON.stringify([...removedRecords.filter((row)=>row.rowKey!==item.rowKey),record]),
      ...(item.source==='custom'
        ? {customMaterialItems:JSON.stringify(customItems.filter((entry)=>entry.id!==item.rowKey.replace('custom:','')))}
        : {deletedMaterialKeys:JSON.stringify([...new Set([...deletedKeys,item.rowKey])])}),
    }));
    setActionMessage(`Removed ${item.name} from the order. Restore it in Excluded / removed materials.`);
  };
  const editRemoval=(rowKey:string,changes:Partial<RemovedMaterialRecord>)=>{
    setResetSnapshot(null);
    onValuesChange((current)=>({
      ...current, removedMaterialLog:JSON.stringify(removedRecords.map((record)=>
        record.rowKey===rowKey?{...record,...changes}:record)),
    }));
  };
  const restoreRow=(row:RemovedMaterialRecord)=>{
    setResetSnapshot(null); pendingFocus.current = row.rowKey;
    onValuesChange((current)=>{
      const nextRemoved=removedRecords.filter((record)=>record.rowKey!==row.rowKey);
      const nextDeleted=new Set(deletedKeys);nextDeleted.delete(row.rowKey);
      const existingCustom=parseJsonArray<CustomMaterialItem>(current.customMaterialItems,[]);
      const id=row.rowKey.replace('custom:','');
      return {...current,
        removedMaterialLog:JSON.stringify(nextRemoved),
        deletedMaterialKeys:JSON.stringify([...nextDeleted]),
        ...(row.source==='custom'&&!existingCustom.some((item)=>item.id===id)
          ? {customMaterialItems:JSON.stringify([...existingCustom,{id,category:row.category,name:row.name,quantity:row.quantity,
              unit:row.unit,stockRecommendation:row.stockRecommendation,color:row.color,notes:row.notes,layoutLabel:row.layoutLabel}])}
          : {}),
      };
    });
    setActionMessage(`Restored ${row.name} to the whole order.`);
  };

  const resetRow = (item: DisplayMaterialItem) => {
    setResetSnapshot(null); pendingFocus.current = item.rowKey; setSavedKey(item.rowKey);
    onValuesChange(current => resetMaterialRowOverrides(current, item.rowKey));
    setActionMessage(`${item.name} now uses its calculated material, quantity and specifications.`);
  };

  const refreshToStandard = () => {
    setResetSnapshot(captureMaterialOrder(values));
    onValuesChange((current) => ({
      ...current,
      customMaterialItems: JSON.stringify([]),
      deletedMaterialKeys: JSON.stringify([]),
      removedMaterialLog: JSON.stringify([]),
      materialNameOverrides: JSON.stringify({}),
      materialQuantityOverrides: JSON.stringify({}),
      materialUnitOverrides: JSON.stringify({}),
      materialStockOverrides: JSON.stringify({}),
      materialColorOverrides: JSON.stringify({}),
      materialNoteOverrides: JSON.stringify({}),
    }));
    setEditingKey(null);
    setEditingDraft({ name: '', quantity: '', unit: '', stockRecommendation: '', color: '', notes: '' });
    setSavedKey(null); setEditError(''); clearFilters();
    setActionMessage('Order reset to the current calculation. You can undo this reset below.');
  };
  const undoReset = () => {
    if (!resetSnapshot) return;
    onValuesChange(current => restoreMaterialOrder(current, resetSnapshot));
    setResetSnapshot(null); setActionMessage('Restored your saved order edits, custom items and exclusions.');
    searchRef.current?.focus();
  };
  const restoreAllHidden = () => {
    setResetSnapshot(null);
    const restoreCustom=removedRecords.filter((row)=>row.source==='custom').map((row)=>({
      id:row.rowKey.replace('custom:',''),category:row.category,name:row.name,quantity:row.quantity,
      unit:row.unit,stockRecommendation:row.stockRecommendation,color:row.color,notes:row.notes,layoutLabel:row.layoutLabel,
    }));
    onValuesChange((current)=>{
      const custom=parseJsonArray<CustomMaterialItem>(current.customMaterialItems,[]);
      const seen=new Set(custom.map((item)=>item.id));
      return {...current,deletedMaterialKeys:JSON.stringify([]),removedMaterialLog:JSON.stringify([]),
        customMaterialItems:JSON.stringify([...custom,...restoreCustom.filter((item)=>!seen.has(item.id))])};
    });
    setActionMessage(`Restored ${hiddenItemCount} removed material lines to the whole order.`);
  };
  const startEdit = (item: DisplayMaterialItem) => {
    setResetSnapshot(null); setSavedKey(null); setEditError('');
    setEditingKey(item.rowKey);
    setEditingDraft({
      name: String(item.name ?? ''),
      quantity: String(item.quantity ?? ''),
      unit: String(item.unit ?? ''),
      stockRecommendation: String(item.stockRecommendation ?? ''),
      color: String(item.color ?? ''),
      notes: String(item.notes ?? ''),
    });
  };
  const saveEdit = (item: DisplayMaterialItem) => {
    const qty = Number(editingDraft.quantity);
    if (!editingDraft.quantity.trim() || !Number.isFinite(qty) || qty < 0) {
      setEditError('Enter an order quantity of zero or greater.'); editQuantityRef.current?.focus(); return;
    }
    const normalized = qty;
    if (item.source === 'custom') {
      persistCustomItems(customItems.map((entry) => entry.id === item.rowKey.replace('custom:', '') ? {
        ...entry,
        name: editingDraft.name.trim() || entry.name,
        quantity: normalized,
        unit: editingDraft.unit.trim() || entry.unit,
        stockRecommendation: editingDraft.stockRecommendation.trim() || entry.stockRecommendation,
        color: editingDraft.color.trim() || undefined,
        notes: editingDraft.notes.trim() || undefined,
      } : entry));
    } else {
      const nextNameOverrides = { ...nameOverrides, [item.rowKey]: editingDraft.name.trim() || item.name };
      const nextQuantityOverrides = { ...quantityOverrides, [item.rowKey]: normalized };
      const nextUnitOverrides = { ...unitOverrides, [item.rowKey]: editingDraft.unit.trim() || item.unit };
      const nextStockOverrides = { ...stockOverrides, [item.rowKey]: editingDraft.stockRecommendation.trim() || item.stockRecommendation };
      const nextColorOverrides = { ...colorOverrides, [item.rowKey]: editingDraft.color.trim() };
      const nextNoteOverrides = { ...noteOverrides, [item.rowKey]: editingDraft.notes.trim() };
      onValuesChange((current) => ({
        ...current,
        materialNameOverrides: JSON.stringify(nextNameOverrides),
        materialQuantityOverrides: JSON.stringify(nextQuantityOverrides),
        materialUnitOverrides: JSON.stringify(nextUnitOverrides),
        materialStockOverrides: JSON.stringify(nextStockOverrides),
        materialColorOverrides: JSON.stringify(nextColorOverrides),
        materialNoteOverrides: JSON.stringify(nextNoteOverrides),
      }));
    }
    setEditingKey(null);
    setEditingDraft({ name: '', quantity: '', unit: '', stockRecommendation: '', color: '', notes: '' });
    setEditError(''); setSavedKey(item.rowKey); pendingFocus.current = item.rowKey;
    setActionMessage(`Saved ${editingDraft.name.trim() || item.name}: ${normalized} ${editingDraft.unit.trim() || item.unit} to the order. The drawing calculation is unchanged.`);
  };
  const cancelEdit = () => { pendingFocus.current = editingKey; setEditingKey(null); setEditError('');
    setEditingDraft({ name: '', quantity: '', unit: '', stockRecommendation: '', color: '', notes: '' });
    setActionMessage('Edit cancelled. The saved order is unchanged.'); };

  const hasBlockingIssues = validationIssues.length > 0 || items.some((row) => String(row.stockRecommendation ?? '').startsWith('UNAVAILABLE:'));
  const blockingMessage = validationIssues.length ? validationIssues.join(' / ') : 'Resolve unavailable continuous decking cuts before exporting';
  const orderExportBlocked = hasBlockingIssues || exportBusy || !!editingKey;

  const exportOrder = async (format: 'pdf' | 'png') => {
    if (orderExportBlocked) return;
    setExportBusy(true); setExportMessage('Preparing the whole material order…');
    try {
      const pages = renderMaterialExportPages('S&S Design Build · Material order list', values, printGrouped, orderNotes);
      if (format === 'pdf') await exportCanvasesAsPdf(pages, 'S&S Design Build · Material order list', `${exportBaseName}.pdf`);
      else await exportCanvasAsPng(stackMaterialExportPages(pages), `${exportBaseName}.png`);
      setExportMessage(`Downloaded the whole material order as ${format === 'pdf' ? 'PDF' : 'an image'}. Search and category filters did not remove any order lines.`);
    } catch (error) { setExportMessage('Order download could not finish: ' + (error instanceof Error ? error.message : 'Please try again.')); }
    finally { setExportBusy(false); }
  };

  const makeCombinedPdf = async () => {
    if (serviceSlug === 'decks') {
      setExportMessage('Preparing all detailed CAD and material schedules…');
      await new Promise<void>(resolve => window.setTimeout(resolve, 0));
      try {
        const set = buildConstructionDrawingSet(values, displayItems, { computedItems: items, issues: validationIssues, project, mode: 'detail' });
        if (set.issues.length) { setExportMessage('Correct drawing errors before export: ' + set.issues.join(' / ')); return; }
        const data = constructionVectorPdf(set);
        const url = URL.createObjectURL(new Blob([new Uint8Array(data).buffer], { type: 'application/pdf' }));
        const a = document.createElement('a'); a.href = url; a.download = `${exportBaseName}-cad-materials.pdf`;
        document.body.appendChild(a); a.click(); a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
        setExportMessage(`${set.sheets.length} CAD and material schedule sheets exported.`);
      } catch (error) { setExportMessage('CAD export failed: ' + (error instanceof Error ? error.message : 'Review the model inputs.')); }
      return;
    }
    const root = document.getElementById('service-layout-export') ?? document.getElementById('service-export-root');
    // Include the deck plan and every configured skirting/railing elevation.
    // All these SVGs are driven by the same geometry as the supplier cuts.
    const drawings = Array.from(root?.querySelectorAll('svg:not([data-export-skirting]):not([data-construction-cad])') ?? []) as SVGSVGElement[];
    const skirtingCards = Array.from(root?.querySelectorAll('[data-export-skirt-card="true"]') ?? []);
    if (!drawings.length && !skirtingCards.length) { setExportMessage('No layout drawings are available. Download the whole order PDF instead.'); return; }
    const layoutTitle = projectExportTitle('S&S Design Build · Layout', values);
    const layoutCanvases = [] as HTMLCanvasElement[];
    for (const svg of drawings) {
      layoutCanvases.push(...await svgElementToExportCanvases(svg, layoutTitle));
    }
    const skirtingSheet = await renderCombinedSkirtingSheet(skirtingCards);
    if (skirtingSheet) layoutCanvases.push(skirtingSheet);
    if (!layoutCanvases.length) return;
    const materialPages = renderMaterialExportPages('S&S Design Build · Material order list', values, printGrouped,orderNotes);
    const forcePortraitByIndex = Object.fromEntries(materialPages.map((_,index)=>[layoutCanvases.length+index,true]));
    await exportCanvasesAsPdf([...layoutCanvases, ...materialPages], 'S&S Design Build · Layout and material order list', `${exportBaseName}-layout-materials.pdf`, { forcePortraitByIndex });
    setExportMessage('Downloaded the layout and whole material order. Review filters did not change the export.');
  };
  const exportCombinedPdf = async () => {
    if (orderExportBlocked) return;
    setExportBusy(true); setExportMessage('Preparing the layout and whole order…');
    try { await makeCombinedPdf(); }
    catch (error) { setExportMessage('Layout download could not finish: ' + (error instanceof Error ? error.message : 'Please try again.')); }
    finally { setExportBusy(false); }
  };

  return (
    <>
    {serviceSlug === 'decks' && <ConstructionCadPanel onValuesChange={onValuesChange} values={values} items={displayItems} computedItems={items} issues={validationIssues} blocked={hasBlockingIssues} project={project} />}
    <div className="table-card material-table-card order-review" aria-busy={exportBusy}>
      <div className="visual-header material-table-header">
        <div>
          <h3>Material order list</h3>
          <span>Review quantities, save order changes and check the cutting list.</span>
        </div>
        <div className="preview-toolbar">
          <button type="button" className={stockView ? 'secondary-btn small-btn' : 'ghost-btn small-btn'} disabled={!!editingKey} aria-pressed={stockView} onClick={() => setStockView((current) => !current)}>{stockView ? 'Installer view' : 'Stock order view'}</button>
          <button type="button" className="secondary-btn small-btn" disabled={orderExportBlocked} title={hasBlockingIssues ? blockingMessage : undefined} onClick={() => void exportOrder('pdf')}>Whole order PDF</button>
          <details className="material-export-options"><summary>More exports</summary><div className="preview-toolbar">
            <button type="button" className="ghost-btn small-btn" disabled={orderExportBlocked} title={hasBlockingIssues ? blockingMessage : undefined} onClick={() => void exportOrder('png')}>Whole order image</button>
            <button type="button" className="ghost-btn small-btn" disabled={orderExportBlocked} title={hasBlockingIssues ? blockingMessage : undefined} onClick={() => void exportCombinedPdf()}>{serviceSlug === 'decks' ? 'All detailed plans + schedules' : 'Layout + whole order PDF'}</button>
          </div></details>
        </div>
      </div>

      <p className="order-review-status" role="status" aria-live="polite" aria-atomic="true">{exportMessage}</p>
      <div className="material-review-feedback">
        <p className="order-review-status" role="status" aria-live="polite" aria-atomic="true">{actionMessage}</p>
        {resetSnapshot && <button type="button" className="ghost-btn small-btn" onClick={undoReset}>Undo reset</button>}
      </div>

      {validationIssues.length > 0 && (serviceSlug === 'decks'
        ? <p className="order-review-hint"><a href="#project-open-checks" onClick={() => {
          const checks = document.querySelector<HTMLDetailsElement>('#project-open-checks');
          if (checks) checks.open = true;
        }}>Review checks before purchasing export</a></p>
        : <details className="project-open-checks">
          <summary>{new Set(validationIssues).size} checks before purchasing export</summary>
          <ul>{[...new Set(validationIssues)].map(issue => <li key={issue}>{issue}</li>)}</ul>
        </details>)}
      {hasBlockingIssues && !validationIssues.length && <p role="alert" className="order-review-error">{blockingMessage}</p>}
      <div className="material-review-filters" data-export-ignore="true">
        <label className="material-search">Find a material<input type="search" ref={searchRef} value={query} disabled={!!editingKey}
          placeholder="Name, size, color or piece reference" onChange={event => setQuery(event.target.value)} /></label>
        <label>Category<select aria-label="Material category" value={categoryFilter} disabled={!!editingKey} onChange={event => setCategoryFilter(event.target.value)}>
          <option value="">All categories</option>{categories.map(category => <option key={category} value={category}>{category}</option>)}
        </select></label>
        <label>Show<select aria-label="Material line filter" value={rowFilter} disabled={!!editingKey} onChange={event => setRowFilter(event.target.value as typeof rowFilter)}>
          <option value="all">All lines</option><option value="adjusted">Edited order lines ({adjustedCount})</option><option value="custom">Custom items</option>
        </select></label>
        <button type="button" className="ghost-btn small-btn" disabled={!!editingKey || (!query && !categoryFilter && rowFilter === 'all')} onClick={clearFilters}>Clear filters</button>
      </div>
      <div className="material-review-results">
        <p role="status" aria-live="polite" aria-atomic="true">Showing {matchingItems.length} of {activeItems.length} lines{stockView ? ' in Stock order view' : ''}.</p>
        <p className="order-review-hint">Exports include the whole order. Search and category filters only change this review.</p>
      </div>
      {editingKey && <p className="order-review-hint">Save or cancel the current edit before changing views, filters or downloading. Enter saves; Escape cancels.</p>}
      {stockView && <p className="order-review-hint">Matching specifications are combined for ordering. Switch to Installer view to edit the original lines; both views stay synchronized.</p>}

      <details className="material-job-details">
      <summary>Job, contact & delivery details<span>{String(values.poJobName || 'Job name not entered')}{values.drawingRevision ? ` · Revision ${values.drawingRevision}` : ''}</span></summary>
      <div className="material-header-grid compact-grid-4">
        {infoFields.map((field) => field.type === 'select' ? (
          <label key={field.key} className="form-field compact-form-field">
            <span>{field.label}</span>
            <select value={String(values[field.key] ?? 'No')} onChange={(event) => updateValue(field.key, event.target.value)}>
              {field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
        ) : (
          <label key={field.key} className="form-field compact-form-field">
            <span>{field.label}</span>
            <input type={field.type} value={String(values[field.key] ?? '')} onChange={(event) => updateValue(field.key, event.target.value)} />
          </label>
        ))}
      </div>
      </details>

      <details className="material-custom-details" data-export-ignore="true">
        <summary>Add a custom material<span>Extra items to include in the whole order</span></summary>
        <div className="material-custom-body">
        <div className="section-heading" style={{ marginBottom: '0.8rem' }}>
          <p className="eyebrow">Custom items</p>
          <h4 style={{ marginBottom: 0 }}>Include an extra item in this order</h4>
        </div>
        <div className="compact-grid-4" style={{ display: 'grid', gap: '0.75rem' }}>
          <label className="form-field compact-form-field"><span>Category</span><input value={customDraft.category} onChange={(e) => setCustomDraft((cur) => ({ ...cur, category: e.target.value }))} /></label>
          <label className="form-field compact-form-field"><span>Material name</span><input ref={customNameRef} value={customDraft.name} onChange={(e) => setCustomDraft((cur) => ({ ...cur, name: e.target.value }))} placeholder="Custom order item" /></label>
          <label className="form-field compact-form-field"><span>Order quantity</span><input ref={customQuantityRef} type="number" min="0" step="any" value={customDraft.quantity} onChange={(e) => setCustomDraft((cur) => ({ ...cur, quantity: e.target.value }))} /></label>
          <label className="form-field compact-form-field"><span>Unit</span><input value={customDraft.unit} onChange={(e) => setCustomDraft((cur) => ({ ...cur, unit: e.target.value }))} placeholder="ea" /></label>
          <label className="form-field compact-form-field"><span>Stock recommendation</span><input value={customDraft.stockRecommendation} onChange={(e) => setCustomDraft((cur) => ({ ...cur, stockRecommendation: e.target.value }))} placeholder="Special order / stock size" /></label>
          <label className="form-field compact-form-field"><span>Color</span><input value={customDraft.color} onChange={(e) => setCustomDraft((cur) => ({ ...cur, color: e.target.value }))} placeholder="White / Bronze / etc." /></label>
          <label className="form-field compact-form-field material-custom-notes"><span>Notes</span><input value={customDraft.notes} onChange={(e) => setCustomDraft((cur) => ({ ...cur, notes: e.target.value }))} placeholder="Vendor or reminder" /></label>
          <div style={{ display: 'flex', alignItems: 'end', gap: '0.75rem' }}>
            <button type="button" className="secondary-btn" disabled={!!editingKey} onClick={addCustomItem}>Add custom item</button>
          </div>
        </div>
        {customError && <p role="alert" className="order-review-error">{customError}</p>}
        </div>
      </details>

      <div className="stack-list material-groups" ref={tableRef}>
        {!matchingItems.length && <div className="material-empty"><strong>No materials match these filters.</strong><p>Try a material name, stock size or piece reference, or clear the filters to see all lines.</p><button type="button" className="ghost-btn small-btn" onClick={clearFilters}>Show all materials</button></div>}
        {Object.entries(visibleGrouped).map(([category, categoryItems]) => (
          <details key={category} className="material-group" open={category !== 'Deck finish cut schedule (not order)'}>
            <summary className="material-group-header" style={{ cursor: 'pointer' }}>
              <h4>{category}</h4>
              <span>{categoryItems.length} line items</span>
            </summary>
            <div className="table-wrap material-order-scroll" tabIndex={0} aria-label={`${category} material table; scroll for all columns`}>
              <table className="material-order-table">
                <caption className="order-review-sr-only">{category} — {category === 'Deck finish cut schedule (not order)' ? 'cutting reference only; not additional purchasing quantities' : 'ordered quantities with calculated quantities for comparison'}</caption>
                <thead>
                  <tr>
                    <th scope="col">Drawing ref.</th>
                    <th scope="col">Material</th>
                    <th scope="col">Stock / specification</th>
                    <th scope="col" className="material-number">{category === 'Deck finish cut schedule (not order)' ? 'Cut quantity' : 'Order quantity'}</th>
                    <th scope="col">Unit</th>
                    <th scope="col">Color</th>
                    <th scope="col">Notes / cutting list</th>
                    <th scope="col" data-export-ignore="true">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryItems.map((item) => (
                    <tr key={item.rowKey} data-material-row-key={item.rowKey}
                      data-adjusted={item.adjustmentFields?.length ? 'true' : undefined}
                      onKeyDown={event => {
                        if (editingKey !== item.rowKey) return;
                        if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); }
                        else if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') { event.preventDefault(); saveEdit(item); }
                      }}>
                      <td>{materialDrawingLabel(item)}</td>
                      <th scope="row" className="material-name">{editingKey === item.rowKey ? <input ref={editNameRef} aria-label={`Material name for ${item.name}`} type="text" value={editingDraft.name} onChange={(event) => setEditingDraft((current) => ({ ...current, name: event.target.value }))} /> : <>
                        {item.name}
                        {!!item.adjustmentFields?.length && <small className="material-adjustment-badge" title={`Saved changes: ${item.adjustmentFields.join(', ')}`}>Order edited</small>}
                        {item.includesCustom && <small className="material-custom-badge">{stockView ? 'Includes custom items' : 'Custom item'}</small>}
                      </>}</th>
                      <td>{editingKey === item.rowKey ? <input aria-label={`Stock specification for ${item.name}`} type="text" value={editingDraft.stockRecommendation} onChange={(event) => setEditingDraft((current) => ({ ...current, stockRecommendation: event.target.value }))} /> : item.stockRecommendation}</td>
                      <td className="material-number">{editingKey === item.rowKey ? <input ref={editQuantityRef} aria-label={`Order quantity for ${item.name}`} aria-invalid={!!editError} type="number" min="0" step="any" value={editingDraft.quantity} onChange={(event) => setEditingDraft((current) => ({ ...current, quantity: event.target.value }))} /> : <strong>{item.quantity}</strong>}
                        {item.calculatedQuantity !== undefined && <small className="material-calculated">Calculated: {item.calculatedQuantity} {item.calculatedUnit}</small>}
                      </td>
                      <td>{editingKey === item.rowKey ? <input aria-label={`Order unit for ${item.name}`} type="text" value={editingDraft.unit} onChange={(event) => setEditingDraft((current) => ({ ...current, unit: event.target.value }))} /> : item.unit}</td>
                      <td>{editingKey === item.rowKey ? <input aria-label={`Order color for ${item.name}`} type="text" value={editingDraft.color} onChange={(event) => setEditingDraft((current) => ({ ...current, color: event.target.value }))} /> : item.color ?? '—'}</td>
                      <td>{editingKey === item.rowKey ? <input aria-label={`Order notes for ${item.name}`} type="text" value={editingDraft.notes} onChange={(event) => setEditingDraft((current) => ({ ...current, notes: event.target.value }))} /> : <><span className="material-order-notes">{item.notes ?? '—'}</span><MaterialCutDetails item={item} /></>}</td>
                      <td data-export-ignore="true">
                        {editingKey === item.rowKey ? (
                          <div className="material-row-actions">
                            <button type="button" className="secondary-btn small-btn" onClick={() => saveEdit(item)}>Save order line</button>
                            <button type="button" className="ghost-btn small-btn" onClick={cancelEdit}>Cancel</button>
                            {editError && <p role="alert" className="order-review-error">{editError}</p>}
                          </div>
                        ) : (
                          stockView ? <span className="order-review-hint">Edit in Installer view</span> : (
                            <div className="material-row-actions">
                              <button type="button" className="ghost-btn small-btn" aria-label={`Edit ${item.name}`} disabled={!!editingKey} onClick={() => startEdit(item)}
                                ref={node => { if (node) editButtons.current.set(item.rowKey, node); else editButtons.current.delete(item.rowKey); }}>Edit</button>
                              <button type="button" className="ghost-btn small-btn" aria-label={`Remove ${item.name} from order`} disabled={!!editingKey} onClick={() => deleteRow(item)}>Remove</button>
                              {item.source === 'estimate' && !!item.adjustmentFields?.length && <button type="button" className="ghost-btn small-btn" disabled={!!editingKey} aria-label={`Use calculated values for ${item.name}`} onClick={() => resetRow(item)}>Use calculated</button>}
                              {savedKey === item.rowKey && <span className="material-saved-note">Saved to order</span>}
                            </div>
                          )
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ))}
      </div>
      <details className="material-order-tools" data-export-ignore="true">
        <summary>Order adjustment tools</summary>
        <p className="order-review-hint">Reset returns all lines to the current calculation and clears custom items and exclusions. An Undo reset action remains available until the next order edit.</p>
        <div className="preview-toolbar">
          {hiddenItemCount > 0 && <button type="button" className="ghost-btn small-btn" disabled={!!editingKey} onClick={restoreAllHidden}>Restore removed items ({hiddenItemCount})</button>}
          <button type="button" className="ghost-btn small-btn" disabled={!!editingKey} onClick={refreshToStandard}>Reset order to calculation</button>
        </div>
      </details>
      {hiddenItemCount>0 && <details className="removed-materials-panel">
        <summary>
          <strong>Excluded / removed materials ({hiddenItemCount})</strong>
          <span>Reference only — NOT on supplier order. Expand to show quantities, why they were removed, and restore individual lines.</span>
        </summary>
        <div className="removed-materials-notice">The items below are intentionally omitted from the active purchase order. They remain visible here and under “REMOVED / DO NOT ORDER” in exported PDFs for the crew.</div>
        <div className="table-wrap">
          <table className="removed-materials-table">
            <caption className="order-review-sr-only">Removed materials, kept for reference and excluded from the supplier order</caption>
            <thead><tr><th scope="col">Material</th><th scope="col" className="material-number">Removed quantity</th><th scope="col">Stock / specification</th><th scope="col">Removal reason</th><th scope="col">Crew / supplier note</th><th scope="col">Action</th></tr></thead>
            <tbody>
              {removedRecords.map((row)=><tr key={row.rowKey}>
                <td><strong>{row.name}</strong><small>{row.category}</small></td>
                <td className="material-number">{row.quantity} {row.unit}</td>
                <td>{row.stockRecommendation}</td>
                <td>
                  <select value={row.reason} aria-label={'Removal reason for '+row.name} onChange={(event)=>
                    editRemoval(row.rowKey,{reason:event.target.value as RemovedMaterialRecord['reason']})}>
                    {Object.entries(REMOVAL_REASONS).map(([key,label])=><option value={key} key={key}>{label}</option>)}
                  </select>
                </td>
                <td><input type="text" value={row.memo??''} placeholder="On-hand location / supplier / substitute"
                  aria-label={'Crew note for '+row.name}
                  onChange={(event)=>editRemoval(row.rowKey,{memo:event.target.value})}/></td>
                <td><button type="button" className="secondary-btn small-btn" disabled={!!editingKey} aria-label={`Restore ${row.name}`} onClick={()=>restoreRow(row)}>Restore</button></td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </details>}
    </div>
    </>
  );
}
