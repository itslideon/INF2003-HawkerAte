"""MariaDB connection using DB_* values from the repo-root .env."""

import os
from pathlib import Path

import mysql.connector
from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(REPO_ROOT / ".env")


def get_conn():
    # Singapore clock for DATE/HOUR/CURDATE so owner "today" and admin peak_hour
    # match the Mongo $hour timezone Asia/Singapore aggregations.
    return mysql.connector.connect(
        host=os.environ.get("DB_HOST", "localhost"),
        port=int(os.environ.get("DB_PORT", "3306")),
        user=os.environ.get("DB_USER", "root"),
        password=os.environ.get("DB_PASSWORD", ""),
        database=os.environ.get("DB_NAME", "hawkerate"),
        init_command="SET time_zone = '+08:00'",
    )
