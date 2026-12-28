import { base, evaluate, paths, tolerance, type Inputs, type Path, type Result } from './model.js'

const ns = 'http://www.w3.org/2000/svg'
const colors = { Build: '#375ea1', Partner: '#087569', Buy: '#c84519', 'Walk away': '#303c37' }
export const symbols = { Build: '■', Partner: '●', Buy: '◆', 'Walk away': '—' }
export const original = evaluate(base)
// Show small balances in dollars so a real gain or loss never reads as zero.
export function amount(n: number) {
  const value = Math.abs(n)
  if (value <= tolerance) return '$0.00m'
  const prefix = n < 0 ? '−$' : '$'
  if (value < .005) {
    const dollars = value * 1e6
    return prefix + (dollars < 1 ? dollars.toFixed(3) : Math.round(dollars).toLocaleString('en-US'))
  }
  return prefix + (Math.round(value * 100 + 1e-10) / 100).toFixed(2) + 'm'
}

// The reconciliation table stays in millions, including near zero.
export function tableValue(n: number) {
  const value = Math.abs(n)
  if (value <= tolerance) return '0.000'
  const digits = value < .0005 ? 1 - Math.floor(Math.log10(value)) : 3
  const scale = 10 ** digits
  return (n < 0 ? '−' : '') + (Math.round(value * scale + 1e-10) / scale).toFixed(digits)
}

function drawing(host: HTMLElement, height: number, label: string) {
  const width = host.clientWidth
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', label)
  host.replaceChildren(svg)
  function put(tag: string, attributes: Record<string, string | number>, content?: string) {
    const el = document.createElementNS(ns, tag)
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, String(v))
    if (content) el.textContent = content
    svg.append(el)
    return el
  }
  function line(x1: number, y1: number, x2: number, y2: number, stroke = '#d2d2c5', size = 1, dash = '') {
    put('line', {x1,y1,x2,y2,stroke,'stroke-width':size, 'stroke-dasharray':dash})
  }
  function text(x: number, y: number, s: string, fill = '#435149', size = 12, anchor = 'start', weight = 400) {
    put('text', {x,y,fill,'font-size':size,'text-anchor':anchor,'font-weight':weight},s)
  }
  return { width, put, line, text }
}

export function timeline(host: HTMLElement) {
  const {width:w,line,text,put} = drawing(host,255,
    'Partner launches in month 3, Build in month 13. Buy earns standalone cash from month 1 and possible synergy from month 5. Walking away stays at zero.')
  const small = w < 470
  const x = (m: number) => 13 + m / 60 * (w - 29)
  for (let m = 0; m <= 60; m += 3) {
    line(x(m),9,x(m),222,m%12?'#e8e6da':'#d3d4c6')
    if (!(m%12)) text(x(m),244,String(m),'#455048',11,'middle')
  }
  const routes = [['Build',13,'Build · M13'],['Partner',3,'Partner · M3'],['Buy',1,small?'Buy · M1 + M5':'Buy · M1 standalone + M5 synergy']] as const
  for (const [i,[p,m,s]] of routes.entries()) {
    const y = 43+56*i
    line(x(0),y,x(m),y,'#838a81',1,'3 3')
    line(x(m),y,x(60),y,colors[p],p==='Buy'?2:4)
    if(p==='Buy') line(x(5),y,x(60),y,colors[p],5)
    for(const t of p==='Buy'?[1,5]:[m]) put('circle',{cx:x(t),cy:y,r:5,fill:colors[p]})
    text(x(m)+2,y-12,s,colors[p],small?12:14,'start',600)
  }
  line(x(0),211,x(60),211,'#24352d',2)
  text(x(0)+2,198,'Walk away · $0','#24352d',13,'start',600)
  text(w-12,198,'MONTH','#4f5b51',10,'end')
}

// Separate endpoint labels even when three or four paths finish together.
function spread(items: {p:Path, y:number}[], min:number, max:number, gap:number) {
  items.sort((a,b)=>a.y-b.y)
  let last = min-gap
  for (const v of items) { v.y = Math.max(v.y,last+gap); last = v.y }
  last = max+gap
  for (const v of items.reverse()) { v.y = Math.min(v.y,last-gap); last = v.y }
  return items
}

export function plot(host:HTMLElement, input:Inputs, result:Result) {
  const small = host.clientWidth < 525
  const compact = matchMedia('(min-width: 1000px) and (max-height: 715px)').matches
  const h = small ? 255 : compact ? 232 : 330
  const label = paths.map(p=>p+' ends at '+amount(result.scores[p])).join('. ')
  const {width:w,put,line,text} = drawing(host,h, 'Expected cumulative NPV by month. ' + label)
  const left = small?28:39, right = w-(small?86:119), top=13, bottom=h-32
  const x = (m:number) => left + m/60*(right-left)
  const changed = paths.filter(p=>result.rows[p].trace.some((v,i)=>Math.abs(v-original.rows[p].trace[i])>1e-8))
  const extent = [...paths,...changed].flatMap(p=>[result.rows[p].trace[0],result.scores[p],original.scores[p],original.rows[p].trace[0]])
  const range = Math.max(...extent)-Math.min(...extent)
  const step = range>45?10:range>25?5:range>19?4:range>13?3:2
  const high = Math.ceil(Math.max(...extent)/step)*step
  const low = Math.floor(Math.min(...extent)/step)*step
  const y = (v:number) => top+(high-v)/(high-low)*(bottom-top)
  for (let m=0;m<=60;m+=small?3:1) {
    line(x(m),top,x(m),bottom, m%12?'#e7e5d9':'#cbcdbf', m%12?.7:1)
    if (!(m%12)) text(x(m),h-11,String(m),'#4d584f',small?10:12,'middle')
  }
  text(w-4,h-11,'MONTH','#566058',10,'end',500)
  for (let v=low;v<=high;v+=step) {
    if (v<high) for (let i=1;i<=3;i++) line(left,y(v+step*i/4),right,y(v+step*i/4),'#e7e5d9',.7)
    line(left,y(v),right,y(v),v?'#ced0c3':'#25362f',v?1:2)
    text(left-8,y(v)+4,(v>0?'+':'')+String(v).replace('-','−'),'#425049',small?10:12,'end',v?400:700)
  }
  function trace(values:number[],stroke:string,size:number,dash='') {
    put('polyline',{points:values.map((v,i)=>x(i)+','+y(v)).join(' '),fill:'none',stroke,
      'stroke-width':size,'stroke-linejoin':'round','stroke-dasharray':dash})
  }
  for(const p of changed) trace(original.rows[p].trace,'#787d71',1.8,'5 4')
  const launches = {Build:input.buildDelay+1,Partner:3,Buy:input.synergyDelay+1,'Walk away':0}
  for(const p of paths) {
    if(p==='Walk away') continue
    trace(result.rows[p].trace,colors[p],small?2.3:3)
    const m=launches[p]
    if(m>60) continue
    const cx=x(m),cy=y(result.rows[p].trace[m])
    const attrs={fill:'#faf8ef',stroke:colors[p],'stroke-width':2.4}
    if(p==='Partner') put('circle',{cx,cy,r:4,...attrs})
    else put('rect',{x:cx-4,y:cy-4,width:8,height:8,transform:'rotate('+(p==='Buy'?45:0)+' '+cx+' '+cy+')',...attrs})
  }
  const end = spread(paths.map(p=>({p,y:y(result.scores[p])})),top+9,bottom-8,small?35:41)
  for (const {p,y:pos} of end) {
    const cy = y(result.scores[p]), color=colors[p], tx=right+(small?16:26)
    line(right,cy,tx-5,pos,color,1.1)
    put('circle',{cx:right,cy,r:small?3:4,fill:color})
    text(tx,pos-2,p,color,small?11:14,'start',650)
    text(tx,pos+(small?11:15),amount(result.scores[p]),color,small?11:14)
  }
  const legend = document.createElement('div')
  legend.className = 'legend'
  for (const p of ['Partner','Buy','Build'] as const) {
    const tag = document.createElement('span')
    tag.className=p
    tag.textContent=symbols[p]+' '+(p==='Buy'?'Synergy':p)+(launches[p]>60?' after M60':' M'+launches[p])
    legend.append(tag)
  }
  host.append(legend)
  return changed
}
