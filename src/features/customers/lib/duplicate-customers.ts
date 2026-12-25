import { samePhone } from "@/lib/phone";

/**
 * Two records with one phone number are one customer whose orders, points and measurements are
 * split between them. A number is compared in its one form (`src/lib/phone.ts`), so records kept
 * before numbers were written alike are found too.
 */
export type MergeableCustomer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  auth_user_id: string | null;
  created_at: string;
};

export type DuplicatePair<T extends MergeableCustomer = MergeableCustomer> = {
  keep: T;
  remove: T;
};

/** The record to keep: the one with an account, then the one with more orders, then the older. */
function better(
  a: MergeableCustomer,
  b: MergeableCustomer,
  ordersOf: (id: string) => number,
): number {
  if (Boolean(a.auth_user_id) !== Boolean(b.auth_user_id)) return a.auth_user_id ? -1 : 1;
  return ordersOf(b.id) - ordersOf(a.id) || a.created_at.localeCompare(b.created_at);
}

/**
 * The pairs to make one, each naming the record that stays. Three records of one number give two
 * pairs with the same record kept. Two records that each have an account are two people sharing a
 * phone (the database refuses them), so they are left out.
 */
export function duplicatePairs<T extends MergeableCustomer>(
  customers: readonly T[],
  ordersOf: (id: string) => number,
): DuplicatePair<T>[] {
  const groups: T[][] = [];
  for (const customer of customers) {
    if (!customer.phone?.trim()) continue;
    const group = groups.find((g) => samePhone(g[0].phone, customer.phone));
    if (group) group.push(customer);
    else groups.push([customer]);
  }
  return groups.flatMap((group) => {
    const [keep, ...rest] = [...group].sort((a, b) => better(a, b, ordersOf));
    return rest
      .filter((other) => !(keep.auth_user_id && other.auth_user_id))
      .map((remove) => ({ keep, remove }));
  });
}

/** Why a merge was refused, in the reader's language; null for a reason not known here. */
export function mergeRefusal(message: string, isAr: boolean): string | null {
  if (message.includes("BOTH_HAVE_ACCOUNTS")) {
    return isAr
      ? "لكل سجل حساب خاص به، فهما شخصان مختلفان ولا يمكن دمجهما."
      : "Each record has its own account, so they are two people and cannot be merged.";
  }
  if (message.includes("CUSTOMER_NOT_FOUND")) {
    return isAr
      ? "لم يعد أحد السجلين موجودًا. حدّث الصفحة."
      : "One of the records is gone. Refresh the page.";
  }
  if (message.includes("NOT_ALLOWED")) {
    return isAr ? "ليست لديك صلاحية دمج العملاء." : "You may not merge customers.";
  }
  return null;
}
