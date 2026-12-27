-- Read-only deployment verification for migration 20270111100000.
-- Every result must be true. No customer, payment, or order data is read.
WITH private_functions(signature, service_required) AS (
  VALUES
    ('public.place_storefront_order(text,jsonb,jsonb,text,text,text,uuid)', false),
    ('public.place_storefront_order(text,jsonb,jsonb,text,text,text,uuid,text,text,text)', false),
    ('public.place_storefront_order(text,jsonb,jsonb,text,text,text,uuid,text,text,text,uuid)', false),
    ('public.place_storefront_order_core(text,jsonb,jsonb,text,text,text,uuid,text,text,text)', false),
    ('public.place_storefront_order_internal_20260710(text,jsonb,jsonb,text,text,text,uuid)', false),
    ('public.reconcile_verified_tap_order(uuid,uuid,text,text)', true),
    ('public.reconcile_verified_tap_order(uuid,uuid,text,text,numeric,text)', true),
    ('public.list_tap_reconciliation_candidates(timestamptz,integer)', true)
), private_oids AS (
  SELECT to_regprocedure(signature) AS oid, service_required
  FROM private_functions
), current_order AS (
  SELECT to_regprocedure('public.place_storefront_order(text,jsonb,jsonb,text,text,text,uuid,text,text,text,uuid,numeric,text,text)') AS oid
)
SELECT
  EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20270111100000') AS migration_applied,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'tap_terminal_failure_reference' AND data_type = 'text') AS terminal_failure_column_present,
  (SELECT bool_and(oid IS NOT NULL) FROM private_oids) AS private_functions_present,
  (SELECT bool_and(COALESCE(NOT has_function_privilege('anon', oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', oid, 'EXECUTE'), false)) FROM private_oids) AS private_functions_blocked_for_browsers,
  (SELECT bool_and(COALESCE(has_function_privilege('service_role', oid, 'EXECUTE'), false)) FROM private_oids WHERE service_required) AS payment_functions_available_to_server,
  (SELECT COALESCE(has_function_privilege('anon', oid, 'EXECUTE') AND has_function_privilege('authenticated', oid, 'EXECUTE'), false) FROM current_order) AS current_checkout_available_to_browsers;
