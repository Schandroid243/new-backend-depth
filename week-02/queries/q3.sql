SELECT customer_id, month, total 
FROM monthly_customer_totals
WHERE month >= timestamptz '2026-12-01' - interval '12 months';