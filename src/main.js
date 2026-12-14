import { planets } from './planets.js'
import { miniature, makeScene } from './scene.js'
import { chime, setSound } from './audio.js'
import './mobile.css'
import './cinema.css'
import { director, labels, transport } from './director.js'
import { pilot } from './pilot.js'

const $ = s => document.querySelector(s)
const stage = $('#stage')
const dialog = $('dialog')
const reduce = matchMedia('(prefers-reduced-motion:reduce)')
const portrait = matchMedia('(max-aspect-ratio: 1/1), (max-width: 700px) and (min-height: 550px)')
const scene = makeScene($('#space'))
const clamp = (x,min,max) => Math.max(min,Math.min(max,x))
const fmt = x => x.toLocaleString('ko-KR',{maximumFractionDigits:2})
let w,h,view,index=5,previous=5,start=0,changed=true
let zoom=1, targetZoom=1, tilt=0, pitch=0, spin=0, velocity=0, roll=0, targetRoll=0
let days=0, playing=!reduce.matches, rate=3
let showNames=true
const tour=director(scene,()=>{changed=true})
const flight=pilot(stop=>{
  const id=stop===0?'orbits':planets[stop-1].id
  // 연속 스크롤의 중간 프레임은 방문 기록에 쌓지 않는다.
  history.replaceState(null,'','#'+id)
  route()
},reduce)
const here=()=>view==='orbits'?0:index+1
document.body.classList.toggle('webgl',scene.webgl)
let pair=[2,5]
const pointers = new Map()
const choices=[],orbiters=[]
const sizes=[.39,.48,.53,.44,.67,.44,.53,.5]
const now = () => performance.now()

function paintStars() {
  const canvas = $('#stars')
  const ctx = canvas.getContext('2d')
  const dpr = Math.min(devicePixelRatio,2)
  canvas.width=w*dpr
  canvas.height=h*dpr
  ctx.scale(dpr,dpr)
  let seed=123
  function rand(){ seed=(1664525*seed+1013904223)>>>0; return seed/4294967296 }
  for(let j=0; j<w*h/770; j++){
    const x=rand()*w, y=rand()*h
    const r=.28+rand()**6*1.02
    const alpha=(.17+rand()*.73)*(x<w*.33 ? .66 : 1)
    const rgb = rand()>.76 ? '255,223,190':'199,218,255'
    if(r>1.14){
      const spread = r*7
      const gradient=ctx.createRadialGradient(x,y,0,x,y,spread)
      gradient.addColorStop(0,`rgba(${rgb},${alpha*.5})`)
      gradient.addColorStop(1,`rgba(${rgb},0)`)
      ctx.fillStyle=gradient
      ctx.fillRect(x-spread,y-spread,spread*2,spread*2)
    }
    ctx.fillStyle=`rgba(${rgb},${alpha})`
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fill()
  }
}

function resize(){
  if(stage.hidden)return
  w=stage.clientWidth
  h=stage.clientHeight
  scene.resize(w,h)
  if(!scene.webgl)paintStars()
  changed=true
}
new ResizeObserver(resize).observe(stage)
resize()

function updateCameraUI(){
  const adjusted = targetZoom!==1 || pitch!==0 || targetRoll!==0 || spin!==0 && pointers.size>0
  $('#reset').hidden=!adjusted
  $('#hints').hidden=adjusted
  const closeup=view==='explore' && targetZoom>1.27
  document.body.classList.toggle('zoom',closeup)
  $('#profile').inert=closeup
}
function reset(){
  pitch=targetRoll=0
  targetZoom=1
  velocity=spin=0
  pointers.clear()
  updateCameraUI()
  changed=true
}
$('#reset').onclick=reset

function navigate(id){
  if(location.hash==='#'+id)return
  history.pushState(null,'','#'+id)
  route()
}
function go(i){
  navigate(planets[(i+8)%8].id)
}
for(const [i,planet] of planets.entries()){
  const button=document.createElement('button')
  button.className='choice'
  const frame=document.createElement('span')
  frame.className='frame'
  frame.append(miniature(i,sizes[i]*100+'%'))
  button.append(frame,planet.name)
  button.onclick=()=>go(i)
  choices.push(button)
  $('#planets').append(button)

  const orb=document.createElement('button')
  orb.className='orbiter'
  const label=document.createElement('span')
  label.textContent=planet.name
  orb.setAttribute('aria-label',planet.name+' 탐험')
  orb.append(label)
  if(!scene.webgl){
    const path=document.createElement('i')
    path.className='track'
    path.style.width=19+i*11.5+'%'
    $('#system').append(path)
    orb.append(miniature(i,`calc(var(--orbit)*${sizes[i]*.106})`))
  }
  orb.onpointerenter=()=>{scene.flight?.highlight(i);changed=true}
  orb.onpointerleave=()=>{scene.flight?.highlight(-1);changed=true}
  orb.onclick=()=>go(i)
  orbiters.push(orb)
  $('#system').append(orb)
}

function overview(){
  const p=planets[index]
  $('#number').textContent='0'+(index+1)
  $('h1').textContent=p.id[0].toUpperCase()+p.id.slice(1)
  $('h1').classList.toggle('long',p.id.length>6)
  $('#name').textContent=p.name
  $('#type').textContent=p.type
  $('#description').replaceChildren(...p.story.slice(0,2).map(line=>{
    const span=document.createElement('span')
    span.textContent=line
    return span
  }))
  $('#space').setAttribute('aria-label',p.name+' 3D 모형')
  choices.forEach((b,i)=>{
    if(i===index) b.setAttribute('aria-current','true')
    else b.removeAttribute('aria-current')
  })
  const track=$('#planets')
  const b=choices[index]
  track.scrollTo({left:b.offsetLeft+b.offsetWidth/2-track.clientWidth/2,behavior:reduce.matches?'instant':'smooth'})
}
$('#prev').onclick=()=>go(index-1)
$('#next').onclick=()=>go(index+1)
$('#more').onclick=()=>{
  const p=planets[index]
  $('#detail-label').textContent='PLANET 0'+(index+1)
  $('#detail-title').textContent=p.name
  $('#story').textContent=p.story[2]
  $('#source').href=p.source
  $('dl').replaceChildren(...[
    ['적도 지름',fmt(p.diameter)+' km'],
    ['태양과의 평균 거리',fmt(p.distance*1000000)+' km'],
    ['자전 주기',fmt(Math.abs(p.day))+'시간'+(p.day<0?' · 역행':'')],
    ['공전 주기',fmt(p.year)+'일'],
    ['평균 온도',p.temp+' °C']
  ].map(([key,value])=>{
    const row=document.createElement('div')
    const dt=document.createElement('dt'),dd=document.createElement('dd')
    dt.textContent=key
    dd.textContent=value
    row.append(dt,dd)
    return row
  }))
  dialog.showModal()
}
dialog.onclick=e=>{
  const r=dialog.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close()
}

function compare(){
  const [small,big]=pair.map(i=>planets[i]).sort((a,b)=>a.diameter-b.diameter)
  $('#ratio').textContent=`${big.name}의 지름은 ${small.name}의 약 ${fmt(big.diameter/small.diameter)}배예요.`
  document.querySelectorAll('.slot').forEach((el,k)=>{
    el.querySelector('select').value=pair[k]
    el.querySelector('p').textContent=fmt(planets[pair[k]].diameter)+' km'
  })
  changed=true
}

pair.forEach((_,k)=>{
  const slot=document.createElement('div')
  slot.className='slot'
  const select=document.createElement('select')
  select.setAttribute('aria-label',k?'오른쪽 행성':'왼쪽 행성')
  planets.forEach((p,i)=>select.add(new Option(p.name,i)))
  select.onchange=()=>{
    const value=Number(select.value)
    if(pair[1-k]===value) pair[1-k]=pair[k]
    pair[k]=value
    chime(value)
    compare()
  }
  slot.append(select,document.createElement('p'))
  $('#pair').append(slot)
})

function fallbackMap(){
  orbiters.forEach((el,i)=>{
    const theta=i*2.38+days*Math.PI*2/planets[i].year
    const distance=9.5+i*5.75
    el.style.left=50+Math.cos(theta)*distance+'%'
    el.style.top=50-Math.sin(theta)*distance+'%'
  })
}
function updateMotion(){transport($('#motion'),playing);changed=true}
$('#home').onclick=()=>{scene.flight?.reset();changed=true}
$('#names').onclick=()=>{
  showNames=!showNames
  $('#names').setAttribute('aria-pressed',String(showNames))
  changed=true
}
$('#sun').hidden=scene.webgl
$('#motion').onclick=()=>{playing=!playing; updateMotion()}
$('#speed').onclick=()=>{
  rate=rate===3?15:rate===15?60:rate===60?1:3
  $('#speed').textContent='1초에 '+rate+'일'
}
updateMotion()

function route(){
  flight.end()
  tour.leave()
  const hash=location.hash.slice(1)||'orbits'
  const next=['orbits','compare'].includes(hash)?hash:'explore'
  const target=planets.findIndex(p=>p.id===hash)
  previous=index
  if(next==='explore') index=target<0?5:target
  start=!scene.webgl && view==='explore' && next===view && previous!==index && !reduce.matches ? now() : 0
  if(start) $('#intro').animate([{opacity:.15,translate:'0 9px'},{opacity:1,translate:'0 0'}],{duration:460,easing:'ease-out'})
  if(previous!==index) chime(index)
  if(dialog.open) dialog.close()
  view=next
  for(const b of document.querySelectorAll('[data-view]')){
    const active=b.dataset.view===view
    $('#'+b.dataset.view).hidden=!active
    if(active) b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
    b.onclick=()=>{if(b.dataset.view==='explore')go(index);else navigate(b.dataset.view)}
  }
  stage.hidden=view==='orbits'&&!scene.webgl
  stage.style.pointerEvents=view==='compare'?'none':'auto'
  document.body.dataset.mode=view
  if(view==='explore') overview()
  if(view==='compare'){
    if(!pair.includes(index))pair=[2,index]
    compare()
    $('#space').setAttribute('aria-label','두 행성의 크기 비교')
  }
  if(view==='orbits'){
    $('#space').setAttribute('aria-label','태양계 3D 공전 궤도')
    if(!scene.webgl)fallbackMap()
  }
  scene.flight?.highlight(-1)
  reset()
  tilt=roll=0
  zoom=1
  if(!stage.hidden)resize()
}
window.addEventListener('hashchange',route)
route()
if(scene.webgl && view==='orbits' && new URL(location.href).searchParams.has('tour')){
  $('#tour').click()
  history.replaceState(null,'',location.pathname+'#orbits')
}

addEventListener('keydown',e=>{
  if(!dialog.open && !tour.active && view!=='compare' && !e.metaKey && !e.altKey && !e.ctrlKey){
    if(e.key==='PageDown'||e.key==='PageUp'){
      e.preventDefault()
      flight.push(e.key==='PageDown'?1:-1,here())
      return
    }
    if(e.key==='Escape'&&flight.active){
      flight.end()
      route()
      return
    }
  }
  if(view==='orbits'&&!tour.active){
    if(e.key==='Escape'||e.key==='0')$('#home').click()
    if('+-='.includes(e.key))changeZoom(e.key==='-'?.8:1.25)
    return
  }
  if(dialog.open||view!=='explore'||e.metaKey||e.altKey||e.ctrlKey)return
  if(e.key==='ArrowLeft')go(index-1)
  if(e.key==='ArrowRight')go(index+1)
  if(e.key==='Escape'||e.key==='0')reset()
  if('+-='.includes(e.key))changeZoom(e.key==='-'?.8:1.25)
})

function changeZoom(factor){
  if(tour.active)return
  if(view==='orbits'){
    scene.flight?.zoom(factor)
    changed=true
    return
  }
  scene.flight?.stopTransition()
  targetZoom=clamp(targetZoom*factor,.65,2.8)
  updateCameraUI()
  changed=true
}
window.addEventListener('wheel',e=>{
  if(dialog.open||tour.active||view==='compare'||e.metaKey)return
  e.preventDefault()
  if(e.shiftKey||e.ctrlKey){
    if(!flight.active)changeZoom(Math.exp(-clamp(e.deltaY||e.deltaX,-150,150)*.0018))
  }else if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){
    flight.wheel(e,here())
  }
},{passive:false})
function separation(){
  const [a,b]=pointers.values()
  return Math.max(1, Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY))
}
let gesture
stage.onpointerdown=e=>{
  if(tour.active||e.button!==0||pointers.size>=2)return
  stage.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,e)
  if(e.pointerType==='touch'){
    if(pointers.size===1)gesture={x:e.clientX,y:e.clientY,axis:null}
    else gesture=null
  }
  velocity=0
}
stage.onpointermove=e=>{
  const prev=pointers.get(e.pointerId)
  if(!prev)return
  if(pointers.size===2){
    const before=separation()
    pointers.set(e.pointerId,e)
    changeZoom(separation()/before)
  }else{
    if(e.pointerType==='touch'&&gesture){
      if(!gesture.axis){
        const ax=Math.abs(e.clientX-gesture.x),ay=Math.abs(e.clientY-gesture.y)
        if(Math.max(ax,ay)<9)return
        gesture.axis=ay>ax*1.25?'path':'rotate'
      }
      if(gesture.axis==='path'){
        pointers.set(e.pointerId,e)
        flight.push((prev.clientY-e.clientY)/Math.min(420,h*.47),here(),true)
        return
      }
    }
    if(flight.active)return
    pointers.set(e.pointerId,e)
    const scale=3/Math.min(w,h)/zoom
    const delta=(e.clientX-prev.clientX)*scale
    if(view==='orbits'){
      scene.flight?.drag(delta*.65,(e.clientY-prev.clientY)*scale*.54)
      changed=true
      return
    }
    scene.flight?.stopTransition()
    spin+=delta
    if(index===5)targetRoll=clamp(targetRoll-delta*.72,-1.8,1.8)
    velocity=clamp(delta*1000/Math.max(12,e.timeStamp-prev.timeStamp),-3,3)
    pitch=clamp(pitch+(e.clientY-prev.clientY)*scale,-1.75,1.16)
    updateCameraUI()
  }
  changed=true
}
stage.onlostpointercapture=e=>{
  pointers.delete(e.pointerId)
  if(!pointers.size){
    if(flight.active)flight.release()
    gesture=null
  }
}
stage.ondblclick=()=>{if(view==='orbits')$('#home').click();else reset()}

$('#sound').onclick=async()=>{
  const button=$('#sound')
  const on=button.getAttribute('aria-pressed')!=='true'
  button.setAttribute('aria-pressed',String(on))
  button.querySelector('span').textContent=on?'소리 끄기':'소리 켜기'
  try {await setSound(on)} catch {
    button.setAttribute('aria-pressed','false')
    button.querySelector('span').textContent='소리 사용 불가'
  }
}
$('#full').hidden=!document.fullscreenEnabled
$('#full').onclick=async()=>{
  try {
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{$('#full').hidden=true}
}
document.onfullscreenchange=()=>{
  const full=!!document.fullscreenElement
  $('#full').title=full?'전체 화면 종료':'전체 화면'
  $('#full').setAttribute('aria-label',$('#full').title)
  $('#full path').setAttribute('d',full?'M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5':'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5')
}

let last=now()
function frame(t){
  requestAnimationFrame(frame)
  if(dialog.open || document.hidden)return
  const dt=Math.max(0,Math.min(.12,(t-last)/1000))
  const moving=changed||start||flight.active||Math.abs(zoom-targetZoom)>.001||Math.abs(tilt-pitch)>.001||Math.abs(roll-targetRoll)>.001||Math.abs(velocity)>.01
  if(!moving && t-last<15 && !scene.dirty)return
  last=t
  if(flight.active)flight.tick(dt,t)
  const animate=tour.active?tour.running:view==='orbits'?playing:!reduce.matches
  if(!moving && !scene.dirty && !animate)return
  changed=false
  if(view==='orbits' && playing&&!tour.active&&!flight.active)days+=dt*rate
  if(view==='orbits'&&!scene.webgl){
    fallbackMap()
    return
  }
  if(!pointers.size){
    if(!reduce.matches)spin+=dt*(.04+velocity)
    velocity*=Math.exp(-dt*4)
  }
  const ease=reduce.matches?1:1-Math.exp(-15*dt)
  zoom+=(targetZoom-zoom)*ease
  tilt+=(pitch-tilt)*ease
  roll+=(targetRoll-roll)*ease
  if(view==='compare'){
    const max=Math.max(...pair.map(i=>planets[i].diameter))
    const r=Math.min(w*(pair.includes(5)?.092:.175),h*.185)
    scene.draw(pair.map((i,k)=>({i,x:w*(.295+.41*k),y:h*.485,r:r*planets[i].diameter/max,spin})),w,h)
    return
  }
  const mobile=portrait.matches
  if(scene.webgl){
    const mode=tour.active?'film':flight.active?'cruise':view
    const result=scene.fly({mode,w,h,days,dt,mobile,index,tilt,spin,roll,zoom,path:flight.path,
      still:!animate,filmTime:tour.active?tour.tick(dt):0})
    if(mode==='orbits')labels(orbiters,result.targets,w,h,showNames)
    if(mode==='explore'){
      const reveal=clamp((result.progress-.45)*2.5,0,1)
      $('#explore').style.setProperty('--reveal',reveal)
    }
    return
  }
  const base=mobile ? Math.min(w*.225,h*.159) : Math.min(w*.149,h*.275)
  const focus=clamp((zoom-1.2)*2,0,1)
  const y=h*(mobile ? .305+.155*focus : .44)
  const x=w*(mobile ? .5 : .676-.176*focus)
  const progress=start?clamp((t-start)/590,0,1):1
  const active=progress>=.32
  const i=active?index:previous
  const opacity=active?1-((1-progress)/.68)**3:1-progress/.32
  const r=base*(i===5?1:mobile?1.07:1.075)*zoom*(.82+.18*opacity)
  if(progress===1)start=0
  const sign=index>previous?1:-1
  scene.draw([{i,x:x+sign*(active?1:-1)*(1-opacity)*base*.55,y,r,spin,tilt,roll,opacity}],w,h)
}
requestAnimationFrame(frame)
