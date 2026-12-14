\set ON_ERROR_STOP on
\timing on

-- Reproductible : même graine, même date de référence → mêmes données à chaque rejeu
SELECT setseed(0.42);

DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS customers;

-- Tables sans clé primaire : on la crée APRÈS le chargement (plus rapide)
CREATE TABLE customers (
  id bigint NOT NULL,
  email text NOT NULL,
  country text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE orders (
  id bigint NOT NULL,
  customer_id bigint NOT NULL,
  status text NOT NULL,
  amount numeric(12,2) NOT NULL,
  created_at timestamptz NOT NULL
);

-- 100 000 clients
INSERT INTO customers (id, email, country, created_at)
SELECT
  g,
  'user' || g || '@example.com',
  (ARRAY['CD','FR','BE','US','NG','KE','CA','SN','CI','MA'])[1 + floor(r1 * 10)::int],
  timestamptz '2026-12-01' - r2 * interval '3 years'
FROM (
  SELECT g, random() AS r1, random() AS r2
  FROM generate_series(1, 100000) AS g
) s;

-- 10 000 000 commandes
INSERT INTO orders (id, customer_id, status, amount, created_at)
SELECT
  g,
  1 + floor(r1 * 100000)::bigint,
  CASE
    WHEN r2 < 0.70 THEN 'delivered'
    WHEN r2 < 0.85 THEN 'shipped'
    WHEN r2 < 0.95 THEN 'pending'
    ELSE 'cancelled'
  END,
  round((5 + r3 * 495)::numeric, 2),
  timestamptz '2026-12-01' - r4 * interval '2 years'
FROM (
  SELECT g, random() AS r1, random() AS r2, random() AS r3, random() AS r4
  FROM generate_series(1, 10000000) AS g
) s;

-- Clés primaires et clé étrangère, ajoutées après le chargement
SET maintenance_work_mem = '256MB';
ALTER TABLE customers ADD PRIMARY KEY (id);
ALTER TABLE orders ADD PRIMARY KEY (id);
ALTER TABLE orders ADD CONSTRAINT orders_customer_fk
  FOREIGN KEY (customer_id) REFERENCES customers (id);

-- Statistiques + visibility map
VACUUM (ANALYZE) customers;
VACUUM (ANALYZE) orders;

-- Rapport final
SELECT 'customers' AS table_name, count(*) AS row_count,
       pg_size_pretty(pg_relation_size('customers')) AS table_size,
       pg_size_pretty(pg_indexes_size('customers')) AS index_size,
       pg_size_pretty(pg_total_relation_size('customers')) AS total_size
FROM customers
UNION ALL
SELECT 'orders', count(*),
       pg_size_pretty(pg_relation_size('orders')),
       pg_size_pretty(pg_indexes_size('orders')),
       pg_size_pretty(pg_total_relation_size('orders'))
FROM orders;