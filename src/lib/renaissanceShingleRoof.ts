import type {ConsultationProject} from './consultationProject';
import type {RenaissanceFramePlan} from './renaissanceManufacturer';

/** The supplied Renaissance gable plan is 3.43:12; its Studio roof is .5:12. */
export function renaissanceShingleRoof(project:ConsultationProject,plan:RenaissanceFramePlan|null){
  if(project.coverRoofFinish!=='shingles')return null;
  const ridgeRiseFt=plan?plan.ridgeTopFt-plan.backTopFt:0;
  const halfRoofWidthFt=plan?plan.roofWidthFt/2:0;
  const actualPitch=halfRoofWidthFt>0?12*ridgeRiseFt/halfRoofWidthFt:0;
  if(!['Moderno','Contempo','Classico'].includes(project.coverFamily) || !plan || !plan.gable || actualPitch<2){
    return {areaSqFt:0,squares:0,issue:'Asphalt shingles require a Moderno, Contempo or Classico gable roof at 2:12 pitch or greater. Select the gable roof before pricing shingles.'};
  }
  const slopeFactor=Math.hypot(halfRoofWidthFt,ridgeRiseFt)/halfRoofWidthFt;
  const areaSqFt=plan.roofWidthFt*plan.roofProjectionFt*slopeFactor;
  return {areaSqFt,squares:areaSqFt/100,issue:null};
}
