\timing on 
DROP MATERIALIZED VIEW IF EXISTS monthly_customer_totals;

CREATE MATERIALIZED VIEW monthly_customer_totals AS
SELECT customer_id,
       date_trunc('month', created_at) AS month,
       sum(amount) AS total
FROM orders
GROUP BY customer_id, month;

-- Obligatoire pour REFRESH ... CONCURRENTLY, et utile pour les recherches par client
CREATE UNIQUE INDEX ON monthly_customer_totals (customer_id, month);
ANALYZE monthly_customer_totals;