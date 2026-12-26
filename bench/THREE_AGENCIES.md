# Adding two more agencies: tested twice, failed twice, not live

The live agent checks consumer products against the CPSC's recalls. I built a version that also reads NHTSA recalls (child seats, tires, vehicle gear) and FDA recalls (food, supplements, medicine sold without a prescription). It had to pass a test before going live. It did not pass, so it is not live.

Each test had 60 listings of recalled things and 60 of things that are not recalled, on recalls kept apart while building. The marks were written and committed before each run. Each was run once.

| | Found, of 60 | False alarms, of 60 | Allowed | |
|---|---|---|---|---|
| First test | 59 | **8** | 3 | failed |
| The one retest, on other recalls | 57 | **5** | 3 | failed |

It passed the other four marks both times, and it beat matching titles, which found 38 and 32 with 20 false alarms each time. One missed mark is still a fail.

**Why.** Of the 13 false alarms, 11 were listings of a recalled product from another date, lot, size or part number, and the agent did not clear them. The other 2 were a different product or pack size from the same maker. After the first test I changed how it reads those facts, and allowed one retest with the same marks. There is no third test. Some parts look better than others in these answers, but picking one after seeing them would be a guess.

**What the numbers leave out.** Claude wrote the listings from the notices, without seeing the code. They are not real shop listings.

The code, the rules, every case and every answer are on the branch [`three-agencies`](https://github.com/anudeep-bonagiri/probation/tree/three-agencies). Rules and listings were committed before each run: `3e5ff07` and `f104258`, then `fb61355` and `a940432`. Results: `2e2cf6b` and `1888a88`.
