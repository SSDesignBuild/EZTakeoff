import {createContext,useContext} from 'react';
import type * as THREE from 'three';
/** The daytime sales view retains its untinted photo swatch. Nighttime is a
 * real shaded surface; an unlit meshBasicMaterial cannot receive lamp light. */
export const EveningSurfaceContext=createContext(false);
export function FinishPhotoMaterial({map,attach,side,roughness=.82}:{map:THREE.Texture;attach?:string;side?:THREE.Side;roughness?:number}){
 const evening=useContext(EveningSurfaceContext);
 return evening?<meshStandardMaterial name="evening-light-receiving-finish" attach={attach} map={map} color="#ffffff" side={side} roughness={roughness} metalness={0}/>
  :<meshBasicMaterial name="day-untinted-finish" attach={attach} map={map} color="#ffffff" toneMapped={false} side={side}/>;
}
