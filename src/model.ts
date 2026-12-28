export const paths = ['Build', 'Partner', 'Buy', 'Walk away'] as const
export type Path = typeof paths[number]
export const horizon = 60
export const tolerance = 1e-9

// Percentages use whole percentage points. Delays count full months before launch.
export const limits = {
  price: [0, 18, 0.05], buildDelay: [0, 60, 1], share: [0, 100, 1],
  integration: [0, 12, 0.05], synergyDelay: [0, 60, 1], synergy: [0, 0.6, 0.01],
  buildChance: [0, 100, 1], partnerChance: [0, 100, 1], buyChance: [0, 100, 1],
  rate: [0, 50, 1], demand: [0, 150, 1]
} as const
export type Key = keyof typeof limits
export type Inputs = Record<Key, number>
export const keys = Object.keys(limits) as Key[]
export const base: Readonly<Inputs> = Object.freeze({
  price: 8, buildDelay: 12, share: 45, integration: 1.2, synergyDelay: 4, synergy: 0.25,
  buildChance: 75, partnerChance: 90, buyChance: 80, rate: 12, demand: 100
})
export const cases: Record<string, Partial<Inputs>> = {
  'Original case': {}, 'Lower purchase price': { price: 5 },
  'Build delay': { buildDelay: 24 }, 'Expensive integration': { integration: 5 },
  'In-house advantage': { buildDelay: 5, buildChance: 95 },
  'Low demand': { demand: 8 }
}
export function validate(input: Inputs) {
  for (const k of keys) {
    const [min, max, step] = limits[k]
    const n = input[k]
    if (!Number.isFinite(n) || n < min || n > max ||
        Math.abs(n / step - Math.round(n / step)) > 1e-8) throw new RangeError(k)
  }
}
export interface Outcome {
  cost: number
  fixed: number
  benefit: number
  success: number
  failure: number
  npv: number
  trace: number[]
}
export function leaders(scores: Record<Path, number>): Path[] {
  const high = Math.max(...paths.map(p => scores[p]))
  return paths.filter(p => high - scores[p] <= tolerance)
}

export function evaluate(input: Inputs) {
  validate(input)
  const monthly = Math.expm1(Math.log1p(input.rate / 100) / 12)
  const scale = input.demand / 100
  const discount = Array.from({ length: horizon + 1 }, (_, t) => (1 + monthly) ** -t)
  function project(cost: number, delay: number, cash: number, chance: number, standalone = 0): Outcome {
    const trace = [-cost]
    let fixed = 0, upside = 0
    for (let t = 1; t <= horizon; t++) {
      fixed += standalone * scale * discount[t]
      if (t > delay) upside += cash * scale * discount[t]
      trace.push(fixed + upside * chance / 100 - cost)
    }
    const failure = fixed - cost
    return { cost, fixed, benefit: upside * chance / 100, success: failure + upside,
      failure, npv: trace[horizon], trace }
  }
  const rows = {
    Build: project(4.8, input.buildDelay, 0.30, input.buildChance),
    Partner: project(0.8, 2, 0.30 * (1 - input.share / 100), input.partnerChance),
    Buy: project(input.price + input.integration, input.synergyDelay, input.synergy, input.buyChance, 0.10),
    'Walk away': project(0, 0, 0, 0)
  }
  const scores = { Build: rows.Build.npv, Partner: rows.Partner.npv, Buy: rows.Buy.npv, 'Walk away': 0 }
  const bestOther = Math.max(scores.Build, scores.Partner, 0)
  const ceiling = rows.Buy.fixed + rows.Buy.benefit - input.integration - bestOther
  const threshold = Math.abs(ceiling) <= tolerance ? 0 : ceiling
  const lost = (delay: number, cash: number, chance: number) =>
    discount.slice(1, delay + 1).reduce((s, d) => s + d * cash * scale * chance / 100, 0)
  return { rows, scores, winners: leaders(scores), threshold, monthly,
    buildLost: lost(input.buildDelay, 0.30, input.buildChance),
    synergyLost: lost(input.synergyDelay, input.synergy, input.buyChance) }
}
export type Result = ReturnType<typeof evaluate>

// Cross the true indifference point by at least one tolerance unit. The rounded
// display price can fall between slider stops or coincide with the current ask.
export function reversalPrice(threshold: number, price: number) {
  const [min,max,step] = limits.price
  const next = price > threshold + tolerance
    ? Math.ceil((threshold - tolerance) / step) - 1
    : Math.floor((threshold + tolerance) / step) + 1
  const target = Number((next * step).toFixed(2))
  return target >= min && target <= max ? target : null
}
