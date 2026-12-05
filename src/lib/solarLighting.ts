/** An illustrative local-time sun arc for the editable scene. The design has
 * no surveyed north reference or photo exposure time, so these shadows are a
 * presentation preview rather than a solar or daylighting study. */
export function sceneLightingAt(rawHour:number,span:number){
 const hour=Math.min(22,Math.max(6,Number.isFinite(rawHour)?rawHour:14));
 const travel=(hour-6)/14;
 const altitude=Math.max(0,Math.sin(Math.PI*travel));
 const dusk=Math.min(1,Math.max(0,(hour-17.5)/2.5));
 const dawn=Math.min(1,Math.max(0,(7.5-hour)/1.5));
 const darkness=Math.max(dusk,dawn);
 const warmth=Math.min(1,Math.max(0,(.68-altitude)/.52))*(1-darkness*.65);
 const angle=Math.PI*travel;
 const radius=Math.max(12,span)*1.5;
 const sunPosition:[number,number,number]=[
  Math.cos(angle)*radius,
  Math.max(.13,altitude*1.42)*radius,
  Math.sin(angle)*radius*.72,
 ];
 return {
  hour,
  sunPosition,
  sunIntensity:Math.max(.08,2.25*altitude*(1-darkness*.7)),
  sunColor:darkness>.7?'#a4b8d8':warmth>.4?'#ffe1ab':'#fff7ed',
  ambientIntensity:.15+.75*altitude*(1-darkness*.45),
  hemisphereIntensity:.22+.73*altitude*(1-darkness*.5),
  evening:darkness>=.45,
  darkness,
  photoExposure:1-darkness*.66,
 };
}

export function formatSceneHour(rawHour:number){
 const hour=Math.min(22,Math.max(6,Number.isFinite(rawHour)?rawHour:14));
 const minutes=Math.round(hour*60),h=Math.floor(minutes/60)%24,m=minutes%60;
 return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`;
}
