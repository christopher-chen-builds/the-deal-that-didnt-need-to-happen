import {base, cases, evaluate, keys, limits, paths, type Inputs, type Key, type Path} from './model.js'
import {amount, original, plot, symbols, timeline} from './charts.js'

function byId<T extends HTMLElement = HTMLElement>(id: string) { return document.getElementById(id) as T }
function make<K extends keyof HTMLElementTagNameMap>(tag: K, content = '', cls = '') {
  const node = document.createElement(tag)
  node.textContent = content
  node.className = cls
  return node
}
const labels:Record<Key,string> = {
  price:'Purchase price',buildDelay:'Build delay',share:'Partner share',integration:'Integration cost',
  synergyDelay:'Integration delay',synergy:'Monthly synergy',buildChance:'Build success',
  partnerChance:'Partner success',buyChance:'Integration success',rate:'Annual discount rate',demand:'Demand'
}
const format = (k:Key,v:number) => ['price','integration','synergy'].includes(k)?amount(v):
  k.endsWith('Delay')?v+' mo':v+'%'
const pins = new Set<Key>()
const input:Inputs = {...base}
const preset = byId<HTMLSelectElement>('scenario')
let scenario = 'Original case'
let choice: Path | undefined
const pickInfo = {
  Build: ['$4.8m upfront','75% launch success'],
  Partner: ['$0.8m upfront','90% success · 45% share'],
  Buy: ['$9.2m upfront','80% integration success'],
  'Walk away': ['$0 upfront','No new cash flows']
}

for (const p of paths) {
  const button=make('button','',p.split(' ')[0])
  const title=make('strong',p)
  const note=make('span')
  note.append(make('b',pickInfo[p][0]),make('small',pickInfo[p][1]))
  const icon=make('span',symbols[p],'symbol')
  icon.setAttribute('aria-hidden','true')
  button.append(icon,title,note,make('span','→','arrow'))
  button.onclick=()=>{
    choice=p
    byId('ballot').hidden=true
    byId('results').hidden=byId('restart').hidden=false
    byId('pick').textContent='Your pick · '+p
    render()
    byId('result').focus({preventScroll:true})
    if (matchMedia('(max-width: 760px)').matches) byId('results').scrollIntoView()
  }
  byId('votes').append(button)
}
for (const name of Object.keys(cases)) preset.add(new Option(name,name))
function load(name:string) {
  scenario=name
  const next = {...base,...cases[name]}
  for(const k of keys) if(!pins.has(k)) input[k]=next[k]
  render()
}
preset.onchange=()=>load(preset.value)
function more(expanded:boolean) {
  byId('more').setAttribute('aria-expanded',String(expanded))
  byId('more').lastElementChild!.textContent=expanded?'−':'＋'
  byId('extra').hidden=!expanded
}
byId('more').onclick=()=>more(byId('extra').hidden)
byId('reset').onclick=()=>{ pins.clear(); load('Original case') }
byId('restart').onclick=()=>{
  choice=undefined
  pins.clear()
  Object.assign(input,base)
  scenario='Original case'
  more(false)
  byId('results').hidden=byId('restart').hidden=true
  byId('ballot').hidden=false
  byId<HTMLDetailsElement>('method').open=false
  timeline(byId('plan'))
  byId('question').focus({preventScroll:true})
  window.scrollTo(0,0)
}
byId('methodLink').onclick=()=>{ byId<HTMLDetailsElement>('method').open=true }

for(const k of keys) {
  const [min,max,step]=limits[k]
  const box=make('div','','control')
  const label=make('label',labels[k])
  label.htmlFor=k
  const value=make('span','','value')
  value.id=k+'Val'
  const pin=make('button','','pin')
  pin.id=k+'Pin'
  pin.onclick=()=>{
    if(pins.has(k)) pins.delete(k)
    else pins.add(k)
    render()
  }
  const row=make('div','','controlrow')
  row.append(label,value,pin)
  const range=make('input')
  Object.assign(range,{id:k,type:'range',min:String(min),max:String(max),step:String(step)})
  range.oninput=()=>{
    const v=range.valueAsNumber
    if(Number.isFinite(v) && range.validity.valid) input[k]=v
    render()
  }
  const hint=make('div','','hint')
  hint.id=k+'Hint'
  range.setAttribute('aria-describedby',hint.id)
  box.append(row,range,hint)
  byId(['price','buildDelay','share'].includes(k)?'quick':'extra').append(box)
}

function controls() {
  const values={...base,...cases[scenario]}
  const edited=keys.some(k=>input[k]!==values[k])
  preset.value=scenario
  preset.selectedOptions[0].textContent=scenario+(edited?' · edited':'')
  for(const opt of preset.options) if(!opt.selected) opt.textContent=opt.value
  for(const k of keys) {
    const slider=byId<HTMLInputElement>(k)
    slider.value=String(input[k])
    slider.setAttribute('aria-valuetext',format(k,input[k]))
    const pin=byId(k+'Pin')
    pin.setAttribute('aria-pressed',String(pins.has(k)))
    pin.setAttribute('aria-label','Pin '+labels[k].toLowerCase()+' across scenarios')
    pin.textContent=pins.has(k)?'Pinned':'Pin'
    byId(k+'Val').textContent=format(k,input[k])
    const hint = k.endsWith('Delay') ? (input[k]===60?'Outside horizon':(k==='synergyDelay'?'Synergy M':'First cash M')+(input[k]+1)):
      k==='share'?'Keep '+(100-input.share)+'%':k==='demand'?'Scales all monthly cash':''
    byId(k+'Hint').textContent=[hint,'Original '+format(k,base[k])].filter(Boolean).join(' · ')
  }
}
const grid = byId('map')
const prices=[12,10,8,6,4,2,0], delays=[0,4,8,12,18,24,36,48,60]
const initials:Record<Path,string> = {Buy:'A',Build:'B',Partner:'P','Walk away':'W'}
const cells:{btn:HTMLButtonElement,delay:number,price:number}[]=[]
for (const price of prices) {
  grid.append(make('span','$'+price))
  for(const delay of delays) {
    const btn=make('button')
    const index=cells.length
    btn.tabIndex=index===0?0:-1
    btn.onfocus=()=>{
      for(const c of cells) c.btn.tabIndex=c.btn===btn?0:-1
    }
    btn.onkeydown=e=>{
      const offset: Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-delays.length,ArrowDown:delays.length}
      if(!(e.key in offset)) return
      e.preventDefault()
      cells[index+offset[e.key]]?.btn.focus()
    }
    btn.onclick=()=>{
      input.price=price
      input.synergyDelay=delay
      render()
      byId('results').scrollIntoView()
      byId('result').focus({preventScroll:true})
    }
    grid.append(btn)
    cells.push({btn,delay,price})
  }
}
grid.append(make('span'))
for (const t of delays) grid.append(make('span',String(t)))
function drawMap() {
  // Synergy is nonnegative, so an extra month can never improve the Buy result.
  let lo=-1, hi=61
  while(hi-lo>1) {
    const mid=Math.floor((hi+lo)/2)
    if (evaluate({...input,synergyDelay:mid}).threshold >= input.price-1e-9) lo=mid
    else hi=mid
  }
  byId('window').textContent='At '+amount(input.price)+', '+(lo<0?
    'even immediate integration leaves Buy behind.':lo===60?
    'Buy stays competitive even with no synergy in five years.':lo===0?
    'Buy needs synergy in month 1 to match or beat the alternatives.':
    'Buy can match or beat every alternative with up to '+lo+' month'+(lo===1?'':'s')+' of integration delay.')

  for(const {btn,delay,price} of cells) {
    const {winners}=evaluate({...input,price,synergyDelay:delay})
    const winner=winners[0]
    btn.className=winners.length>1?'tie':winner.split(' ')[0]
    btn.textContent=winners.length>1?'=':initials[winner]
    btn.title=amount(price)+', '+delay+' months of integration delay · '+winners.join(' and ')
    btn.setAttribute('aria-label',btn.title)
    btn.setAttribute('aria-pressed',String(price===input.price&&delay===input.synergyDelay))
  }
  byId('mapNote').textContent='Price ($m) ↓  /  Integration delay (months) →'
}
const key=make('div','','mapkey')
for(const p of paths) key.append(make('span',initials[p]+'  '+(p==='Buy'?'Acquire (Buy)':p),p.split(' ')[0]))
key.append(make('span','= Tie'))
byId('mapNote').after(key)

function gap(n:number) {
  return n>1e-9 && n<.005 ? 'less than $0.005m' : amount(n)
}

function render() {
  controls()
  const result=evaluate(input)
  const order=[...paths].sort((a,b)=>result.scores[b]-result.scores[a])
  const [first,second]=order
  const headline=byId('result')
  const tie=result.winners.length>1
  const subject=make('em',tie?result.winners.join(' & '):first,tie?'':first.split(' ')[0])
  headline.replaceChildren(subject,tie?' tie at '+amount(result.scores[first]):
    ' leads by '+gap(result.scores[first]-result.scores[second]))
  const changed=plot(byId('plot'),input,result)
  const guide=byId('original')
  guide.classList.toggle('ghost',!!changed.length)
  guide.textContent=changed.length?'Original '+changed.map(p=>p+' '+amount(original.scores[p])).join('  ·  '):
    'Launch markers show the first active month. Walk away stays at zero.'
  const diff=result.threshold-input.price
  const rival=order.find(p=>p!=='Buy')!
  byId('ceiling').textContent=amount(result.threshold,Math.abs(result.threshold)<.005?5:2)
  byId('live').textContent=headline.textContent+' · Break-even '+amount(result.threshold)
  byId('explain').textContent=result.threshold<0?
    'Even at a zero price, buying trails '+rival+' by '+gap(-result.threshold)+'. The seller would have to pay the difference.':
    'Buy ties '+rival+' at this price. '+(Math.abs(diff)<1e-9?'The current price is exactly break-even.':
      'The '+amount(input.price)+' asking price is '+gap(Math.abs(diff))+(diff>0?' below':' above')+' that point.')
  drawMap()
  byId('money').replaceChildren()
  for(const p of paths) {
    const r=result.rows[p]
    const row=make('tr')
    const name=make('th',p,p.split(' ')[0])
    name.scope='row'
    row.append(name)
    const fields=[r.cost,r.fixed,r.benefit,r.npv,r.success,r.failure]
    fields.forEach((n,i)=>{
      const cell=make('td', (Math.abs(n)<.0005?0:n).toFixed(3).replace('-','−'))
      cell.dataset.label=document.querySelectorAll('thead th')[i+1].textContent!
      row.append(cell)
    })
    byId('money').append(row)
  }
  byId('basis').textContent='60 months · '+input.rate+'% annual discount · '+(result.monthly*100).toFixed(4)+'% monthly · '+input.demand+'% demand'
  byId('delay').textContent='Compared with starting in month 1, waiting '+input.buildDelay+' months to build forgoes '+amount(result.buildLost)+' in expected present value. Waiting '+input.synergyDelay+' months for integration forgoes '+amount(result.synergyLost)+' in synergy. Standalone cash still begins in month 1.'
}
new IntersectionObserver(([entry])=>{
  byId('live').classList.toggle('active',entry.boundingClientRect.bottom<0)
}).observe(byId('result'))
const resize = new ResizeObserver(()=>{
  if (choice) plot(byId('plot'),input,evaluate(input))
  else timeline(byId('plan'))
})
resize.observe(byId('plan'))
resize.observe(byId('plot'))
timeline(byId('plan'))
