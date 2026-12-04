import {normalizeParcelAddress} from './parcelLibrary';
import {type ParcelMatch} from './addressParcel';
import {edges,segmentsMeet,wgs84ToLocal,validateBoundary,type SitePlan,type SitePoint} from './propertySitePlan';

export const TN_PARCELS='https://services1.arcgis.com/YuVBSS7Y1of2Qud1/arcgis/rest/services/Tennessee_Property_Boundaries_Public_Use/FeatureServer/0';
export const RC_PARCELS='https://maps.rutherfordcountytn.gov/server/rest/services/CoreServices/Addresses/MapServer/0';
export const RC_BUILDINGS='https://maps.rutherfordcountytn.gov/server/rest/services/Planimetrics/Structures_2023/MapServer/0';
export const MC_PARCELS='https://gis.montgomerytn.gov/gisserver/rest/services/PublicParcels/MapServer/0';
export const FEMA_BUILDINGS='https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0';
const METRO_PARCEL_ITEM='https://www.arcgis.com/home/item.html?id=fa26cd9326c446179be059e00449cb1f';
export type PublicCounty='Davidson'|'Wilson'|'Rutherford'|'Montgomery';
async function query(url:string,params:Record<string,string>,signal:AbortSignal){
  const response=await fetch(url+'?'+new URLSearchParams(params),{signal,referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('The county map service is unavailable.');
  const data=await response.json();
  if(data.error)throw Error('The county map service could not complete this lookup.');
  return data;
}
export function parcelStreet(address:string){
  const street=address.split(',')[0].replace(/\s+(?:Murfreesboro|Smyrna|La Vergne|Eagleville|Lebanon|Mount Juliet|Mt\.? Juliet|Watertown|Clarksville)\b.*$/i,'');
  return normalizeParcelAddress(street).toUpperCase();
}
export async function countyParcelChoices(address:string,county:Exclude<PublicCounty,'Davidson'>,signal:AbortSignal):Promise<ParcelMatch[]>{
  const street=parcelStreet(address),tokens=street.split(' ');
  if(!/^\d+[A-Z]?$/.test(tokens[0])||tokens.length<2)return [];
  const reversed=[...tokens.slice(1),tokens[0]].join(' ');
  const quote=(s:string)=>"'"+s.replace(/'/g,"''")+"'";
  if(county==='Montgomery'){
    const data=await query(MC_PARCELS+'/query',{
      where:'UPPER(PropertyAddress) = '+quote(street),
      outFields:'GISLINK,PropertyAddress,PropertyCity,LAST_UPDATE',
      returnGeometry:'true',outSR:'4326',resultRecordCount:'100',f:'geojson',
    },signal);
    if(!Array.isArray(data.features)||data.exceededTransferLimit||data.features.length>=100)
      throw Error('Refine this address before selecting a parcel.');
    const city=address.match(/,\s*([^,]+),\s*(?:TN|Tennessee)(?:\s+\d{5})?/i)?.[1];
    const seen=new Set<string>();
    return data.features.filter((feature:any)=>{
      const p=feature.properties??{},found=normalizeParcelAddress(String(p.PropertyAddress??'')).toUpperCase();
      if(found!==street||!p.GISLINK||city&&normalizeParcelAddress(String(p.PropertyCity??''))!==normalizeParcelAddress(city))return false;
      const identity=String(p.GISLINK)+'|'+JSON.stringify(feature.geometry);
      if(seen.has(identity))return false;
      seen.add(identity);return true;
    }).map((feature:any)=>{
      const p=feature.properties,id=String(p.GISLINK),streetAddress=String(p.PropertyAddress);
      const updated=Date.parse(String(p.LAST_UPDATE??''));
      const date=Number.isFinite(updated)?new Date(updated).toISOString().slice(0,10):'retrieved '+new Date().toISOString().slice(0,10);
      return {choice:{feature,id,address:streetAddress,label:[streetAddress,p.PropertyCity,'Montgomery County',id].filter(Boolean).join(' · ')},
        source:{id:'montgomery',name:'Montgomery County Assessor · Public Parcels',reference:MC_PARCELS,date,count:1}};
    });
  }
  const url=county==='Rutherford'?RC_PARCELS:TN_PARCELS;
  const situs=(p:Record<string,unknown>)=>String(county==='Rutherford'?
    p.FormattedLocation||p.STREETADDRESS||[p.STREETNO,p.STREETALP,p.STREETDIR,p.STREETNAME,p.STREETSUF].filter(Boolean).join(' '):p.ADDRESS??'');
  const where=county==='Rutherford'?"STREETNO = "+quote(tokens[0])+
    " AND (UPPER(FormattedLocation) LIKE "+quote(tokens[0]+' '+tokens[1]+' %')+
    " OR UPPER(STREETNAME) LIKE "+quote(tokens[1]+' %')+")":
    "UPPER(COUNTY_NAME) = 'WILSON' AND (UPPER(ADDRESS) = "+quote(street)+" OR UPPER(ADDRESS) = "+quote(reversed)+")";
  const [data,info]=await Promise.all([
    query(url+'/query',{where,outFields:county==='Rutherford'?'GISLINK,FormattedLocation,STREETADDRESS,STREETNO,STREETALP,STREETDIR,STREETNAME,STREETSUF,CITY,ZIP,MODIFYDATE':'GISLINK,ADDRESS,COUNTY_NAME',
      returnGeometry:'true',outSR:'4326',resultRecordCount:'100',f:'geojson'},signal),
    query(url,{f:'json'},signal),
  ]);
  if(!Array.isArray(data.features)||data.exceededTransferLimit||data.features.length>=100)
    throw Error('Refine this address before selecting a parcel.');
  return data.features.filter((feature:any)=>{
    const found=normalizeParcelAddress(situs(feature.properties??{})).toUpperCase();
    if(found!==street&&found!==reversed)return false;
    const postal=address.match(/,\s*([^,]+),\s*(?:TN|Tennessee)\s*(\d{5})?/i);
    const p=feature.properties??{};
    if(postal&&p.CITY&&normalizeParcelAddress(p.CITY)!==normalizeParcelAddress(postal[1]))return false;
    return !postal?.[2]||!p.ZIP||String(p.ZIP).slice(0,5)===postal[2];
  }).map((feature:any)=>{
    const p=feature.properties,id=String(p.GISLINK),streetAddress=situs(p);
    const updated=Number(info.editingInfo?.lastEditDate??p.MODIFYDATE);
    const date=Number.isFinite(updated)&&updated>0?new Date(updated).toISOString().slice(0,10):'retrieved '+new Date().toISOString().slice(0,10);
    return {choice:{feature,id,address:streetAddress,label:[streetAddress,p.CITY,county+' County',id].filter(Boolean).join(' · ')},
      source:{id:county.toLowerCase(),name:county==='Wilson'?'Tennessee Comptroller · Wilson County':'Rutherford County GIS',
        reference:url,date,count:1}};
  });
}
export type MappedBuilding={id:string;points:SitePoint[];sourceDate:string;occupancy?:string;reference:string};
export function mappedBuildingSource(site:SitePlan){
  if(!site.origin||site.source.kind!=='county-gis')return null;
  const ref=site.source.reference;
  if(ref===RC_PARCELS)return {url:RC_BUILDINGS,label:'Rutherford County GIS · 2023 building outlines'};
  if(ref===MC_PARCELS&&site.source.name==='Montgomery County Assessor · Public Parcels')
    return {url:FEMA_BUILDINGS,label:'FEMA / Oak Ridge National Laboratory · USA Structures',fips:'47125'};
  if(ref===TN_PARCELS&&site.source.name==='Tennessee Comptroller · Wilson County')return {url:FEMA_BUILDINGS,label:'FEMA / Oak Ridge National Laboratory · USA Structures',fips:'47189'};
  if(ref===METRO_PARCEL_ITEM)return {url:FEMA_BUILDINGS,label:'FEMA / Oak Ridge National Laboratory · USA Structures',fips:'47037'};
  return null;
}
export async function mappedCountyBuildings(site:SitePlan,signal:AbortSignal):Promise<MappedBuilding[]>{
  const source=mappedBuildingSource(site),origin=site.origin;
  if(!source||!origin)throw Error('Mapped building footprints are unavailable for this parcel source.');
  const radius=Math.max(...site.boundary.map(p=>Math.hypot(p.x,p.y)))*.3048;
  const [lon,lat]=origin;
  // The FEMA envelope covers the full local parcel. The exact point/edge
  // check below filters every polygon against the chosen lot, including notches.
  const latDelta=radius/109000,lonDelta=latDelta/Math.cos(lat*Math.PI/180);
  const data=await query(source.url+'/query',{
    ...(source.fips?{where:`FIPS='${source.fips}'`,
      geometry:[lon-lonDelta,lat-latDelta,lon+lonDelta,lat+latDelta].join(','),geometryType:'esriGeometryEnvelope',
      outFields:'OBJECTID,UUID,FIPS,IMAGE_DATE,OCC_CLS'}:{geometry:origin.join(','),geometryType:'esriGeometryPoint',
      distance:String(radius),units:'esriSRUnit_Meter',outFields:'OBJECTID'}),
    inSR:'4326',spatialRel:'esriSpatialRelIntersects',outSR:'4326',returnGeometry:'true',resultRecordCount:'100',f:'geojson',
  },signal);
  if(!Array.isArray(data.features)||data.exceededTransferLimit||data.properties?.exceededTransferLimit||data.features.length>=100)
    throw Error('This property has too many mapped structures for one query.');
  const parcelEdges=edges(site.boundary);
  const inside=(p:SitePoint)=>{
    let yes=false;
    site.boundary.forEach((a,i)=>{
      const b=site.boundary[(i+1)%site.boundary.length];
      if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes;
    });
    return yes;
  };
  const buildings:MappedBuilding[]=data.features.flatMap((feature:any)=>{
    if(feature.geometry?.type!=='Polygon'||feature.geometry.coordinates.length!==1)return [];
    const properties=feature.properties??{};
    const id=String(properties.OBJECTID??'');
    if(!/^\d+$/.test(id)||(source.fips&&properties.FIPS!==source.fips))return [];
    try{
      const points=validateBoundary(feature.geometry.coordinates[0].map(([longitude,latitude]:number[])=>wgs84ToLocal(longitude,latitude,origin)));
      if(!points.every(inside)||edges(points).some(([a,b])=>parcelEdges.some(([c,d])=>segmentsMeet(a,b,c,d))))return [];
      const imageDate=typeof properties.IMAGE_DATE==='number'&&properties.IMAGE_DATE>0?new Date(properties.IMAGE_DATE):null;
      const imageDateLabel=imageDate&&Number.isFinite(imageDate.getTime())?imageDate.toISOString().slice(0,10):'Imagery date unavailable';
      const sourceDate=source.fips?imageDateLabel:'2023';
      const occupancy=typeof properties.OCC_CLS==='string'?properties.OCC_CLS.slice(0,40):undefined;
      const uuid=typeof properties.UUID==='string'&&/^[a-z0-9{}-]{10,64}$/i.test(properties.UUID)?properties.UUID:undefined;
      const reference=[source.url,sourceDate,'Object '+id,uuid].filter(Boolean).join(' · ');
      return [{id,points,sourceDate,occupancy,reference}];
    }catch{return [];}
  });
  return buildings.sort((a,b)=>Number(b.occupancy==='Residential')-Number(a.occupancy==='Residential')||Number(a.id)-Number(b.id));
}
