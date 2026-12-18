SELECT * FROM orders
WHERE (created_at, id) < (timestamptz '2026-11-16 15:35:51.0144+00', 3742541)
ORDER BY created_at DESC, id DESC 
LIMIT 20;