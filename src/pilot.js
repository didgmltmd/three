import { planets } from './planets.js'

const stops=['태양계', ...planets.map(p=>p.name)]
const bound=(v,min,max)=>Math.max(min,Math.min(max,v))
const clampStop=v=>bound(v,0,stops.length-1)

// 좌표 0은 공전 궤도, 1~8은 수성부터 해왕성. 이동 중에도 입력 방향을 바꿀 수 있다.
export function pilot(arrive, reduced) {
  const strip=document.querySelector('#crossing')
  const from=strip.querySelector('span:first-child')
  const to=strip.querySelector('span:last-child')
  const meter=strip.querySelector('i')
  let active=false, departure=0, position=0, target=0, direction=0, velocity=0, last=0
  let held=false

  function end(){
    active=held=false
    strip.hidden=true
    document.body.classList.remove('flying')
  }

  function push(delta,stop,touch=false){
    if(!delta || !Number.isFinite(delta))return
    const sign=Math.sign(delta)
    if(!active){
      if(clampStop(stop+sign)===stop)return
      departure=position=target=stop
      active=true
      direction=sign
      velocity=0
      document.body.classList.add('flying')
      strip.hidden=false
    }
    if(sign!==direction){
      target=position
      velocity*=.15
      direction=sign
    }
    held=touch
    last=performance.now()
    // 트랙패드의 긴 관성 꼬리가 정지 후에도 몇 행성씩 건너뛰지 않게 한다.
    target=clampStop(bound(target+delta,position-1.8,position+1.8))
    render()
  }

  function render(){
    const leg=bound(direction>0?Math.floor(position):Math.ceil(position)-1,0,7)
    const a=direction>0?leg:leg+1
    if(from.textContent!==stops[a])from.textContent=stops[a]
    if(to.textContent!==stops[a+direction])to.textContent=stops[a+direction]
    meter.style.setProperty('--distance',Math.abs(position-a))
  }

  function tick(dt,t){
    const released=!held && t-last>135
    if(released && !Number.isInteger(target)){
      const near=Math.round(target)
      const fraction=Math.abs(target-near)
      target=fraction<.24 && near!==departure ? near : Math.round(target+direction*.39)
      target=clampStop(target)
    }
    const gap=target-position
    const speed=bound(gap*5.2,-1.65,1.65)
    velocity+=(speed-velocity)*(1-Math.exp(-dt*10))
    const step=velocity*dt
    if((step>=0)===(gap>=0) && Math.abs(step)>=Math.abs(gap)){
      position=target
      velocity=0
    }else position=clampStop(position+step)
    if(released && (reduced.matches || Math.abs(target-position)<.003)){
      position=target
      end()
      arrive(position)
      return
    }
    render()
  }
  return {
    get active(){return active},
    get path(){return active?{position,departure}:null},
    push,tick,end,
    release(){held=false;last=0},
    wheel(e,stop){
      const pixels=e.deltaY*(e.deltaMode===1 ? 32 : e.deltaMode===2 ? innerHeight : 1)
      if(Math.abs(pixels)<1 || (!active&&Math.abs(pixels)<3))return
      push(bound(pixels/260,-1,1),stop)
    }
  }
}
