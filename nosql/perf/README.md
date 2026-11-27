# Speed test

Same reads in MariaDB and Mongo. **Not** a 50k load test — this is the data we actually demo with.

```bash
python nosql/perf/speed_test.py
```

Needs `.env` (`DB_*`, `MONGO_URI` / `MONGO_DB`). Median of 21 runs after 2 warmups.

## Run on 28 Nov 2026 (Lideon's laptop)

MariaDB **local**. MongoDB **Atlas M0** (network hop). Payment rows: SQL **206**, Mongo **212** (shared cluster has extra test events). Live reviews: **2**.

| Read | Rows | MariaDB (ms) | MongoDB (ms) |
|---|---|---|---|
| Takings per stall (`GROUP BY` / `$group`) | 206 / 212 | 0.64 | 12.20 |
| Payments by hour (`HOUR` +08:00 / `$hour` Asia/Singapore) | 206 / 212 | 0.47 | 15.57 |
| Comment search (`$text` on `reviews`) | 2 | — | 5.30 |

SQL has **no review comments** (Mongo-only collection), so Table 8 “LIKE vs text index” is not the same data. We timed Mongo `$text` only.

`EXPLAIN` on both SQL reads: full scan of `payment` (~204 rows), nested loop to `orders` PK. Indexes exist (`idx_orders_stall_created`, etc.) but at this size the optimizer does not need them.

## How to read this

MariaDB looks faster here because it is on localhost and the set is small. Atlas time is mostly **round-trip**, not “Mongo cannot group”. Say that in the report. A same-machine test at tens of thousands of rows would be a different experiment (optional; not required for the demo).

Do not paste reconcile 210 / $1,683 from an old screenshot. Re-run `GET /analytics/payments/reconcile` if you quote a match.
