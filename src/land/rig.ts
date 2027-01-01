import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type {Look,Slot} from '../../land-model'
export function rig(l:Look){
 const root=new T.Group(),mat=new T.MeshLambertMaterial({vertexColors:true})
 const color=(k:Slot,...c:number[])=>c[l[k]||0]
 const skin=color('Skin',0xf4b47e,0xad6042,0xffdbc5,0xc57a51,0x643628,0xf8aea7)
 const hair=color('Hair',0x272234,0xb74d20,0xdddff6,0xf25aa5,0x46282a)
 const shirt=color('Shirt',0xf6f4ed,0x24c5ce,0xf6465c,0x9358ff,0xffa61b)
 const pants=color('Pants',0x29263e,0x3877b0,0x425e40,0x7a2d61)
 const shoe=color('Shoes',0xf6f4ee,0x27273a,0xa5f544,0xe73550),black=0x141320
 const pieces:T.BufferGeometry[]=[]
 function box(c:number,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0,round=0){
 const g=round?new RoundedBoxGeometry(w,h,d,1,round):new T.BoxGeometry(w,h,d).toNonIndexed()
 g.rotateZ(tilt);g.translate(x,y,z)
 const v=new Float32Array(g.attributes.position.count*3),col=new T.Color(c)
 for(let i=0;i<v.length;i+=3)col.toArray(v,i)
 g.setAttribute('color',new T.BufferAttribute(v,3));pieces.push(g)
 }
 function part(x:number,y:number){
 const mesh=new T.Mesh(mergeGeometries(pieces),mat)
 pieces.splice(0).forEach(g=>g.dispose())
 mesh.position.set(x,y,0);mesh.castShadow=true;root.add(mesh);return mesh
 }
 // Local +Z faces forward. Each limb rotates about its shoulder or hip.
 box(shirt,0,1.51,0,1.08,1.07,.64,0,.045)
 box(black,0,1,0,1.1,.13,.65)
 box(shirt,0,1.91,-.35,.9,.46,.31,0,.09)
 box(black,0,1.45,-.334,.58,.38,.03)
 for(const s of [-1,1]){
 box(shirt,s*.105,1.47,-.36,.073,.105,.02)
 box(black,s*.125,1.83,.333,.036,.31,.035)
 }
 box(black,0,1.32,.332,.57,.17,.035)
 box(shirt,0,1.34,.36,.5,.13,.028)
 box(skin,0,2.43,0,.89,.84,.82,0,.105)
 for(const s of [-1,1]){
 box(skin,s*.45,2.41,0,.1,.17,.12)
 box(black,s*.176,2.45,.414,.065,l.Face===1&&s===1?.035:.125,.021)
 if(l.Face===2)box(black,s*.18,2.55,.423,.17,.04,.022,s*.29)
 if(l.Face===3)box(0xe47975,s*.27,2.33,.416,.15,.05,.017)
 if(l.Glasses)box(color('Glasses',0,black,0x715242,0x48ebfc),s*.19,2.46,.449,.35,l.Glasses===2?.23:.18,.069,0,.03)
 }
 if(l.Glasses)box(black,0,2.49,.44,.83,.04,.04)
 box(black,0,2.26,.413,.17,.032,.02)
 for(const s of [-1,1])box(black,s*.102,2.29,.413,.076,.033,.02,.74*s)
 if(l.Mask)box(color('Mask',0,black,0x5afdd9,0x933bf9),0,2.235,.41,.79,.298,.119,0,.04)
 box(hair,0,2.79,-.02,.98,.29,.95,0,.07)
 if(l.Hair!==4){
 box(hair,0,2.54,-.357,.97,.55,.31)
 for(const s of [-1,1])box(hair,s*.423,2.64,0,.15,.42,.64,s*.06)
 for(let i=0;i<6;i++){
 const x=i*.163-.405
 box(hair,x,2.81+Math.sin(i*3.8)*.065,.365,.217,.34,.28,.32-x*.3,.025)
 box(hair,x,2.97+.06*Math.cos(i*3),-.08,.265,.22,.76,.28,.035)
 box(hair,x,2.345+Math.sin(i*3)*.045,-.42,.184,.21,.16,.22)
 }
 }
 const body=part(0,0)
 const limbs=[]
 for(const side of [-1,1]){
 box(shirt,0,-.16,0,.46,.55,.63,0,.04)
 box(skin,0,-.7,0,.424,.56,.555,0,.046)
 box(black,0,-.38,0,.47,.072,.64)
 if(l.Watch&&side===1){
 box(black,0,-.684,0,.45,.16,.58)
 box(color('Watch',0,0xc4cbce,0xf4b326,0x12fbc0),.239,-.68,0,.06,.21,.211)
 }
 limbs.push(part(side*.776,1.94))
 box(pants,0,-.41,0,.52,.86,.593,0,.032)
 box(0x171622,side*.226,-.42,0,.096,.34,.46)
 box(shoe,0,-.85,.083,.534,.245,.77,0,.044)
 box(0x212133,0,-.972,.083,.54,.068,.776)
 box(0xffffff,0,-.83,.476,.3,.048,.018)
 limbs.push(part(side*.274,1))
 }
 return {root,pose(t:number,moving:boolean,jump=false){
 const swing=jump?.4:moving?Math.sin(t*12)*.69:Math.sin(t*2)*.025
 limbs.forEach((m,i)=>{m.rotation.x=(i===0||i===3?1:-1)*swing;m.rotation.z=i%2?0:(i===0?-1:1)*(jump?1.35:.083)})
 body.position.y=moving?Math.abs(swing)*.12:Math.sin(t*2)*.012
 },dispose(){root.removeFromParent();for(const m of [body,...limbs])m.geometry.dispose();mat.dispose()}}
}
export function lights(scene:T.Scene){
 const sun=new T.DirectionalLight(0xffebca,2.15)
 sun.position.set(40,70,35)
 scene.add(new T.HemisphereLight(0xfff9ff,0xc4b2d9,1.86),sun)
 return sun
}

