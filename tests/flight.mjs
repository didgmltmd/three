import assert from 'node:assert/strict'
import {Object3D,Vector3} from 'three'
import {makeFlight,duration} from '../src/flight.js'

const models=Array.from({length:9},()=>({
  group:new Object3D(),pivot:new Object3D(),body:new Object3D(),aura:new Object3D(),tilt:0,
  uniforms:Object.fromEntries(['axis','radius','opacity','phase','solar','lightDir'].map(name=>[name,{value:new Vector3()}]))
}))
const flight=makeFlight(()=>null,i=>models[i])
function clearance(camera){
  let min=camera.position.length()/3.38
  for(const m of models)min=Math.min(min,camera.position.distanceTo(m.group.position)/m.group.scale.x)
  return min
}
for(const [w,h] of [[1848,880],[1366,768],[1024,768],[390,844]]){
  const base={w,h,index:5,days:0,dt:1/30,zoom:1,roll:0,spin:0,tilt:0,dpr:1,mobile:w<h}
  flight.reset()
  const overview=flight.draw({...base,mode:'orbits',still:true})
  console.log(w,overview.targets.map(t=>[Math.round(t.x),Math.round(t.y),Math.round(t.r)]))
  assert(overview.targets.every(t=>t.visible))
  let minimum=Infinity,frame=0
  for(const days of [0,3,60,240,920,960,1000,1040,1600]){
    for(let j=0;j<=duration*30;j++){
      const {camera}=flight.draw({...base,days,mode:'film',filmTime:j/30})
      const c=clearance(camera)
      if(c<minimum){minimum=c;frame=j}
    }
  }
  console.log('비행 중 최소 반경',minimum,'시점',frame/30)
  assert(minimum>1.03)
  for(const days of [0,20,180,920,3100]){
    const path={position:0,departure:0}
    flight.draw({...base,days,mode:'orbits',still:true})
    const outbound=[]
    for(let n=0;n<=800;n++){
      path.position=n/100
      const {camera}=flight.draw({...base,days,mode:'cruise',path,still:true})
      assert(clearance(camera)>1.025)
      outbound.push(camera.position.clone())
    }
    for(let n=800;n>=0;n--){
      path.position=n/100
      const {camera}=flight.draw({...base,days,mode:'cruise',path,still:true})
      assert(camera.position.distanceTo(outbound[n])<1e-6)
    }
  }
  for(let i=0;i<8;i++){
    const {camera}=flight.draw({...base,mode:'explore',index:i,still:true})
    const target=models[i].group.position.clone().project(camera)
    const x=(target.x+1)*.5,y=(1-target.y)*.5
    assert(Math.abs(x-(w<h?.5:.676))<.001 && Math.abs(y-(w<h?.305:.44))<.001)
    assert(clearance(camera)>1)
  }
}
