import { film,duration } from './flight.js'

const $=s=>document.querySelector(s)
const format=t=>'00:'+String(Math.floor(t)).padStart(2,'0')
export function transport(button,playing){
  button.title=playing?'일시 정지':'재생'
  button.setAttribute('aria-label',button.title)
  button.innerHTML='<svg viewBox="0 0 24 24">'+(playing?'<path stroke-width="3" d="M8 6v12m8-12v12"/>':'<path fill="currentColor" d="M7 4l12 8-12 8z"/>')+'</svg>'
}

export function director(scene,update) {
  let active=false,running=false,elapsed=0,chapter=-1
  const seek=$('#seek')
  seek.max=duration
  function sync(){
    let dt=elapsed,j=0
    while(j<film.length-1&&dt>=film[j].length)dt-=film[j++].length
    if(chapter!==j){
      chapter=j
      $('#chapter').textContent='SCENE 0'+(j+1)
      $('#shot').textContent=film[j].title
      $('.shot-title').animate([{opacity:0,translate:'0 12px'}, {opacity:1,translate:'0 0'}],{duration:900})
    }
    seek.value=elapsed
    seek.style.setProperty('--time',elapsed/duration*100+'%')
    $('#elapsed').textContent=format(elapsed)+' / '+format(duration)
  }
  function toggle(){
    if(elapsed>=duration)elapsed=0
    running=!running
    transport($('#play-film'),running)
    update()
  }
  function leave(){
    if(!active)return
    active=running=false
    document.body.classList.remove('cinema')
    $('#film').hidden=true
    $('#orbits').hidden=false
    $('header').inert=false
    $('#tour').focus({preventScroll:true})
    update()
  }
  $('#tour').hidden=!scene.webgl
  $('#tour').onclick=()=>{
    elapsed=0
    chapter=-1
    active=true
    scene.flight?.reset()
    document.body.classList.add('cinema')
    $('#film').hidden=false
    $('#orbits').hidden=true
    $('header').inert=true
    sync()
    toggle()
    $('#play-film').focus({preventScroll:true})
  }
  $('#leave').onclick=leave
  $('#play-film').onclick=toggle
  seek.oninput=()=>{
    elapsed=Number(seek.value)
    sync()
    update()
  }
  addEventListener('keydown',e=>{
    if(!active)return
    if(e.key==='Escape')leave()
    if(e.code==='Space' && !e.repeat){e.preventDefault();toggle()}
  })
  return {
    get active(){return active},get running(){return running},
    leave,
    tick(dt){
      if(running){
        elapsed=Math.min(duration,elapsed+dt)
        if(elapsed===duration){running=false;transport($('#play-film'),false)}
        sync()
      }
      return elapsed
    }
  }
}

// 행성 중심과 투영 반경을 기준으로 버튼과 이름을 맞추고, 겹치면 가까운 이름을 우선한다.
export function labels(buttons,targets,width,height,show){
  const placed=[]
  targets.sort((a,b)=>a.distance-b.distance)
  for(const {i,x,y,r,visible,distance} of targets){
    const el=buttons[i]
    el.hidden=!visible || r>height*.55
    if(el.hidden)continue
    const size=Math.max(30,r*2)
    const flip=y+r+42>height*.85
    const offset=(flip?-1:1)*(r+18)
    const label=y+offset
    const clear=label<height*.89&&label>height*.13&&!placed.some(p=>
      Math.abs(p.x-x)<36&&Math.abs(p.label-label)<21 ||
      Math.hypot(p.x-x,p.y-label)<p.r+10)
    if(clear)placed.push({x,label,y,r})
    el.style.cssText=`left:${x}px;top:${y}px;--size:${size}px;--offset:${offset}px;z-index:${Math.round(300-distance)}`
    el.firstChild.hidden=!show||!clear
  }
}
