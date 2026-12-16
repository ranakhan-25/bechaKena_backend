/**
 * Seed catalogue (user rules, 2026-12-14): the 83 granular
 * module.action permissions with bn/en labels, built-in role
 * defaults, default sidebar menus per role and the default
 * categories. Mirrors the frontend seed config
 * (lib/config/permissions.ts, dashboard-menus.ts,
 * business-categories.ts) — the backend copy is the authority and
 * AccessService seeds these rows idempotently (missing keys only,
 * admin edits/deletes are never overwritten or resurrected).
 */
export interface PermissionSeed { key: string; nameBn: string; nameEn: string; module: string }
export const PERMISSION_CATALOGUE: PermissionSeed[] = [
  {
    "key": "business.view",
    "nameBn": "ব্যবসা দেখা",
    "nameEn": "View businesses",
    "module": "business"
  },
  {
    "key": "business.create",
    "nameBn": "নতুন ব্যবসা তৈরি",
    "nameEn": "Create new business",
    "module": "business"
  },
  {
    "key": "business.update",
    "nameBn": "ব্যবসা আপডেট",
    "nameEn": "Update business",
    "module": "business"
  },
  {
    "key": "business.delete",
    "nameBn": "ব্যবসা মুছে ফেলা",
    "nameEn": "Delete business",
    "module": "business"
  },
  {
    "key": "business.restore",
    "nameBn": "ব্যবসা রিস্টোর",
    "nameEn": "Restore business",
    "module": "business"
  },
  {
    "key": "business.approve",
    "nameBn": "ব্যবসা অনুমোদন",
    "nameEn": "Approve business",
    "module": "business"
  },
  {
    "key": "business.suspend",
    "nameBn": "ব্যবসা পেন্ডিং/সাসপেন্ড",
    "nameEn": "Set business pending/suspended",
    "module": "business"
  },
  {
    "key": "seller.access",
    "nameBn": "ব্যবসায়ী (seller) অ্যাক্সেস",
    "nameEn": "Seller access",
    "module": "seller"
  },
  {
    "key": "product.view",
    "nameBn": "পণ্য দেখা",
    "nameEn": "View products",
    "module": "product"
  },
  {
    "key": "product.create",
    "nameBn": "পণ্য যোগ করা",
    "nameEn": "Add product",
    "module": "product"
  },
  {
    "key": "product.update",
    "nameBn": "পণ্য আপডেট",
    "nameEn": "Update product",
    "module": "product"
  },
  {
    "key": "product.delete",
    "nameBn": "পণ্য মুছে ফেলা",
    "nameEn": "Delete product",
    "module": "product"
  },
  {
    "key": "product.restore",
    "nameBn": "পণ্য রিস্টোর",
    "nameEn": "Restore product",
    "module": "product"
  },
  {
    "key": "employee.add",
    "nameBn": "নতুন কর্মচারী যোগ করা",
    "nameEn": "Add new employee",
    "module": "employee"
  },
  {
    "key": "baki.customer.update",
    "nameBn": "বাকির খাতায় ক্রেতার details update",
    "nameEn": "Update baki customer details",
    "module": "baki"
  },
  {
    "key": "product.analytics",
    "nameBn": "পণ্যের analytics (view/share/wishlist) দেখা",
    "nameEn": "View product analytics (views/shares/wishlist)",
    "module": "product"
  },
  {
    "key": "product.price",
    "nameBn": "দাম বদলানো/ডিসকাউন্ট",
    "nameEn": "Change price/discount",
    "module": "product"
  },
  {
    "key": "market.view",
    "nameBn": "মার্কেট দেখা",
    "nameEn": "View markets",
    "module": "market"
  },
  {
    "key": "market.request",
    "nameBn": "মার্কেটের অনুরোধ পাঠানো",
    "nameEn": "Request a market",
    "module": "market"
  },
  {
    "key": "market.create",
    "nameBn": "মার্কেট তৈরি",
    "nameEn": "Create market",
    "module": "market"
  },
  {
    "key": "market.update",
    "nameBn": "মার্কেট আপডেট",
    "nameEn": "Update market",
    "module": "market"
  },
  {
    "key": "market.delete",
    "nameBn": "মার্কেট মুছে ফেলা",
    "nameEn": "Delete market",
    "module": "market"
  },
  {
    "key": "market.approve",
    "nameBn": "মার্কেট অনুমোদন/প্রত্যাখ্যান",
    "nameEn": "Approve/reject market",
    "module": "market"
  },
  {
    "key": "order.view",
    "nameBn": "অর্ডার দেখা",
    "nameEn": "View orders",
    "module": "order"
  },
  {
    "key": "order.confirm",
    "nameBn": "অর্ডার নিশ্চিত করা",
    "nameEn": "Confirm order",
    "module": "order"
  },
  {
    "key": "order.pack",
    "nameBn": "অর্ডার প্যাক করা",
    "nameEn": "Pack order",
    "module": "order"
  },
  {
    "key": "order.delivery",
    "nameBn": "ডেলিভারি অবস্থা দেওয়া",
    "nameEn": "Update delivery status",
    "module": "order"
  },
  {
    "key": "order.cancel",
    "nameBn": "অর্ডার বাতিল",
    "nameEn": "Cancel order",
    "module": "order"
  },
  {
    "key": "sale.create",
    "nameBn": "বিক্রির এন্ট্রি",
    "nameEn": "Enter sale",
    "module": "sale"
  },
  {
    "key": "sale.view",
    "nameBn": "বিক্রি দেখা",
    "nameEn": "View sales",
    "module": "sale"
  },
  {
    "key": "stock.view",
    "nameBn": "স্টক দেখা",
    "nameEn": "View stock",
    "module": "stock"
  },
  {
    "key": "stock.in",
    "nameBn": "স্টক-ইন এন্ট্রি",
    "nameEn": "Stock-in entry",
    "module": "stock"
  },
  {
    "key": "stock.out",
    "nameBn": "স্টক-আউট তালিকা",
    "nameEn": "Stock-out list",
    "module": "stock"
  },
  {
    "key": "expense.create",
    "nameBn": "খরচের এন্ট্রি",
    "nameEn": "Enter expense",
    "module": "expense"
  },
  {
    "key": "expense.view",
    "nameBn": "খরচ দেখা",
    "nameEn": "View expenses",
    "module": "expense"
  },
  {
    "key": "baki.view",
    "nameBn": "বাকির খাতা দেখা",
    "nameEn": "View credit ledger",
    "module": "baki"
  },
  {
    "key": "baki.create",
    "nameBn": "বাকির এন্ট্রি",
    "nameEn": "Enter credit",
    "module": "baki"
  },
  {
    "key": "baki.collect",
    "nameBn": "বাকি আদায়ের এন্ট্রি",
    "nameEn": "Enter credit collection",
    "module": "baki"
  },
  {
    "key": "creditor.view",
    "nameBn": "পাওনাদার দেখা",
    "nameEn": "View creditors",
    "module": "creditor"
  },
  {
    "key": "creditor.create",
    "nameBn": "পাওনাদার যোগ করা",
    "nameEn": "Add creditor",
    "module": "creditor"
  },
  {
    "key": "creditor.update",
    "nameBn": "পাওনাদার আপডেট",
    "nameEn": "Update creditor",
    "module": "creditor"
  },
  {
    "key": "profit.view",
    "nameBn": "লাভ/প্রফিট দেখা",
    "nameEn": "View profit",
    "module": "profit"
  },
  {
    "key": "ledger.edit",
    "nameBn": "খাতা সম্পাদনা",
    "nameEn": "Edit ledger",
    "module": "ledger"
  },
  {
    "key": "ledger.delete",
    "nameBn": "খাতা মুছে ফেলা",
    "nameEn": "Delete ledger entry",
    "module": "ledger"
  },
  {
    "key": "employee.view",
    "nameBn": "কর্মচারী দেখা",
    "nameEn": "View employees",
    "module": "employee"
  },
  {
    "key": "employee.create",
    "nameBn": "কর্মচারী যোগ করা",
    "nameEn": "Add employee",
    "module": "employee"
  },
  {
    "key": "employee.approve",
    "nameBn": "কর্মচারী অনুমোদন",
    "nameEn": "Approve employee",
    "module": "employee"
  },
  {
    "key": "employee.reject",
    "nameBn": "কর্মচারী প্রত্যাখ্যান",
    "nameEn": "Reject employee",
    "module": "employee"
  },
  {
    "key": "employee.permissions",
    "nameBn": "কর্মচারীর পারমিশন ঠিক করা",
    "nameEn": "Set employee permissions",
    "module": "employee"
  },
  {
    "key": "employee.attendance",
    "nameBn": "হাজিরা দেখা",
    "nameEn": "View attendance",
    "module": "employee"
  },
  {
    "key": "employee.salary",
    "nameBn": "বেতন দেখা",
    "nameEn": "View salary",
    "module": "employee"
  },
  {
    "key": "user.view",
    "nameBn": "ব্যবহারকারী দেখা",
    "nameEn": "View users",
    "module": "user"
  },
  {
    "key": "user.create",
    "nameBn": "ব্যবহারকারী তৈরি",
    "nameEn": "Create user",
    "module": "user"
  },
  {
    "key": "user.update",
    "nameBn": "ব্যবহারকারী আপডেট",
    "nameEn": "Update user",
    "module": "user"
  },
  {
    "key": "user.ban",
    "nameBn": "ব্যবহারকারী ব্যান",
    "nameEn": "Ban user",
    "module": "user"
  },
  {
    "key": "user.delete",
    "nameBn": "ব্যবহারকারী মুছে ফেলা",
    "nameEn": "Delete user",
    "module": "user"
  },
  {
    "key": "user.restore",
    "nameBn": "ব্যবহারকারী রিস্টোর",
    "nameEn": "Restore user",
    "module": "user"
  },
  {
    "key": "user.reject",
    "nameBn": "ব্যবহারকারী প্রত্যাখ্যান",
    "nameEn": "Reject user",
    "module": "user"
  },
  {
    "key": "role.view",
    "nameBn": "রোল দেখা",
    "nameEn": "View roles",
    "module": "role"
  },
  {
    "key": "role.create",
    "nameBn": "রোল তৈরি",
    "nameEn": "Create role",
    "module": "role"
  },
  {
    "key": "role.update",
    "nameBn": "রোল আপডেট",
    "nameEn": "Update role",
    "module": "role"
  },
  {
    "key": "role.delete",
    "nameBn": "রোল মুছে ফেলা",
    "nameEn": "Delete role",
    "module": "role"
  },
  {
    "key": "role.assign",
    "nameBn": "রোল দেওয়া (assign)",
    "nameEn": "Assign role",
    "module": "role"
  },
  {
    "key": "permission.create",
    "nameBn": "পারমিশন তৈরি",
    "nameEn": "Create permission",
    "module": "permission"
  },
  {
    "key": "permission.update",
    "nameBn": "পারমিশন আপডেট",
    "nameEn": "Update permission",
    "module": "permission"
  },
  {
    "key": "permission.delete",
    "nameBn": "পারমিশন মুছে ফেলা",
    "nameEn": "Delete permission",
    "module": "permission"
  },
  {
    "key": "permission.assign",
    "nameBn": "পারমিশন দেওয়া (assign)",
    "nameEn": "Assign permissions",
    "module": "permission"
  },
  {
    "key": "sidebar.create",
    "nameBn": "সাইডবার মেনু তৈরি",
    "nameEn": "Create sidebar menu",
    "module": "sidebar"
  },
  {
    "key": "sidebar.update",
    "nameBn": "সাইডবার মেনু আপডেট",
    "nameEn": "Update sidebar menu",
    "module": "sidebar"
  },
  {
    "key": "sidebar.delete",
    "nameBn": "সাইডবার মেনু মুছে ফেলা",
    "nameEn": "Delete sidebar menu",
    "module": "sidebar"
  },
  {
    "key": "sidebar.assign",
    "nameBn": "সাইডবার মেনু দেওয়া (assign)",
    "nameEn": "Assign sidebar menus",
    "module": "sidebar"
  },
  {
    "key": "category.view",
    "nameBn": "ক্যাটাগরি দেখা",
    "nameEn": "View categories",
    "module": "category"
  },
  {
    "key": "category.create",
    "nameBn": "ক্যাটাগরি তৈরি",
    "nameEn": "Create category",
    "module": "category"
  },
  {
    "key": "category.update",
    "nameBn": "ক্যাটাগরি আপডেট",
    "nameEn": "Update category",
    "module": "category"
  },
  {
    "key": "category.delete",
    "nameBn": "ক্যাটাগরি মুছে ফেলা",
    "nameEn": "Delete category",
    "module": "category"
  },
  {
    "key": "settings.view",
    "nameBn": "সেটিংস দেখা",
    "nameEn": "View settings",
    "module": "settings"
  },
  {
    "key": "settings.update",
    "nameBn": "সেটিংস বদলানো",
    "nameEn": "Update settings",
    "module": "settings"
  },
  {
    "key": "cms.update",
    "nameBn": "ওয়েবসাইটের লেখা/ছবি বদলানো (CMS)",
    "nameEn": "Update website content (CMS)",
    "module": "cms"
  },
  {
    "key": "complaint.view",
    "nameBn": "অভিযোগ দেখা",
    "nameEn": "View complaints",
    "module": "complaint"
  },
  {
    "key": "complaint.resolve",
    "nameBn": "অভিযোগ মীমাংসা",
    "nameEn": "Resolve complaints",
    "module": "complaint"
  },
  {
    "key": "notification.send",
    "nameBn": "ব্যবহারকারীকে নোটিফিকেশন পাঠানো",
    "nameEn": "Send notification to user",
    "module": "notification"
  },
  {
    "key": "account.view",
    "nameBn": "নিজের হিসাব দেখা",
    "nameEn": "View own account",
    "module": "account"
  },
  {
    "key": "subscription.view",
    "nameBn": "সাবস্ক্রিপশন প্ল্যান দেখা",
    "nameEn": "View subscription plans",
    "module": "subscription"
  },
  {
    "key": "subscription.create",
    "nameBn": "সাবস্ক্রিপশন প্ল্যান তৈরি",
    "nameEn": "Create subscription plan",
    "module": "subscription"
  },
  {
    "key": "subscription.update",
    "nameBn": "সাবস্ক্রিপশন প্ল্যান আপডেট",
    "nameEn": "Update subscription plan",
    "module": "subscription"
  },
  {
    "key": "subscription.delete",
    "nameBn": "সাবস্ক্রিপশন প্ল্যান মুছে ফেলা",
    "nameEn": "Delete subscription plan",
    "module": "subscription"
  },
  {
    "key": "subscription.restore",
    "nameBn": "সাবস্ক্রিপশন প্ল্যান রিস্টোর",
    "nameEn": "Restore subscription plan",
    "module": "subscription"
  }
];

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<string, string[]> = {
  "CUSTOMER": [
    "business.view",
    "product.view",
    "market.view",
    "order.view",
    "baki.view",
    "account.view",
    "settings.view",
    "settings.update"
  ],
  "SHOPKEEPER": [
    "seller.access",
    "business.view",
    "business.create",
    "business.update",
    "product.view",
    "product.create",
    "product.update",
    "product.delete",
    "product.restore",
    "product.price",
    "market.view",
    "market.request",
    "order.view",
    "order.confirm",
    "order.pack",
    "order.delivery",
    "order.cancel",
    "sale.create",
    "sale.view",
    "stock.view",
    "stock.in",
    "stock.out",
    "expense.create",
    "expense.view",
    "baki.view",
    "baki.create",
    "baki.collect",
    "creditor.view",
    "creditor.create",
    "creditor.update",
    "profit.view",
    "employee.view",
    "employee.create",
    "employee.approve",
    "employee.reject",
    "employee.permissions",
    "employee.attendance",
    "employee.salary",
    "category.view",
    "account.view",
    "settings.view",
    "settings.update"
  ],
  "EMPLOYEE": [
    "product.view",
    "order.view",
    "order.confirm",
    "order.pack",
    "order.delivery",
    "sale.create",
    "sale.view",
    "stock.view",
    "stock.in",
    "stock.out",
    "expense.create",
    "baki.view",
    "baki.create",
    "baki.collect",
    "account.view",
    "settings.view",
    "settings.update"
  ],
  "ADMIN": [
    "business.view",
    "business.create",
    "business.update",
    "business.delete",
    "business.restore",
    "business.approve",
    "business.suspend",
    "seller.access",
    "product.view",
    "product.create",
    "product.update",
    "product.delete",
    "product.restore",
    "product.price",
    "market.view",
    "market.request",
    "market.create",
    "market.update",
    "market.delete",
    "market.approve",
    "order.view",
    "order.confirm",
    "order.pack",
    "order.delivery",
    "order.cancel",
    "sale.create",
    "sale.view",
    "stock.view",
    "stock.in",
    "stock.out",
    "expense.create",
    "expense.view",
    "baki.view",
    "baki.create",
    "baki.collect",
    "creditor.view",
    "creditor.create",
    "creditor.update",
    "profit.view",
    "ledger.edit",
    "ledger.delete",
    "employee.view",
    "employee.create",
    "employee.approve",
    "employee.reject",
    "employee.permissions",
    "employee.attendance",
    "employee.salary",
    "user.view",
    "user.create",
    "user.update",
    "user.ban",
    "user.delete",
    "user.restore",
    "user.reject",
    "role.view",
    "role.create",
    "role.update",
    "role.delete",
    "role.assign",
    "permission.create",
    "permission.update",
    "permission.delete",
    "permission.assign",
    "sidebar.create",
    "sidebar.update",
    "sidebar.delete",
    "sidebar.assign",
    "category.view",
    "category.create",
    "category.update",
    "category.delete",
    "settings.view",
    "settings.update",
    "cms.update",
    "complaint.view",
    "complaint.resolve",
    "notification.send",
    "account.view",
    "subscription.view",
    "subscription.create",
    "subscription.update",
    "subscription.delete",
    "subscription.restore"
  ]
};

export interface SidebarMenuSeed {
  key: string; labelBn: string; labelEn: string; icon: string;
  route: string | null; order: number; parentKey: string | null;
  targetModule: string; visibility: string;
}
export const SIDEBAR_MENU_CATALOGUE: SidebarMenuSeed[] = [
  {
    "key": "dashboard",
    "labelBn": "ড্যাশবোর্ড",
    "labelEn": "Dashboard",
    "icon": "dashboard",
    "route": "/dashboard",
    "order": 1,
    "parentKey": null,
    "targetModule": "all",
    "visibility": "all"
  },
  {
    "key": "products",
    "labelBn": "পণ্য",
    "labelEn": "Products",
    "icon": "products",
    "route": "/dashboard/products",
    "order": 2,
    "parentKey": null,
    "targetModule": "all",
    "visibility": "all"
  },
  {
    "key": "stock",
    "labelBn": "স্টক",
    "labelEn": "Stock",
    "icon": "stock",
    "route": "/dashboard/stock",
    "order": 3,
    "parentKey": null,
    "targetModule": "business",
    "visibility": "all"
  },
  {
    "key": "orders",
    "labelBn": "অর্ডার",
    "labelEn": "Orders",
    "icon": "orders",
    "route": "/dashboard/orders",
    "order": 4,
    "parentKey": null,
    "targetModule": "all",
    "visibility": "all"
  },
  {
    "key": "sales",
    "labelBn": "বিক্রি",
    "labelEn": "Sales",
    "icon": "sales",
    "route": "/dashboard/sales",
    "order": 5,
    "parentKey": null,
    "targetModule": "business",
    "visibility": "all"
  },
  {
    "key": "expenses",
    "labelBn": "খরচ",
    "labelEn": "Expenses",
    "icon": "expenses",
    "route": "/dashboard/expenses",
    "order": 6,
    "parentKey": null,
    "targetModule": "business",
    "visibility": "all"
  },
  {
    "key": "customerLedger",
    "labelBn": "ক্রেতার বাকির খাতা",
    "labelEn": "Customer credit ledger",
    "icon": "ledger",
    "route": "/dashboard/customerLedger",
    "order": 7,
    "parentKey": null,
    "targetModule": "business",
    "visibility": "all"
  },
  {
    "key": "creditors",
    "labelBn": "পাওনাদার",
    "labelEn": "Creditors",
    "icon": "creditors",
    "route": "/dashboard/creditors",
    "order": 8,
    "parentKey": null,
    "targetModule": "business",
    "visibility": "all"
  },
  {
    "key": "employees",
    "labelBn": "কর্মচারী",
    "labelEn": "Employees",
    "icon": "employees",
    "route": "/dashboard/employees",
    "order": 9,
    "parentKey": null,
    "targetModule": "business",
    "visibility": "all"
  },
  {
    "key": "myAccount",
    "labelBn": "আমার হিসাব",
    "labelEn": "My account",
    "icon": "account",
    "route": "/dashboard/myAccount",
    "order": 10,
    "parentKey": null,
    "targetModule": "customer",
    "visibility": "all"
  },
  {
    "key": "businesses",
    "labelBn": "ব্যবসা",
    "labelEn": "Businesses",
    "icon": "businesses",
    "route": "/dashboard/businesses",
    "order": 11,
    "parentKey": null,
    "targetModule": "admin",
    "visibility": "ADMIN"
  },
  {
    "key": "users",
    "labelBn": "ব্যবহারকারী",
    "labelEn": "Users",
    "icon": "users",
    "route": "/dashboard/users",
    "order": 12,
    "parentKey": null,
    "targetModule": "admin",
    "visibility": "ADMIN"
  },
  {
    "key": "rolesPermissions",
    "labelBn": "রোল ও পারমিশন",
    "labelEn": "Roles & permissions",
    "icon": "roles",
    "route": "/dashboard/rolesPermissions",
    "order": 13,
    "parentKey": null,
    "targetModule": "admin",
    "visibility": "ADMIN"
  },
  {
    "key": "categories",
    "labelBn": "ক্যাটাগরি",
    "labelEn": "Categories",
    "icon": "categories",
    "route": "/dashboard/categories",
    "order": 14,
    "parentKey": null,
    "targetModule": "admin",
    "visibility": "ADMIN"
  },
  {
    "key": "markets",
    "labelBn": "মার্কেট",
    "labelEn": "Markets",
    "icon": "markets",
    "route": "/dashboard/markets",
    "order": 15,
    "parentKey": null,
    "targetModule": "admin",
    "visibility": "ADMIN"
  },
  {
    "key": "disputes",
    "labelBn": "অভিযোগ ও বিরোধ",
    "labelEn": "Complaints & disputes",
    "icon": "disputes",
    "route": "/dashboard/disputes",
    "order": 16,
    "parentKey": null,
    "targetModule": "admin",
    "visibility": "ADMIN"
  },
  {
    "key": "subscriptionPlans",
    "labelBn": "সাবস্ক্রিপশন প্ল্যান",
    "labelEn": "Subscription Plans",
    "icon": "plans",
    "route": "/dashboard/subscriptionPlans",
    "order": 9,
    "parentKey": null,
    "targetModule": "admin",
    "visibility": "ADMIN"
  },
  {
    "key": "ledger",
    "labelBn": "বাকির খাতা",
    "labelEn": "Credit ledger",
    "icon": "ledger",
    "route": "/dashboard/ledger",
    "order": 17,
    "parentKey": null,
    "targetModule": "employee",
    "visibility": "all"
  },
  {
    "key": "mySalary",
    "labelBn": "আমার হিসাব/বেতন",
    "labelEn": "My account & salary",
    "icon": "account",
    "route": "/dashboard/mySalary",
    "order": 18,
    "parentKey": null,
    "targetModule": "employee",
    "visibility": "all"
  },
  {
    "key": "sidebarMenus",
    "labelBn": "সাইডবার মেনু",
    "labelEn": "Sidebar Menus",
    "icon": "roles",
    "route": "/dashboard/sidebarMenus",
    "order": 20,
    "parentKey": null,
    "targetModule": "admin",
    "visibility": "ADMIN"
  },
  {
    "key": "settings",
    "labelBn": "সেটিংস",
    "labelEn": "Settings",
    "icon": "settings",
    "route": "/settings",
    "order": 19,
    "parentKey": null,
    "targetModule": "all",
    "visibility": "all"
  },
  {
    "key": "adminSettings",
    "labelBn": "অ্যাডমিন সেটিংস",
    "labelEn": "Admin Settings",
    "icon": "settings",
    "route": "/dashboard/adminSettings",
    "order": 21,
    "parentKey": null,
    "targetModule": "admin",
    "visibility": "ADMIN"
  }
];

export const DEFAULT_MENUS_BY_ROLE: Record<string, string[]> = {
  "SHOPKEEPER": [
    "dashboard",
    "products",
    "stock",
    "orders",
    "sales",
    "expenses",
    "customerLedger",
    "creditors",
    "employees",
    "settings"
  ],
  "CUSTOMER": [
    "dashboard",
    "orders",
    "myAccount",
    "settings"
  ],
  "ADMIN": [
    "dashboard",
    "businesses",
    "products",
    "users",
    "rolesPermissions",
    "sidebarMenus",
    "subscriptionPlans",
    "categories",
    "markets",
    "disputes",
    "adminSettings"
  ],
  "EMPLOYEE": [
    "dashboard",
    "sales",
    "orders",
    "stock",
    "ledger",
    "expenses",
    "mySalary",
    "settings"
  ]
};

export interface RoleSeed { key: string; nameBn: string; nameEn: string; description: string }
export const BUILT_IN_ROLES: RoleSeed[] = [
  {
    "key": "CUSTOMER",
    "nameBn": "ক্রেতা",
    "nameEn": "Customer",
    "description": "ক্রেতা অ্যাকাউন্ট — নিজের অর্ডার ও আমার হিসাব।"
  },
  {
    "key": "SHOPKEEPER",
    "nameBn": "ব্যবসায়ী",
    "nameEn": "Business owner",
    "description": "ব্যবসার মালিক — নিজের ব্যবসা, পণ্য, হিসাব ও কর্মচারী।"
  },
  {
    "key": "EMPLOYEE",
    "nameBn": "কর্মচারী",
    "nameEn": "Employee",
    "description": "ব্যবসার কর্মচারী — মালিকের দেওয়া পারমিশন অনুযায়ী।"
  },
  {
    "key": "ADMIN",
    "nameBn": "অ্যাডমিন",
    "nameEn": "Admin",
    "description": "প্ল্যাটফর্ম অ্যাডমিন — সবকিছুর পূর্ণ নিয়ন্ত্রণ।"
  }
];

export interface CategorySeed { key: string; nameBn: string; nameEn: string; order: number }
export const CATEGORY_CATALOGUE: CategorySeed[] = [
  {
    "key": "grocery",
    "nameBn": "মুদি পণ্য",
    "nameEn": "Grocery",
    "order": 1
  },
  {
    "key": "clothing",
    "nameBn": "পোশাক",
    "nameEn": "Clothing",
    "order": 2
  },
  {
    "key": "electronics",
    "nameBn": "ইলেকট্রনিক্স",
    "nameEn": "Electronics",
    "order": 3
  },
  {
    "key": "home-living",
    "nameBn": "গৃহস্থালি",
    "nameEn": "Home & Living",
    "order": 4
  },
  {
    "key": "cosmetics",
    "nameBn": "কসমেটিক্স",
    "nameEn": "Cosmetics",
    "order": 5
  }
];
