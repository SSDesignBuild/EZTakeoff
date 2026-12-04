import { importParcel, type ParcelChoice, type SitePlan } from './propertySitePlan';
import type {CountyParcelMetadata} from './parcelLibrary';
import { normalizeParcelAddress, searchCountyLibrary } from './parcelLibrary';
import {countyParcelChoices,type PublicCounty} from './publicCountyParcel';

const layer='https://services2.arcgis.com/HdTo6HJqh92wn4D8/arcgis/rest/services/Parcels_view/FeatureServer/0';
const metadata='https://www.arcgis.com/home/item.html?id=fa26cd9326c446179be059e00449cb1f';
// Accept an explicit postal city; several cities cross county lines.
const davidson=/^(.+?)[,\s]+(nashville|antioch|hermitage|madison|old hickory|goodlettsville|brentwood|joelton|whites creek)(?:,?\s+(?:tn|tennessee))?(?:\s+(\d{5})(?:-\d{4})?)?\s*$/i;
export function davidsonAddress(input:string) {
  const parts=input.trim().match(davidson);
  if(!parts||!/^\d+[a-z]?\s/i.test(parts[1])||parts[1].length>140)return null;
  return {street:normalizeParcelAddress(parts[1]).toUpperCase(),city:parts[2].toUpperCase(),zip:parts[3]};
}
export function countyForAddress(address:string):PublicCounty|undefined{
 if(davidsonAddress(address))return 'Davidson';
 if(/(?:,|\s)(?:murfreesboro|smyrna|la vergne|eagleville)(?:,?\s+(?:tn|tennessee))?(?:\s+\d{5}(?:-\d{4})?)?\s*$/i.test(address))return 'Rutherford';
 if(/(?:,|\s)(?:lebanon|mount juliet|mt\.? juliet|watertown)(?:,?\s+(?:tn|tennessee))?(?:\s+\d{5}(?:-\d{4})?)?\s*$/i.test(address))return 'Wilson';
 if(/(?:,|\s)clarksville(?:,?\s+(?:tn|tennessee))?(?:\s+\d{5}(?:-\d{4})?)?\s*$/i.test(address))return 'Montgomery';
 return undefined;
}
export type ParcelMatch={choice:ParcelChoice;source:CountyParcelMetadata};
export function useSavedParcel({choice,source}:ParcelMatch,address:string){
 return importParcel({...choice,address},{...source,kind:'county-gis',parcelId:choice.id,address});
}
export async function findAddressParcel(address:string,online:boolean,signal:AbortSignal,county:PublicCounty='Davidson'):Promise<{site?:SitePlan;choices?:ParcelMatch[];message:string}> {
  let saved:ParcelMatch[]=[];
  try{saved=await searchCountyLibrary(address);}catch(e){if(!online)throw e;}
  if(saved.length===1){
    const {choice,source}=saved[0];
    // A partial street match must never silently select a parcel.
    const full=normalizeParcelAddress(address),street=normalizeParcelAddress(choice.address);
    if(full===street)return {site:useSavedParcel({choice,source},address),message:'Parcel found in saved county data.'};
  }
  if(saved.length)return {choices:saved,message:'Select the correct parcel to add it to the drawing.'};
  if(online&&county!=='Davidson'){
    const choices=await countyParcelChoices(address,county,signal);
    if(choices.length===1 && countyForAddress(address)===county)return {site:useSavedParcel(choices[0],address),message:'Parcel added to drawing.'};
    return {choices,message:choices.length?'Confirm the parcel below to add its boundary.':'No exact address match in '+county+' County. Check the street and county.'};
  }
  const parsed=davidsonAddress(address);
  if(!online||!parsed)return {message:'No saved boundary for this address. Add authorized county data in Site plan.'};
  const query=new URLSearchParams({
    where:"UPPER(PropAddr) = '"+parsed.street.replace(/'/g,"''")+"'",
    outFields:'ParID,PropAddr,PropCity,PropZip',returnGeometry:'true',outSR:'4326',resultRecordCount:'12',f:'geojson',
  });
  const [parcelResponse,layerResponse]=await Promise.all([
    fetch(layer+'/query?'+query,{signal,referrerPolicy:'no-referrer'}),
    fetch(layer+'?f=json',{signal,referrerPolicy:'no-referrer'}),
  ]);
  if(!parcelResponse.ok||!layerResponse.ok)throw Error('Metro Nashville parcel service is unavailable.');
  const [collection,info]=await Promise.all([parcelResponse.json(),layerResponse.json()]);
  if(!Array.isArray(collection.features)||info.error)throw Error('Metro Nashville could not complete this lookup.');
  const matches=collection.features.filter((f:{properties:{PropAddr:string;PropCity:string;PropZip:string}})=>
    normalizeParcelAddress(f.properties.PropAddr)===parsed.street.toLowerCase()&&
    String(f.properties.PropCity).toUpperCase()===parsed.city&&(!parsed.zip||String(f.properties.PropZip)===parsed.zip));
  if(matches.length!==1||collection.exceededTransferLimit||collection.features.length>=12)
    return {message:matches.length?'Multiple parcel records. Confirm the property in Site plan.':'No exact Davidson County match. Check the address or use authorized county data.'};
  const feature=matches[0],id=String(feature.properties.ParID),updated=Number(info.editingInfo?.lastEditDate);
  if(!Number.isFinite(updated)||!feature.geometry)throw Error('Parcel provenance or geometry is missing.');
  return {site:importParcel({feature,id,address,label:address},{kind:'county-gis',name:'Metro Nashville Planning Department',
    reference:metadata,date:new Date(updated).toISOString().slice(0,10),parcelId:id,address}),message:'Davidson County tax parcel loaded. Confirm placement in Site plan.'};
}
