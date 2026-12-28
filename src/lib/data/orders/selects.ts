/**
 * Column lists for admin order screens. One list per use, shared by every
 * screen that shows that use, so a cache entry always holds the same shape.
 * Each list must match its row type in `types.ts`.
 */

/**
 * The orders queue (office and courier). An order placed for a booking carries
 * it (its start decides when the appointment can be completed), and an order whose piece is out
 * for an alteration says so (`alterations`). Type: `OrderListRow`.
 */
export const ORDER_LIST_SELECT =
  "*, customers(*), order_items(*), bookings(id, reference, status, event_date, starts_at, ends_at, deposit_amount, location), alterations:order_alterations!order_alterations_source_order_id_fkey(status)";

/**
 * The order editor, with the delivery address the order points at and the changes made to its
 * lines after it was placed (`order_line_revisions`, order and finance staff only: anyone else
 * reads none). Type: `OrderDetail`.
 */
export const ORDER_DETAIL_SELECT =
  "*, customers(*), order_items(*), bookings(id, reference, status, event_date, starts_at, ends_at, deposit_amount, location), shipping_address:customer_addresses!orders_shipping_address_id_fkey(*), line_revisions:order_line_revisions(id, order_item_id, revision, changes, note, changed_by, changed_at, told_supplier_at)";

/**
 * The dashboard's orders (`fetchDashboardOrders`): money, what was collected, status,
 * reconciliation and the cost snapshot of every line. Type: `OrderFinanceRow`.
 * The dashboard also stages each order with `getOrderWorkflow`, which needs the way it is
 * fulfilled and, for an appointment, when its booking starts: without them an appointment
 * is counted as a parcel to prepare. Staff on "Today's work" read the same rows: how long an
 * order has waited (`stage_changed_at`, else `updated_at`) and whether a transfer receipt waits
 * to be checked (`benefit_receipt_key`).
 */
export const ORDER_FINANCE_SELECT =
  "id, invoice_number, created_at, updated_at, stage_changed_at, requested_date, requested_slot, delivered_at, completed_at, currency, total, status, fulfillment_status, fulfillment_method, payment_status, payment_method, benefit_receipt_key, reconciliation_status, advance_paid, customer_id, customer_name_snapshot, customer_email_snapshot, customer_phone_snapshot, customers(name), bookings(id, starts_at), order_items(id, description, product_id, variant_id, quantity, unit_price, unit_cost, line_total, packaging_cost_snapshot, location, customizations, custom_field_values, selected_variant)";

/** The dashboard's latest-orders feed. Type: `OrderRecentRow`. */
export const ORDER_RECENT_SELECT =
  "id, invoice_number, created_at, currency, total, status, fulfillment_status, fulfillment_method, payment_status, customer_name_snapshot, customer_email_snapshot, customer_phone_snapshot, customers(name)";

/** The cash-flow tab's latest orders to reconcile. Type: `OrderReconciliationRow`. */
export const ORDER_RECONCILIATION_SELECT =
  "id, invoice_number, created_at, total, status, payment_status, payment_method, reconciliation_status, customer_name_snapshot, customers(name)";

/** Cost of goods sold per order line, for the expenses page. Type: `OrderCogsRow`. */
export const ORDER_COGS_SELECT =
  "id, invoice_number, created_at, currency, total, payment_method, status, fulfillment_status, order_items(id, description, quantity, unit_price, unit_cost, line_total, variant_id, product_id, packaging_cost_snapshot)";
