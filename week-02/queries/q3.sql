SELECT customer_id, date_trunc('month', created_at) AS month, sum(amount) AS total
FROM orders
WHERE created_at >= timestamptz '2026-12-01' - interval '12 months'
GROUP BY customer_id, month;