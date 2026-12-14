import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group,
  Line, MathUtils, PerspectiveCamera, ShaderMaterial, Vector3,
} from 'three'
import { planets } from './planets.js'
import { cosmos } from './cosmos.js'

const tau=Math.PI*2
const orbitRadius=[5.1,7.3,10,12.9,19.7,25,30.2,36]
const radii=[.38,.62,.76,.49,2.02,1.62,1.10,1.07,.19]
const initial=[3.52,5.43,1.13,2.73,2.49,.99,3.66,5.25]
const inclination=[.091,.045,0,.028,.024,.04,.012,.031]
const origin=new Vector3()
const {lerp,clamp,smootherstep}=MathUtils
const blend=x=>smootherstep(x,0,1)
const angleMix=(a,b,x)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*x
function trajectory(i,theta,out){
  const a=orbitRadius[i],z=a*Math.sin(theta)
  return out.set(a*Math.cos(theta),z*Math.sin(inclination[i]),z*Math.cos(inclination[i]))
}

function makePath(i) {
  const xyz=[],phase=[],v=new Vector3()
  for(let k=0;k<=600;k++) {
    trajectory(i,k*tau/600,v)
    xyz.push(v.x,v.y,v.z)
    phase.push(k/600)
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geo.setAttribute('fraction',new Float32BufferAttribute(phase,1))
  const material=new ShaderMaterial({
    uniforms:{phase:{value:0},fade:{value:1},hover:{value:0}},
    transparent:true,depthWrite:false,blending:AdditiveBlending,
    vertexShader:`
      attribute float fraction;
      varying float f;
      void main(){
        f=fraction;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float phase,fade,hover;
      varying float f;
      void main(){
        float trail=exp(-fract(f-phase)*17.);
        vec3 color=mix(vec3(.53,.69,.94),vec3(1.,.70,.36),hover);
        gl_FragColor=vec4(color,fade*(.24+.63*trail+hover*.35));
      }`
  })
  return new Line(geo,material)
}

// 고도·방위와 피사체와의 거리를 분리해, 이동 중에도 피사체를 원하는 화면 위치에 고정한다.
function shot(focus,distance,yaw,pitch,bank=0,x=.5,y=.46,tracks=0){
  return {focus:focus.clone(),distance,yaw,pitch,bank,x,y,tracks}
}
function join(from,to,u,arc=0) {
  const k=blend(u)
  const f=from.focus.clone().lerp(to.focus,k)
  const lift=Math.sin(Math.PI*k)
  f.y+=lift*arc
  return shot(f,lerp(from.distance,to.distance,k)+lift*arc*.55,
    angleMix(from.yaw,to.yaw,k),lerp(from.pitch,to.pitch,k),
    lerp(from.bank,to.bank,k)+lift*.075,lerp(from.x,to.x,k),lerp(from.y,to.y,k),
    lerp(from.tracks,to.tracks,k))
}

function eye(p){
  return new Vector3().setFromSphericalCoords(p.distance,Math.PI/2-p.pitch,p.yaw).add(p.focus)
}

// 구간마다 카메라는 궤도면 위를 호로 가로지르고 시선은 먼저 목적지로 이동한다.
// 시간 대신 구간 내 위치를 받으므로 같은 경로를 양방향으로 따라갈 수 있다.
function coast(a,b,u,leg){
  const k=u*u*(3-2*u)
  const rise=Math.sin(Math.PI*k)
  const length=a.focus.distanceTo(b.focus)
  const tangent=b.focus.clone().sub(a.focus).cross(new Vector3(0,1,0)).normalize()
  const side=leg%2 ? 1 : -1
  const altitude=clamp(length*.32,3.8,12)
  const offset=eye(a).lerp(eye(b),k)
  offset.y+=rise*altitude
  offset.addScaledVector(tangent,side*rise*altitude*.43)
  const aim=a.focus.clone().lerp(b.focus,k+rise*.21)
  offset.sub(aim)
  return shot(aim,offset.length(),Math.atan2(offset.x,offset.z),
    Math.atan2(offset.y,Math.hypot(offset.x,offset.z)),
    lerp(a.bank,b.bank,k)+side*rise*.16,
    lerp(a.x,b.x,k)+(.5-lerp(a.x,b.x,k))*rise,
    lerp(a.y,b.y,k)+(.49-lerp(a.y,b.y,k))*rise,
    lerp(a.tracks,b.tracks,k)+rise*.34)
}

export const film=[
  {i:5,title:'토성의 고리',length:9},
  {i:4,title:'목성의 구름 띠',length:8},
  {i:2,title:'지구와 달',length:9},
  {i:-1,title:'태양의 코로나',length:8},
  {i:8,title:'태양계 전경',length:5},
]
export const duration=film.reduce((sum,s)=>sum+s.length,0)

export function makeFlight(texture,getModel){
  const world=cosmos(texture)
  const view=new PerspectiveCamera(42,1,.032,650)
  const paths=orbitRadius.map((_,i)=>makePath(i))
  const lines=new Group()
  lines.add(...paths)
  world.group.add(lines)
  const positions=radii.map(()=>new Vector3())
  const heading=radii.map(()=>0)
  const sun=new Vector3()
  const projection=new Vector3()
  const toCamera=new Vector3()
  const targets=[]
  let current=null,transition=null,key='',dragYaw=0,dragPitch=0,magnification=1
  let departureShot
  let time=0,drift=0,manual=false,hover=-1

  function overview(aspect){
    const phone=aspect<1
    const distance=phone ? 78/aspect : Math.max(43,83/aspect+5)
    const yaw=dragYaw+.12*Math.sin(drift*.14)
    const pitch=clamp((phone?.95:Math.min(.47,.61/aspect))+dragPitch+Math.sin(drift*.23)*.038,.045,1.565)
    return shot(origin,distance/magnification,yaw,pitch,.052*Math.cos(drift*.14),.5,phone?.5:.448,1)
  }
  function closeUp(i,params){
    const {w,h,mobile,zoom}=params
    const focus=clamp((zoom-1.2)*2,0,1)
    const size=mobile ? Math.min(w*.219,h*.154) : Math.min(w*.144,h*.268)
    const screenRadius=size*(i===5 ? 1 : 1.08)*zoom
    const distance=radii[i]*Math.sqrt(1+(h/(2*Math.tan(21*Math.PI/180)*screenRadius))**2)
    return shot(positions[i],distance,heading[i]+1.13+.18*Math.sin(drift*.29),
      .26+.07*Math.cos(drift*.39),.03*Math.sin(drift*.3),
      mobile?.5:.676-.176*focus,mobile?.305+.155*focus:.44)
  }
  function cruise(params) {
    const {position,departure}=params.path
    if(key!=='cruise')departureShot=current
    const stop=n=>{
      if(n===departure&&departureShot)return departureShot
      return n===0?overview(params.w/params.h):closeUp(n-1,{...params,zoom:1})
    }
    const leg=Math.min(7,Math.floor(position))
    return coast(stop(leg),stop(leg+1),position-leg,leg)
  }
  function movieShot(i,u,aspect){
    const narrow=aspect<1 ? .95/aspect : 1
    const pan=clamp(u,0,1)
    if(i===8)return overview(aspect)
    if(i===-1)return shot(origin,(9.4+5*pan)*narrow,1.82-1.27*pan,.42-.19*pan,.1,.32+.38*pan,.54)
    const p=positions[i],r=radii[i],az=heading[i]
    if(i===5)return shot(p,r*(3.85+3.0*pan)*narrow,az+1.82-1.18*pan,
      -.14+.64*pan,-.23+.39*pan,.65-.29*pan,.5)
    if(i===4)return shot(p,r*(6.2-2.9*pan)*narrow,az+.56+1.31*pan,
      .42-.49*pan,.14-.35*pan,.32+.44*pan,.53)
    return shot(p,r*(4.45+2.8*pan)*narrow,az+2.12-1.3*pan,
      .11+.28*pan,-.25+.3*pan,.48+.18*pan,.5)
  }
  function cinematic(elapsed,aspect){
    let offset=0,k=0
    while(k<film.length-1 && offset+film[k].length<=elapsed)offset+=film[k++].length
    const part=film[k], dt=elapsed-offset
    const next=movieShot(part.i,dt/part.length,aspect)
    if(dt>3.2)return next
    const prior=k===0?overview(aspect):movieShot(film[k-1].i,1,aspect)
    return join(prior,next,dt/3.2,k===0?2.6:k===1?6.5:k===2?1.8:3)
  }
  function applyCamera(p,w,h){
    view.aspect=w/h
    view.position.setFromSphericalCoords(p.distance,Math.PI/2-p.pitch,p.yaw).add(p.focus)
    // 공전 시각과 사용자 시점에 따라 경로를 가로지르는 천체 위로 부드럽게 올라간다.
    function clearBody(center,radius){
      const safe=radius*1.4
      const delta=view.position.distanceTo(center)
      if(delta>=safe*1.4)return
      const xz=Math.hypot(view.position.x-center.x,view.position.z-center.z)
      if(xz>=safe)return
      const rise=Math.sqrt(safe*safe-xz*xz)
      const altitude=center.y+rise
      if(view.position.y<altitude){
        view.position.y=lerp(view.position.y,altitude,1.-blend((delta/safe-1.)/.4))
      }
    }
    clearBody(origin,3.38)
    for(let i=0;i<positions.length;i++)clearBody(positions[i],radii[i])
    view.lookAt(p.focus)
    view.rotateZ(p.bank)
    view.setViewOffset(w,h,(.5-p.x)*w,(.5-p.y)*h,w,h)
    view.updateMatrixWorld()
  }
  function project(i,w,h) {
    const v=projection.copy(positions[i]).applyMatrix4(view.matrixWorldInverse)
    const distance=-v.z
    const r=radii[i]*h/(2*Math.tan(21*Math.PI/180)*distance)
    v.applyMatrix4(view.projectionMatrix)
    const x=(v.x+1)*w/2,y=(1-v.y)*h/2
    const ray=toCamera.copy(positions[i]).sub(view.position).normalize()
    const obscured=ray.dot(positions[i])>0 && sun.copy(view.position).cross(ray).length()<3.32
    return {i,x,y,r,distance,visible:!obscured&&distance>0&&x>0&&x<w&&y>0&&y<h}
  }
  function draw(params){
    const {w,h,mode,days,dt,still,index,spin,roll,tilt,filmTime,dpr}=params
    const aspect=w/h
    time+=still?0:dt
    if(!still&&!manual)drift+=dt
    for(let i=0;i<8;i++){
      const angle=initial[i]-tau*days/planets[i].year
      trajectory(i,angle,positions[i])
      heading[i]=Math.atan2(-positions[i].x,-positions[i].z)
      const u=paths[i].material.uniforms
      u.phase.value=angle/tau
      u.hover.value=i===hover?1:0
    }
    positions[8].set(2.48*Math.cos(time*.26),.43*Math.sin(time*.26),2.48*Math.sin(time*.26)).add(positions[2])
    const id=mode==='explore'?String(index):mode
    const destination=mode==='cruise'?cruise(params):mode==='film'?cinematic(filmTime,aspect):mode==='orbits'?overview(aspect):closeUp(index,params)
    if(key!==id){
      transition=null
      if(!still && !['film','cruise'].includes(mode) && !['film','cruise'].includes(key)){
        if(!current){
          const opening=mode==='orbits'
            ?shot(origin,destination.distance*.57,-.84,.092,-.17,.4,.52,1)
            :overview(aspect)
          transition={from:opening,t:0,duration:3.6,arc:0}
        } else {
          const wide=mode==='orbits'||key==='orbits'
          transition={from:current,t:0,duration:wide?2.1:2.25,arc:wide?1.6:7.4}
        }
      }
      key=id
    }
    if(transition&&!still){
      transition.t+=dt
      const u=clamp(transition.t/transition.duration,0,1)
      current=join(transition.from,destination,u,transition.arc)
      if(u===1)transition=null
    } else current=destination
    applyCamera(current,w,h)
    world.update(view,time,days,dpr,dt,!still&&(mode==='film'||mode==='cruise'||transition!==null))
    lines.visible=current.tracks>.002
    targets.length=0
    for(let i=0;i<positions.length;i++){
      const model=getModel(i)
      const {group,body,pivot,uniforms,aura}=model
      const hero=mode==='explore' && i===index
      group.visible=true
      group.position.copy(positions[i])
      group.scale.setScalar(radii[i])
      const equator=i===8?0:heading[i]+1.13
      pivot.rotation.set(hero?tilt:0,equator,model.tilt+(hero?roll:0),'YXZ')
      body.rotation.y=(i===2?-2.6:i===4?-1.5:.47)+(hero?spin:0)+time*(i===4?.115:i===5?.075:.062)
      uniforms.axis.value.set(0,1,0).applyQuaternion(pivot.quaternion)
      uniforms.radius.value=radii[i]
      uniforms.phase.value=time*.006
      uniforms.opacity.value=1
      uniforms.solar.value=1
      uniforms.lightDir.value.copy(positions[i]).normalize().negate()
      aura.quaternion.copy(view.quaternion)
      aura.rotateZ(model.tilt+(hero?roll:0))
      if(i<8){
        paths[i].material.uniforms.fade.value=current.tracks
        if(mode==='orbits')targets.push(project(i,w,h))
      }
    }
    return {camera:view,targets,progress:transition?transition.t/transition.duration:1}
  }
  return {group:world.group,draw,
    drag(dx,dy){
      dragYaw-=dx
      dragPitch=clamp(dragPitch+dy,-1.05,1.25)
      manual=true
      transition=null
    },
    zoom(factor){magnification=clamp(magnification*factor,.58,4.4);manual=true;transition=null},
    reset(){manual=false;dragPitch=dragYaw=drift=0;magnification=1;transition=null},
    stopTransition(){transition=null},
    highlight(i){hover=i},
  }
}
