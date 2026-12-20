// Order statuses (names stored by the server). Which status an order can move to next, and what each
// role may do, always come from the server (`allowed_next` on every order, `permissions` from /auth/me).
export const ORDER_STATUSES = [
  'Order received', 'Preparing', 'Ready for pickup', 'Out for delivery', 'Delivered', 'Cancelled',
];
export const PAYMENT_STATUSES = ['pending', 'paid', 'refunded'];
export const FINAL_STATUSES = ['Delivered', 'Cancelled'];
export const ROLES = ['owner', 'manager', 'kitchen'];

export const statusClass = s =>
  ({
    'Order received': 'st-new',
    Preparing: 'st-prep',
    'Ready for pickup': 'st-prep',
    'Out for delivery': 'st-out',
    Delivered: 'st-done',
    Cancelled: 'st-cancel',
  })[s] || 'st-new';

export const OUT_FOR_DELIVERY = 'Out for delivery';

export const can = (permissions, permission) => (permissions || []).includes(permission);
