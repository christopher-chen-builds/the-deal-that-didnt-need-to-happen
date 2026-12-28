"""Independent present-value check using annuity factors, without simulating paths."""
import json
from math import isclose
from pathlib import Path
import sys

file = Path(__file__).with_name("snapshots.json")
baseline = dict(price=8, buildDelay=12, share=45, integration=1.2, synergyDelay=4,
                synergy=.25, buildChance=75, partnerChance=90, buyChance=80, rate=12, demand=100)
examples = {
    "Original case": {}, "Lower purchase price": {"price": 5},
    "Build delay": {"buildDelay": 24}, "Expensive integration": {"integration": 5},
    "In-house advantage": {"buildDelay": 5, "buildChance": 95}, "Low demand": {"demand": 8},
    "No discount": {"rate": 0}, "No integration": {"buyChance": 0},
    "After horizon": {"synergyDelay": 60, "buildDelay": 60},
    "No contribution": {"demand": 0, "integration": 8},
    "Walk tie": {"demand": 0, "integration": 0, "price": 0},
    "High rate": {"rate": 50, "share": 100, "buildChance": 0, "synergyDelay": 59},
}


def check(price, buildDelay, share, integration, synergyDelay, synergy, buildChance,
          partnerChance, buyChance, rate, demand):
    r = (1 + rate / 100) ** (1 / 12) - 1

    def pv(delay):
        months = 60 - delay
        factor = (1 - (1 + r) ** -months) / r / (1 + r) ** delay if r else months
        return factor * demand / 100

    build = .30 * pv(buildDelay) * buildChance / 100 - 4.8
    partner = .30 * (100 - share) / 100 * pv(2) * partnerChance / 100 - .8
    cash = .1 * pv(0) + synergy * pv(synergyDelay) * buyChance / 100 - integration
    return {"Build": build, "Partner": partner, "Buy": cash - price, "Walk away": 0,
            "threshold": cash - max(0, build, partner)}


if __name__ == "__main__":
    results = {name: {"inputs": baseline | diff, "expected": check(**(baseline | diff))}
               for name, diff in examples.items()}
    if sys.argv[1:] == ["--record"]:
        file.write_text(json.dumps(results, indent=2) + "\n")
    saved = json.loads(file.read_text())
    assert results.keys() == saved.keys()
    for name, case in results.items():
        assert case["inputs"] == saved[name]["inputs"]
        for key, value in case["expected"].items():
            assert isclose(value, saved[name]["expected"][key], abs_tol=1e-9, rel_tol=0), (name, key)
    print(f"Independent annuities agree for {len(saved)} snapshots.")
