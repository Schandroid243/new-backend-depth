SELECT * FROM orders
WHERE status = 'pending' AND created_at >= timestamptz '2026-12-01' - interval '7 days';