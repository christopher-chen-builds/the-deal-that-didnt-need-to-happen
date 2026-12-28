# The Deal That Didn’t Need to Happen

A client wants to see the kitchen in walnut. The designer has to export the room and rebuild the lighting in another tool. Should the software team build a live preview, license a plug-in, buy a renderer with paying subscribers or keep the existing workflow? An independent experiment by Christopher Chen.

![At a $5m purchase price, Buy finishes at $6.69m and beats Partner by $1.02m. A dashed line shows the original $3.69m Buy outcome.](docs/desktop.png)

[Phone view](docs/mobile.png) · [Share image](docs/share.png) · [Sources and licenses](docs/sources.md)

## Run locally

Use Node.js 22.14 or later with npm. Tests also need Python 3.10+ and an installed Chrome browser. Set the environment variable `CHROME` to a Chromium executable if needed.

```sh
npm ci --ignore-scripts
npm run build
npm start
```

Open the printed loopback address. The server chooses a free port and serves the static `dist/` directory under a project subdirectory. All assets are local. No backend or runtime packages are required.

## Try a reversal

Pick Partner. Lower the purchase price from $8m to $5m and compare the new path with the dashed original. Pin the price and switch to Expensive integration. The $5m price stays pinned. The integration bill rises to $5m and Partner wins again. Direct edits and map selections update pinned values. Reselect a preset to reset only the unpinned inputs. Restore original clears all pins. Start over returns to the vote.

The map samples seven prices and nine integration delays. Arrow keys move among cells and Enter applies one. The text beside it checks the full range of whole-month delays at the current price. All assumptions includes the discount rate and success probabilities.

## What would overturn the result?

Change one assumption at a time from the original case.

- **Price.** The ceiling rounds to $6.02m. The slider moves in $0.05m steps. Buy wins at $6.00m and Partner wins at $6.05m. At a $5m price, delaying integration from nine to ten months hands the lead back to Partner.
- **Vendor terms.** Partner wins at a 61% vendor share. At 62%, the team keeps too little of each preview subscription and Buy wins.
- **Demand.** At 12% of forecast, even the cheapest launch loses money. At 13%, Partner clears zero. The Low demand preset goes further to 8%, where even a free acquisition cannot cover integration.

The headline compares the top two choices. The price explanation always compares Buy with the best other choice. Those gaps differ when Buy finishes third or fourth.

## Reproduce the original case

All amounts are fictional USD millions. Month 0 holds only costs. An active month pays at its end through month 60. A delay of 12 means the first payment arrives in month 13.

| Route | Cost now | Monthly cash on success | Probability | Monthly cash on failure |
| --- | ---: | --- | ---: | --- |
| Build | 4.8 | 0.30 from month 13 | 75% | 0 |
| Partner | 0.8 | 0.30 × 55% from month 3 | 90% | 0 |
| Buy | 8 + 1.2 | 0.10 from month 1 plus 0.25 from month 5 | 80% | 0.10 from month 1 |
| Walk away | 0 | 0 | — | 0 |

Partner shares 45% of distributable contribution after costs. Integration success affects only the extra 0.25. Demand scales every monthly amount, including standalone cash. The original demand is 100%.

Set `r = (1 + 0.12)^(1/12) − 1`. For each month t, weight the two branch cash flows by their probabilities, divide once by `(1 + r)^t`, and add to the running balance that starts at minus cost. Rank the four ending balances using unrounded numbers. Values within $0.000000001m count as tied.

Partner earns 0.1485 per expected active month. Its NPV is `0.1485 × (1 − (1+r)^−58) / (r × (1+r)^2) − 0.8 = 5.676962`. Build earns 2.916663 and Buy earns 3.694962. The break-even price is standalone PV plus expected synergy PV less integration and the best alternative including zero, or `4.558779 + 8.336182 − 1.2 − 5.676962 ≈ 6.018`.

At 0% discount the hand checks are `48 × 0.225 − 4.8 = 6`, `58 × 0.1485 − 0.8 = 7.813` and `60 × 0.10 + 56 × 0.20 − 9.2 = 8`. The model excludes terminal value, taxes, financing, partial success and changes in monthly economics. It is a fictional exercise without market data or investment advice.

## Check the work

```sh
npm test
npm run capture
```

The first command rebuilds, checks TypeScript results against [shared fixtures](tests/snapshots.json), independently verifies them with Python annuity factors, and drives a temporary Chrome profile through the app. The second reruns browser checks and replaces the three PNGs. It uses the same controls as a visitor. Appearance can vary with installed system fonts.

Original work is available under the [MIT license](LICENSE).
