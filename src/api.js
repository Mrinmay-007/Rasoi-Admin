const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const KEY = 'rasoi-admin-token';

const read = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const write = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* storage blocked */ } };
export const getToken = () => read(KEY);
const setToken = t => write(KEY, t);

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

// Field names shown in validation messages
const FIELD_NAMES = {
  orderSmsNumber: 'Order SMS number', upiId: 'UPI ID', primary: 'Primary phone', alternate: 'Alternate phone', titleLines: 'Big title',
  name: 'Name', tagline: 'Tagline', price: 'Price', rider_phone: 'Delivery person phone', eta: 'Estimated arrival',
  benefits: 'Benefit chips', orderModes: 'Order options', paymentMethods: 'Payment methods', label: 'Option name',
  password: 'Password', new_password: 'New password', username: 'Username', min_order: 'Minimum order',
};
const friendly = msg =>
  /pattern/.test(msg) ? 'is not in a valid format'
  : /at least 1 (character|item)/.test(msg) ? 'cannot be empty'
  : /at least \d+ characters/.test(msg) ? 'is too short'
  : /at most|should have at most/.test(msg) ? 'is too long or has too many items'
  : msg.replace(/^(Value error, )/, '');

function messageFrom(detail) {
  if (!detail) return 'Something went wrong';
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail.map(d => {
      const field = (d.loc || []).filter(x => x !== 'body' && typeof x === 'string').pop();
      return `${FIELD_NAMES[field] || field || 'Value'} ${friendly(d.msg)}`;
    }).join('; ');
  }
  return detail.message || 'Something went wrong';
}

async function request(path, { method = 'GET', body, form, signal } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: payload, signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError('Cannot reach the server. Check your connection.', 0);
  }
  if (res.status === 401 && token && path !== '/api/v1/auth/login') {
    setToken('');
    window.dispatchEvent(new Event('rasoi-logout'));
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(messageFrom(err.detail), res.status);
  }
  if (res.status === 204) return null;
  return { json: await res.json(), total: res.headers.get('X-Total-Count') };
}

const j = async (path, opts) => (await request(path, opts))?.json ?? null;

// Cloudinary photos are resized and re-encoded by Cloudinary itself (smaller files, same picture).
export const optimized = (url, width = 160) =>
  /^https:\/\/res\.cloudinary\.com\/.+\/image\/upload\//.test(url || '')
    ? url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width}/`) : url;

// Photos are either full Cloudinary URLs or '/media/...' paths (local development uploads).
export const mediaUrl = (p, width) => {
  if (!p) return '';
  if (/^https?:/.test(p)) return width ? optimized(p, width) : p;
  return BASE + (p.startsWith('/') ? p : '/media/' + p);
};

// Shrinks a photo in the browser to at most `max` pixels before uploading, so the server size limit is never hit.
export async function compressImage(file, max = 800) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(res => canvas.toBlob(res, 'image/webp', 0.85));
    return blob && blob.size < file.size ? new File([blob], 'dish.webp', { type: 'image/webp' }) : file;
  } catch { return file; }
}

// the API stores UTC; make sure the browser knows that even if the 'Z' is missing
export const parseDate = s => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z');
export const fmtDate = s =>
  parseDate(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const rupees = n => '\u20B9' + Number(n || 0).toLocaleString('en-IN');

export const api = {
  async login(username, password) {
    const r = await j('/api/v1/auth/login', { method: 'POST', body: { username: username.trim().toLowerCase(), password } });
    setToken(r.access_token);
    return r;
  },
  me: () => j('/api/v1/auth/me'), // { username, role, permissions }
  async logout() {
    try { await request('/api/v1/auth/logout', { method: 'POST' }); } catch { /* signing out locally is enough */ }
    setToken('');
  },
  changePassword: body => j('/api/v1/auth/password', { method: 'POST', body }),
  brand: async () => (await fetch(`${BASE}/api/v1/menu`).then(r => r.json())).brand, // public: also shown on the login page

  stats: () => j('/api/v1/dashboard/stats'),

  categories: () => j('/api/v1/categories'),
  createCategory: body => j('/api/v1/categories', { method: 'POST', body }),
  updateCategory: (id, body) => j(`/api/v1/categories/${id}`, { method: 'PATCH', body }),
  deleteCategory: id => j(`/api/v1/categories/${id}`, { method: 'DELETE' }),

  dishes: (includeArchived = false) => j(`/api/v1/dishes${includeArchived ? '?include_archived=true' : ''}`),
  createDish: body => j('/api/v1/dishes', { method: 'POST', body }),
  updateDish: (id, body) => j(`/api/v1/dishes/${id}`, { method: 'PATCH', body }),
  deleteDish: id => j(`/api/v1/dishes/${id}`, { method: 'DELETE' }), // the server archives it
  restoreDish: id => j(`/api/v1/dishes/${id}/restore`, { method: 'POST' }),
  uploadDishImage(id, file) {
    const form = new FormData();
    form.append('file', file);
    return j(`/api/v1/dishes/${id}/image`, { method: 'POST', form });
  },

  async orders({ status, q, limit, offset, signal }) {
    const p = new URLSearchParams({ limit, offset });
    if (status) p.set('status', status);
    if (q) p.set('q', q);
    const r = await request(`/api/v1/orders?${p}`, { signal });
    return { items: r.json, total: Number(r.total || 0) };
  },
  orderSummary: () => j('/api/v1/orders/summary'),
  updateOrder: (id, body) => j(`/api/v1/orders/${id}`, { method: 'PATCH', body }),
  deleteOrder: id => j(`/api/v1/orders/${id}`, { method: 'DELETE' }), // the server archives it

  settings: () => j('/api/v1/settings'),
  saveSetting: (key, value) => j(`/api/v1/settings/${key}`, { method: 'PUT', body: value }),
  resetSetting: key => j(`/api/v1/settings/${key}`, { method: 'DELETE' }),

  staff: () => j('/api/v1/staff'),
  createStaff: body => j('/api/v1/staff', { method: 'POST', body }),
  updateStaff: (id, body) => j(`/api/v1/staff/${id}`, { method: 'PATCH', body }),
};
