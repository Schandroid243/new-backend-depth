\timing on
CREATE INDEX idx_orders_customer_create ON orders (customer_id, created_at);
CREATE INDEX idx_orders_pending_created ON orders (created_at) WHERE status ='pending';
CREATE INDEX idx_orders_Created_id ON orders (created_at, id);
ANALYZE orders;
CREATE UNIQUE INDEX idx_customers_email_lower ON customers (lower(email));
ANALYZE customers;