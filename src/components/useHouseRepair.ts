import {useEffect,useState} from 'react';
import {houseRepairKey,readHouseRepair} from '../lib/houseRepair';
import type {PhotoHouse} from '../lib/photoHouseModel';

/** The actual source URL is required so shared or exported geometry cannot resolve local photo pixels. */
export function useHouseRepair(projectId:string,source:string|null,house:PhotoHouse|null){
 const key=source?.startsWith('blob:')&&house?houseRepairKey(house):null;
 const [current,setCurrent]=useState<{source:string;projectId:string;key:string;url:string}|null>(null);
 useEffect(()=>{
  if(!source||!key||!house)return;
  let active=true,url='';
  readHouseRepair(projectId,source,house).then(blob=>{
   if(active&&blob){url=URL.createObjectURL(blob);setCurrent({source,projectId,key,url});}
  }).catch(()=>{});
  return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
 },[projectId,source,key]);
 return key&&current?.key===key&&current.projectId===projectId&&current.source===source?current.url:null;
}
