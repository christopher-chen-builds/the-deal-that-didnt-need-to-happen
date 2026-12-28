import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { base, cases, evaluate, keys, limits, paths, reversalPrice } from '../dist/model.js'
import { amount, tableValue } from '../dist/charts.js'
const snapshots = JSON.parse(readFileSync('tests/snapshots.json'))
const near = (a, b) => assert.ok(Math.abs(a-b) < 1e-9, `${a} != ${b}`)
for (const [name, {inputs, expected}] of Object.entries(snapshots)) {
  test(name, () => {
    if (name in cases) assert.deepEqual(inputs, {...base,...cases[name]})
    const r = evaluate(inputs)
    near(r.threshold, expected.threshold)
    for (const path of paths) {
      const x = r.rows[path]
      near(x.npv, expected[path])
      near(x.fixed + x.benefit - x.cost, x.npv)
      near(x.trace[0], -x.cost)
      near(x.trace[60], x.npv)
      assert.equal(x.trace.length, 61)
    }
  })
}
test('hand check, first cash month and retained standalone', () => {
  const {Build:b, Partner:p, Buy:a} = evaluate({...base, rate:0}).rows
  near(b.npv,6); near(p.npv,7.813); near(a.npv,8)
  near(b.trace[12],-4.8); near(b.trace[13],-4.8+.225)
  near(p.trace[2],-.8); near(p.trace[3],-.8+.1485)
  near(a.trace[1],-9.1); near(a.trace[4],-8.8); near(a.trace[5],-8.5)
  near(a.failure,-3.2); near(a.success,10.8)
  near(evaluate({...base,buyChance:0}).rows.Buy.npv,evaluate(base).rows.Buy.failure)
  near(evaluate({...base,synergyDelay:60}).rows.Buy.benefit,0)
})
test('threshold equality, price sensitivity, negative price and ties', () => {
  const r = evaluate(base)
  near(r.rows.Buy.npv - evaluate({...base,price:9}).rows.Buy.npv,1)
  near(r.rows.Buy.npv + base.price - r.threshold,r.rows.Partner.npv)
  const equal = evaluate({...base,rate:0,share:100,price:10})
  near(equal.threshold,10)
  assert.deepEqual(equal.winners,['Build','Buy'])
  assert.deepEqual(evaluate({...base,demand:0,price:0,integration:0}).winners,['Buy','Walk away'])
  near(evaluate({...base,demand:0}).threshold,-1.2)
})
test('delay costs, weighted branches, distinct outcomes and invalid inputs', () => {
  const outcomes = new Set(Object.values(cases).map(diff => evaluate({...base,...diff}).winners[0]))
  assert.equal(outcomes.size,4)
  const r = evaluate(base)
  near(r.buildLost,evaluate({...base,buildDelay:0}).scores.Build-r.scores.Build)
  near(r.synergyLost,evaluate({...base,synergyDelay:0}).scores.Buy-r.scores.Buy)
  for (const [path,chance] of [['Build',.75],['Partner',.9],['Buy',.8]]) {
    const x=r.rows[path]
    near(x.npv,x.success*chance+x.failure*(1-chance))
  }
  for (const k of keys) {
    for (const value of [null,NaN,Infinity,-1,'2',limits[k][1]+1,limits[k][2]/2]) {
      assert.throws(()=>evaluate({...base,[k]:value}),RangeError)
    }
  }
})

test('the price to try is a feasible slider stop strictly across the threshold', () => {
  const ceiling=evaluate(base).threshold
  near(ceiling,6.01799982313644)
  near(reversalPrice(ceiling,8),6)
  near(reversalPrice(ceiling,5),6.05)
  near(reversalPrice(6+1e-14,8),5.95)
  near(reversalPrice(6-1e-14,5),6.05)
  assert.equal(reversalPrice(-1,8),null)
  assert.equal(reversalPrice(0,8),null)
  assert.equal(reversalPrice(18,5),null)
  for(const change of Object.values(cases)) {
    const input={...base,...change}
    const r=evaluate(input)
    const price=reversalPrice(r.threshold,input.price)
    if (price===null) continue
    const other=evaluate({...input,price})
    assert.notEqual(r.winners.includes('Buy'),other.winners.includes('Buy'))
    near(other.threshold,r.threshold)
  }
})

test('demand, partner share and integration timing can each reverse the choice', () => {
  const first=change=>evaluate({...base,...change}).winners[0]
  assert.equal(first({share:61}),'Partner')
  assert.equal(first({share:62}),'Buy')
  assert.equal(first({demand:12}),'Walk away')
  assert.equal(first({demand:13}),'Partner')
  assert.equal(first({price:5,synergyDelay:9}),'Buy')
  assert.equal(first({price:5,synergyDelay:10}),'Partner')
  const weak=evaluate({...base,demand:8,price:0})
  assert.deepEqual(weak.winners,['Walk away'])
  near(weak.threshold,weak.scores.Buy)
  const zero=evaluate({...base,price:0,rate:0,demand:20,partnerChance:0,buyChance:0})
  assert.equal(zero.threshold,0)
  assert.deepEqual(zero.winners,['Buy','Walk away'])
})

test('round symmetrically and distinguish small losses from floating-point residue', () => {
  assert.equal(amount(-1e-14),'$0.00m')
  assert.equal(amount(-.0003896),'−$390')
  assert.equal(amount(.0034),'$3,400')
  assert.equal(amount(.00000002),'$0.020')
  assert.equal(amount(-1.005),'−$1.01m')
  assert.equal(tableValue(-.0003896),'−0.00039')
  assert.equal(tableValue(-.0005),'−0.001')
  assert.equal(tableValue(-1e-14),'0.000')
})
