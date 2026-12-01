/** Drawing-facing material descriptions keep technical specifications and
 * uncertainty, but leave release/approval workflow language in the companion
 * register. This is a small explicit vocabulary, not a general text scrubber. */
const rewrites: [RegExp,string][]=[
 [/Approved post base bracket at each footing/gi,'Post base bracket at each footing; model selection per connection schedule'],
 [/6 in; approved connection required/gi,'6 in; connection specification separate'],
 [/Approved connector selection required/gi,'Connector model and fasteners to specify'],
 [/Select the approved connector and its required fasteners for the job/gi,'Specify connector model and required fasteners for the job'],
 [/approved structural connector screws are separate/gi,'Structural connector screws are separate'],
 [/Manufacturer-approved hanger\/connector nails/gi,'Manufacturer-specified hanger/connector nails'],
 [/verify approved length and diameter/gi,'Verify specified length and diameter'],
 [/Approved exterior-grade screw selection/gi,'Exterior-grade screw model to specify'],
 [/hole layout require the approved detail/gi,'hole layout follow the specified detail'],
 [/Confirm approved connection, penetration/gi,'Confirm connection specification, penetration'],
 [/approved connection cuts/gi,'connection cuts'],
 [/no automatic stock\/offcut or structural approval/gi,'Stock/offcut quantities separate'],
 [/anchors and load approval required/gi,'anchor and load specifications separate'],
 [/approved connection detail/gi,'specified connection detail'],
];
export function cadScheduleText(value:string):string{
 return rewrites.reduce((s,[pattern,next])=>s.replace(pattern,next),value);
}
