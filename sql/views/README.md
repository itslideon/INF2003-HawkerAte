# Views

Run after `schema/01_core.sql` and `schema/02_fintech.sql` (and `03_split.sql` / `04_queue.sql` where those tables are referenced). Empty result or zeros mean no paid orders yet — the UI must not invent totals. Then apply `sql/indexes.sql`.

`GET /stalls/:id/takings` and `GET /settlement` read the owner views. `GET /centres/:id/admin-summary` and `GET /investor/rank` read the admin / investor views.

| File | What it’s for |
|------|----------------|
| `v_daily_settlement.sql` | Daily sales, average ticket by cuisine, cash vs PayNow |
| `v_owner_takings.sql` | Totals for a stall owner dashboard |
| `v_admin_centre_compare.sql` | Stalls in one centre: revenue, grade, peak hour, refund flag |
| `v_investor_rank.sql` | Compare centres (takings, cashless %, grade). Read-only |
