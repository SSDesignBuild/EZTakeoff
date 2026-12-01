/** Owner's Union Signature 200 color/profile chart, 2026-11-30. RGB sampled
 * from flat center of each chart swatch, not a calibrated metal chip. */
export const UNION_SIGNATURE_200 = {
 'Polar White':'#cfcfdd','High Gloss White':'#eae4ed','White':'#cec7c9','Bright White':'#e1dde8','Hawaiian Blue':'#4a6e82',
 'Cobalt Blue':'#274568','Light Stone':'#c9b6ac','Saddle Tan':'#b49582','Desert Sand':'#9f9282','Coffee Brown':'#4f3935',
 'Burnished Slate':'#504542','Ash Gray':'#aca1a0','Deep Gray':'#4a4d55','Charcoal Gray':'#605c5d','Evergreen':'#324b40',
 'Ivy Green':'#1c443b','Scarlet Red':'#a02027','Rustic Red':'#863d3a','Wine Red':'#4d2d31','True Black':'#0f0f0f'
} as const;
export type UnionColor=keyof typeof UNION_SIGNATURE_200;
const common=['True Black','Cobalt Blue','Hawaiian Blue','Burnished Slate','Desert Sand','Coffee Brown','Light Stone','Saddle Tan','Ash Gray','Charcoal Gray','Evergreen','Ivy Green','Wine Red','Scarlet Red','Rustic Red','Bright White'] as const;
// Dot entries only, not the chart's gray special-order combinations.
export const UNION_PROFILES={
 'MasterRib-26':{name:'MasterRib',gauge:26,coverageIn:36,ribPitchIn:9,ribHeightIn:.75,minPitch:3,colors:['True Black','Cobalt Blue','Burnished Slate','Coffee Brown','Light Stone','Saddle Tan','Ash Gray','Charcoal Gray','Deep Gray','Ivy Green','Rustic Red','White']},
 'MasterRib-29':{name:'MasterRib',gauge:29,coverageIn:36,ribPitchIn:9,ribHeightIn:.75,minPitch:3,colors:[...common,'Deep Gray','White']},
 'PBR-26':{name:'PBR',gauge:26,coverageIn:36,ribPitchIn:12,ribHeightIn:1.25,minPitch:1,colors:['True Black','Burnished Slate','Coffee Brown','Light Stone','Saddle Tan','Ash Gray','Charcoal Gray','Evergreen','Rustic Red','White']},
 'SL150-26':{name:'SL150',gauge:26,coverageIn:15.875,ribPitchIn:15.875,ribHeightIn:1.5,minPitch:3,colors:[...common]},
} as const;
export type UnionProfile=keyof typeof UNION_PROFILES;
export const WOOD_ROOF_REFERENCES={
 awc:'https://awc.org/resources/span-options-calculator-for-wood-joists-and-rafters/',
 jurisdiction:'https://homebuilding.tn.gov/commerce/fire/codes-enforcement/history.html',
 masterrib:'https://www.unioncorrugating.com/union-products/masterrib/',
 pbr:'https://www.unioncorrugating.com/union-products/pbr/',
 sl150:'https://www.unioncorrugating.com/union-products/sl150/',
 shingles:'https://www.gaf.com/en-us/document-library/documents/technical-bulletins-%26-notes/r-127-shingle-application-on-low-slopes.pdf',
 liberty:'https://www.gaf.com/en-us/roofing-materials/residential-roofing-materials/residential-roll-roofing-products/liberty-roll-roofing',
 sheathing:'https://www.apawood.org/guides-tools-training/technical-document-library/builder-tips/proper-installation-of-apa-rated-sheathing-for-roof-applications/'
} as const;
export type WoodRoofCover='metal'|'shingles'|'membrane'|'polycarbonate';
export function woodRoofProductIssues(roof:WoodRoofCover,pitch:number,profile:UnionProfile,color:UnionColor){
 const issues:string[]=[];
 if(roof==='metal'){
  const p=UNION_PROFILES[profile];
  if(pitch<p.minPitch)issues.push(`${p.name} requires at least ${p.minPitch}:12 per product reference.`);
  if(!(p.colors as readonly string[]).includes(color))issues.push('Selected gauge/profile/color is not marked as standard on the supplied Union chart. Verify special order.');
 }
 if(roof==='shingles'&&pitch<2)issues.push('Asphalt shingles: pitch below 2:12 is not supported.');
 if(roof==='membrane'&&(pitch<.25||pitch>3))issues.push('LIBERTY self-adhered assembly: select pitch within 1/4:12 to 3:12, subject to the exact system instructions.');
 if(roof==='polycarbonate')issues.push('Cover My Pergola: exact panel profile, effective coverage, support spacing, slope, attachment and expansion schedule not yet verified. Do not substitute another brand.');
 return issues;
}
