CREATE OR REPLACE FUNCTION bench(q text, n int DEFAULT 20)
RETURNS TABLE (p50_ms numeric, p95_ms numeric, max_ms numeric)
LANGUAGE plpgsql AS $$ 
DECLARE
    t0 timestamptz;
    samples float8[] := '{}';
BEGIN
    FOR i IN 1..n LOOP
        t0 := clock_timestamp();
        EXECUTE q;
        samples := samples || extract(epoch FROM clock_timestamp() - t0)::float8 * 1000;
    END LOOP;
    RETURN QUERY
    SELECT round(percentile_cont(0.50) WITHIN GROUP (ORDER BY s)::numeric, 1),
           round(percentile_cont(0.95) WITHIN GROUP (ORDER BY s)::numeric, 1),
           round(max(s)::numeric, 1)
    FROM unnest(samples) AS s;
END $$;