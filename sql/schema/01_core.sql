-- =====================================================
-- 01_core.sql
-- Centres, stalls, menu, customers, wallets.
-- Orders / payments / ledger are in 02_fintech.sql.
-- =====================================================

CREATE TABLE hawker_centre (
    centre_id       INT AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    address         VARCHAR(255) NOT NULL,
    postal_code     VARCHAR(10),
    latitude        DECIMAL(9,6),
    longitude       DECIMAL(9,6),
    -- stall_count is NOT stored here — derive live via
    -- SELECT COUNT(*) FROM stall WHERE centre_id = ? AND is_deleted = 0
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE stall (
    stall_id        INT AUTO_INCREMENT PRIMARY KEY,
    centre_id       INT NOT NULL,
    name            VARCHAR(150) NOT NULL,
    cuisine_type    VARCHAR(100),
    grade           CHAR(1),
    -- hours: both set or both NULL (CHECK below)
    open_time       TIME,
    close_time      TIME,
    is_deleted      TINYINT(1) NOT NULL DEFAULT 0,      -- soft delete only, never hard-delete a stall
    deleted_at      TIMESTAMP NULL,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_stall_centre FOREIGN KEY (centre_id) REFERENCES hawker_centre(centre_id),
    CONSTRAINT chk_stall_grade CHECK (grade IN ('A','B','C','D') OR grade IS NULL),
    CONSTRAINT chk_stall_hours CHECK (
        (open_time IS NULL AND close_time IS NULL)
        OR (open_time IS NOT NULL AND close_time IS NOT NULL AND close_time > open_time)
    )
) ENGINE=InnoDB;

CREATE TABLE menu_item (
    menu_item_id    INT AUTO_INCREMENT PRIMARY KEY,
    stall_id        INT NOT NULL,
    name            VARCHAR(150) NOT NULL,
    price           DECIMAL(10,2) NOT NULL,
    is_available    TINYINT(1) NOT NULL DEFAULT 1,
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_menu_item_stall FOREIGN KEY (stall_id) REFERENCES stall(stall_id),
    CONSTRAINT chk_menu_item_price CHECK (price > 0)
) ENGINE=InnoDB;

CREATE TABLE customer (
    customer_id     INT AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150),                       -- NULL allowed = guest
    email           VARCHAR(255) UNIQUE,
    -- no password column; login is simulated in the UI
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE wallet (
    wallet_id       INT AUTO_INCREMENT PRIMARY KEY,
    customer_id     INT NOT NULL UNIQUE,                -- UNIQUE enforces the 1-1 with customer
    balance         DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_wallet_customer FOREIGN KEY (customer_id) REFERENCES customer(customer_id),
    CONSTRAINT chk_wallet_balance CHECK (balance >= 0)
    -- live app changes balance only together with a ledger_entry row
) ENGINE=InnoDB;

