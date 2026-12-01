import {PROJECT_REVIEW_PATHS} from '../lib/constructionEngineeringReview';
type Values=Record<string,string|number|boolean>;
/** Jurisdiction instructions belong to project records, not CAD sheets. */
export function ProjectDrawingStatus({values,onValuesChange}:{values:Values;onValuesChange:(f:(v:Values)=>Values)=>void}){
 const selected=PROJECT_REVIEW_PATHS.some(([key])=>key===values.projectDrawingReviewPath)?String(values.projectDrawingReviewPath):'not-recorded';
 return <div className="consultation-quick-inputs"><label>Project review path<select value={selected} onChange={e=>{const value=e.target.value;onValuesChange(v=>({...v,projectDrawingReviewPath:value}));}}>{PROJECT_REVIEW_PATHS.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>Jurisdiction / decision reference<input value={String(values.projectDrawingReviewReference??'')} onChange={e=>{const value=e.target.value;onValuesChange(v=>({...v,projectDrawingReviewReference:value}));}} placeholder="Permit office, contact, or reference" maxLength={240}/></label><p className="order-review-hint">Recorded in the project status register only. Does not change construction geometry or order holds.</p></div>;
}
