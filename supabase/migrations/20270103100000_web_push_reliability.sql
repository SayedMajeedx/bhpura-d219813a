-- Order alerts that are not lost (the owner's request of 2026-12-04: the installed admin's alerts
-- must always arrive, on Android and on iPhone). The push sender (`send-mobile-push`) sent each
-- event to the installed admins once, on its first attempt only, so:
--   * a push service that failed that minute (busy, down, slow to answer) lost the alert for good,
--     with nothing recorded anywhere;
--   * a device its push service had dropped (410 or 404) was deleted, and the next time the admin
--     opened it gave the store the same dead subscription again, so its alerts looked on and never
--     came.
-- Now:
--   1. each event's delivery to each device is kept (`web_push_deliveries`): a failed delivery is
--      sent again on the event's next attempt, and a delivered one is never sent twice;
--   2. a device its push service dropped is kept and marked (`gone_at`): the sender skips it, and
--      the device, reading its own state (`web_push_device_state`), takes a new subscription with
--      the same choices;
--   3. a device keeps its last failure (`last_failed_at`, `last_error`), which its alerts card says.

-- 1. What the platform knows of each device's deliveries.
ALTER TABLE public.web_push_subscriptions
  ADD COLUMN IF NOT EXISTS gone_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_failed_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_error text;
ALTER TABLE public.web_push_subscriptions
  DROP CONSTRAINT IF EXISTS web_push_subscriptions_last_error_length;
ALTER TABLE public.web_push_subscriptions
  ADD CONSTRAINT web_push_subscriptions_last_error_length
  CHECK (last_error IS NULL OR length(last_error) <= 300);

-- 2. Each event's delivery to each device, written by the sender alone.
CREATE TABLE IF NOT EXISTS public.web_push_deliveries (
  event_id uuid NOT NULL REFERENCES public.push_notification_events(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES public.web_push_subscriptions(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'gone')),
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts >= 1),
  last_status integer,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, subscription_id)
);
CREATE INDEX IF NOT EXISTS web_push_deliveries_subscription_idx
  ON public.web_push_deliveries (subscription_id);
ALTER TABLE public.web_push_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.web_push_deliveries FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.web_push_deliveries TO service_role;

-- 3. The sender delivers only to a device its push service still has. The live function
-- (pg_get_functiondef, 2026-12-04) with `s.gone_at IS NULL` added.
CREATE OR REPLACE FUNCTION public.web_push_targets(p_brand_id uuid, p_event_type text)
RETURNS TABLE (id uuid, endpoint text, p256dh text, auth text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT s.id, s.endpoint, s.p256dh, s.auth
    FROM public.web_push_subscriptions s
    JOIN public.profiles p ON p.id = s.user_id
   WHERE s.brand_id = p_brand_id
     AND s.gone_at IS NULL
     AND COALESCE((s.preferences ->> p_event_type)::boolean, false)
     AND p.status = 'active'
     AND (
       p.role = 'super_admin'
       OR (p.brand_id = p_brand_id
           AND (p.role IN ('admin', 'brand_admin') OR jsonb_exists(p.permissions, 'manage_orders')))
     );
$$;
REVOKE ALL ON FUNCTION public.web_push_targets(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.web_push_targets(uuid, text) TO service_role;

-- 4. A subscription given again is live again. The live function (pg_get_functiondef, 2026-12-04)
-- with the mark and the last failure cleared on conflict.
CREATE OR REPLACE FUNCTION public.register_web_push_subscription(
  p_brand_id uuid,
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_device_name text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF NOT public.can_access_brand(p_brand_id) OR NOT public.has_permission('manage_orders') THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED';
  END IF;
  INSERT INTO public.web_push_subscriptions (user_id, brand_id, endpoint, p256dh, auth, device_name)
  VALUES (auth.uid(), p_brand_id, p_endpoint, p_p256dh, p_auth, NULLIF(left(trim(p_device_name), 180), ''))
  ON CONFLICT (endpoint) DO UPDATE SET
    user_id = EXCLUDED.user_id, brand_id = EXCLUDED.brand_id, p256dh = EXCLUDED.p256dh,
    auth = EXCLUDED.auth, device_name = EXCLUDED.device_name, updated_at = now(),
    gone_at = NULL, last_failed_at = NULL, last_error = NULL
  RETURNING id INTO v_id;
  RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.register_web_push_subscription(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_web_push_subscription(uuid, text, text, text, text) TO authenticated;

-- 5. A device's own state, for its alerts card and for keeping it alive: its choices, whether its
-- push service dropped it, and its last delivery and failure. The caller's own subscription only.
CREATE OR REPLACE FUNCTION public.web_push_device_state(p_endpoint text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object(
           'choices', s.preferences,
           'gone', s.gone_at IS NOT NULL,
           'last_sent_at', s.last_sent_at,
           'last_failed_at', s.last_failed_at,
           'last_error', s.last_error
         )
    FROM public.web_push_subscriptions s
   WHERE s.endpoint = p_endpoint AND s.user_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.web_push_device_state(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.web_push_device_state(text) TO authenticated;
