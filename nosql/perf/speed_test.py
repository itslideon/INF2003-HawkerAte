"""
Same reads in MariaDB and Mongo. Median of several timed runs.

Table 8 in the report:

  1. takings per stall  — SQL GROUP BY vs Mongo $group
  2. payments by hour   — SQL HOUR (session +08:00) vs Mongo $hour Asia/Singapore
  3. comment search     — reviews live in Mongo only (text index). SQL has no
     comment column; we still time Mongo, and time a LIKE on menu_item.name
     only as a "text scan" contrast, labelled separately.

Usage (repo root, .env loaded):

    python nosql/perf/speed_test.py
"""

from __future__ import annotations

import statistics
import sys
import time
from pathlib import Path

import importlib.util

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(REPO_ROOT / "backend"))

from db import get_conn  # noqa: E402  (backend/db.py — MariaDB)

_spec = importlib.util.spec_from_file_location(
    "hawkerate_mongo_db", REPO_ROOT / "nosql" / "db.py"
)
_mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)
get_mongo_db = _mod.get_db

REPEATS = 21
WARMUP = 2
SEARCH = "rice"


def median_ms(samples: list[float]) -> float:
    return round(statistics.median(samples) * 1000, 2)


def time_sql(cur, sql: str) -> list[float]:
    samples = []
    for i in range(WARMUP + REPEATS):
        t0 = time.perf_counter()
        cur.execute(sql)
        cur.fetchall()
        elapsed = time.perf_counter() - t0
        if i >= WARMUP:
            samples.append(elapsed)
    return samples


def time_mongo(fn) -> list[float]:
    samples = []
    for i in range(WARMUP + REPEATS):
        t0 = time.perf_counter()
        fn()
        elapsed = time.perf_counter() - t0
        if i >= WARMUP:
            samples.append(elapsed)
    return samples


TAKINGS_SQL = """
SELECT o.stall_id, SUM(p.amount) AS total, COUNT(*) AS n
FROM payment p
JOIN orders o ON o.order_id = p.order_id
GROUP BY o.stall_id
"""

HOUR_SQL = """
SELECT HOUR(o.created_at) AS hr, COUNT(*) AS n, SUM(p.amount) AS total
FROM payment p
JOIN orders o ON o.order_id = p.order_id
GROUP BY HOUR(o.created_at)
"""

LIKE_SQL = """
SELECT menu_item_id, name
FROM menu_item
WHERE name LIKE %s
"""


def mongo_takings(db):
    return list(
        db.payment_events.aggregate(
            [
                {"$match": {"event_type": "payment"}},
                {
                    "$group": {
                        "_id": "$stall_id",
                        "total": {"$sum": "$amount"},
                        "count": {"$sum": 1},
                    }
                },
            ]
        )
    )


def mongo_hour(db):
    return list(
        db.payment_events.aggregate(
            [
                {"$match": {"event_type": "payment"}},
                {
                    "$group": {
                        "_id": {
                            "$hour": {
                                "date": "$created_at",
                                "timezone": "Asia/Singapore",
                            }
                        },
                        "total": {"$sum": "$amount"},
                        "count": {"$sum": 1},
                    }
                },
            ]
        )
    )


def mongo_text(db, term: str):
    return list(
        db.reviews.find(
            {"is_deleted": False, "$text": {"$search": term}},
            {"score": {"$meta": "textScore"}},
        ).sort([("score", {"$meta": "textScore"})])
    )


def explain_sql(cur, sql: str) -> list[dict]:
    cur.execute("EXPLAIN " + sql)
    return list(cur.fetchall())


def run() -> None:
    conn = get_conn()
    cur = conn.cursor(dictionary=True)
    db = get_mongo_db()

    cur.execute("SELECT COUNT(*) AS n FROM payment")
    sql_n = int(cur.fetchone()["n"])
    mongo_n = db.payment_events.count_documents({"event_type": "payment"})
    review_n = db.reviews.count_documents({"is_deleted": False})
    cur.execute("SELECT COUNT(*) AS n FROM menu_item")
    menu_n = int(cur.fetchone()["n"])

    print(f"rows  payment SQL={sql_n}  Mongo={mongo_n}  reviews={review_n}  menu_item={menu_n}")
    print(f"median of {REPEATS} runs after {WARMUP} warmup\n")

    sql_takings = median_ms(time_sql(cur, TAKINGS_SQL))
    mongo_takings_ms = median_ms(time_mongo(lambda: mongo_takings(db)))

    sql_hour = median_ms(time_sql(cur, HOUR_SQL))
    mongo_hour_ms = median_ms(time_mongo(lambda: mongo_hour(db)))

    like_samples = []
    like_param = f"%{SEARCH}%"
    for i in range(WARMUP + REPEATS):
        t0 = time.perf_counter()
        cur.execute(LIKE_SQL, (like_param,))
        cur.fetchall()
        elapsed = time.perf_counter() - t0
        if i >= WARMUP:
            like_samples.append(elapsed)
    sql_like = median_ms(like_samples)

    try:
        mongo_text_ms = median_ms(time_mongo(lambda: mongo_text(db, SEARCH)))
        text_ok = True
    except Exception as exc:
        mongo_text_ms = None
        text_ok = False
        print(f"Mongo text search skipped: {exc}")

    print("| Read | Rows | MariaDB (ms) | MongoDB (ms) |")
    print("|---|---|---|---|")
    print(f"| Takings per stall | {sql_n} / {mongo_n} | {sql_takings} | {mongo_takings_ms} |")
    print(f"| Payments by hour | {sql_n} / {mongo_n} | {sql_hour} | {mongo_hour_ms} |")
    text_cell = mongo_text_ms if text_ok else "—"
    print(
        f"| Comment search (Mongo reviews `$text`; SQL has no comments) "
        f"| {review_n} | — | {text_cell} |"
    )
    print(
        f"| Name LIKE '%{SEARCH}%' on menu_item (SQL-only contrast, not the same data) "
        f"| {menu_n} | {sql_like} | — |"
    )

    print("\nEXPLAIN takings per stall")
    for row in explain_sql(cur, TAKINGS_SQL):
        print(row)
    print("\nEXPLAIN payments by hour")
    for row in explain_sql(cur, HOUR_SQL):
        print(row)

    cur.close()
    conn.close()


if __name__ == "__main__":
    run()
