import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LuPencil, LuPlus, LuTrash2 } from 'react-icons/lu';
import { api } from '../api.js';
import { PageSkeleton } from '../components/Skeleton.jsx';
import { useToast } from '../components/Toast.jsx';

// What can be edited on the customer website. kind: object (several fields) | lines (a list) | text (one value)
// | modes (order options) | store (open/closed switch)
const SECTIONS = [
  { key: 'store', title: 'Store', kind: 'store' },
  { key: 'brand', title: 'Brand', kind: 'object', fields: [
    { name: 'name', label: 'Business name' },
    { name: 'tagline', label: 'Tagline (under the name in the header)' },
    { name: 'themeLabel', label: 'Theme label (Profile page)' },
  ] },
  { key: 'contact', title: 'Contact', kind: 'object', fields: [
    { name: 'primary', label: 'Primary phone', type: 'tel' },
    { name: 'alternate', label: 'Alternate phone', type: 'tel' },
    { name: 'orderSmsNumber', label: 'Mobile number that receives order SMS', type: 'tel',
      hint: 'Each new order opens as a ready-to-send SMS on the customer\'s phone, addressed to this number. Leave empty to use the primary phone.' },
    { name: 'upiId', label: 'UPI ID for direct customer payments',
      hint: 'Example: yourname@okaxis. The customer\'s Pay button sends the order amount straight to this UPI ID.' },
  ] },
  { key: 'hero', title: 'Home page banner', kind: 'object', fields: [
    { name: 'eyebrow', label: 'Small heading' },
    { name: 'titleLines', label: 'Big title (one line per row, max 3)', type: 'lines' },
    { name: 'subtitle', label: 'Sub-text' },
  ] },
  { key: 'benefits', title: 'Benefit chips', kind: 'lines', hint: 'One per line, up to 8. The small pills under the banner.' },
  { key: 'banner', title: 'Highlight strip', kind: 'text', hint: 'The strip under the benefit chips.' },
  { key: 'orderModes', title: 'Order options', kind: 'modes' },
  { key: 'paymentMethods', title: 'Payment methods', kind: 'lines', hint: 'One per line, up to 5 (60 characters each).' },
];

const MODE_TYPES = { delivery: 'Home delivery (address required)', pickup: 'Pickup (no address)' };
const splitLines = s => s.split('\n').map(x => x.trim()).filter(Boolean);

const toDraft = (section, value) => {
  if (section.kind === 'lines') return (value || []).join('\n');
  if (section.kind === 'text') return value || '';
  if (section.kind === 'modes') return (value || []).map(m => ({ ...m }));
  if (section.kind === 'store') return { accepting_orders: true, closed_message: '', min_order: 0, ...(value || {}) };
  const d = {};
  for (const f of section.fields) d[f.name] = f.type === 'lines' ? (value?.[f.name] || []).join('\n') : value?.[f.name] ?? '';
  return d;
};
const toValue = (section, draft) => {
  if (section.kind === 'lines') return splitLines(draft);
  if (section.kind === 'text') return draft.trim();
  if (section.kind === 'modes') return draft.map(m => ({ key: m.key, label: m.label.trim() }));
  if (section.kind === 'store') return { ...draft, closed_message: draft.closed_message.trim(), min_order: Number(draft.min_order) || 0 };
  const v = {};
  for (const f of section.fields) v[f.name] = f.type === 'lines' ? splitLines(draft[f.name]) : draft[f.name].trim();
  return v;
};

function ModesEditor({ draft, setDraft }) {
  const used = new Set(draft.map(m => m.key));
  const free = Object.keys(MODE_TYPES).filter(k => !used.has(k));
  const update = (i, patch) => setDraft(d => d.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  return (
    <>
      <p className="muted small">Each option has a type. The type, not the position or the wording, decides whether an address is needed, so you can rename or re-order them safely. Up to 40 characters.</p>
      {draft.map((m, i) => (
        <div className="mode-row" key={i}>
          <select value={m.key} onChange={e => update(i, { key: e.target.value })} aria-label="Option type">
            {Object.entries(MODE_TYPES).filter(([k]) => k === m.key || free.includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input value={m.label} maxLength={40} onChange={e => update(i, { label: e.target.value })} aria-label="Option name" placeholder="Name shown to customers" />
          <button type="button" className="icon-btn" aria-label="Remove option" onClick={() => setDraft(d => d.filter((_, j) => j !== i))}><LuTrash2 /></button>
        </div>
      ))}
      {free.length > 0 && (
        <button type="button" className="btn sm" onClick={() => setDraft(d => [...d, { key: free[0], label: '' }])}><LuPlus aria-hidden="true" />Add option</button>
      )}
    </>
  );
}

const MODE_NAMES = { delivery: 'Home delivery', pickup: 'Pickup' };

function Row({ label, children }) {
  return <div className="view-row"><span className="muted">{label}</span><b>{children || <span className="muted">Not set</span>}</b></div>;
}

// What a section currently holds, shown read-only until the Edit button is pressed.
function SectionView({ section, value }) {
  if (section.kind === 'object') {
    return section.fields.map(f => (
      <Row key={f.name} label={f.label.replace(/\s*\(.*\)$/, '')}>
        {f.type === 'lines' ? (value?.[f.name] || []).join(' / ') : value?.[f.name]}
      </Row>
    ));
  }
  if (section.kind === 'lines') {
    const items = value || [];
    return items.length ? <ul className="view-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="muted">Not set</p>;
  }
  if (section.kind === 'text') return value ? <p>{value}</p> : <p className="muted">Not set</p>;
  if (section.kind === 'modes') {
    const modes = value || [];
    return modes.length
      ? modes.map(m => <Row key={m.key} label={MODE_NAMES[m.key] || m.key}>{m.label}</Row>)
      : <p className="muted">Not set</p>;
  }
  const st = { accepting_orders: true, closed_message: '', min_order: 0, ...(value || {}) };
  return (
    <>
      <Row label="Store">{st.accepting_orders ? 'Open: accepting orders' : 'Closed'}</Row>
      <Row label="Closed message">{st.closed_message}</Row>
      <Row label="Minimum order">{st.min_order ? `₹${st.min_order}` : 'None'}</Row>
    </>
  );
}

function SectionCard({ section, value, onChanged }) {
  const notify = useToast();
  const [draft, setDraft] = useState(() => toDraft(section, value));
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setDraft(toDraft(section, value)); }, [section, value, editing]);
  const cancel = () => { setDraft(toDraft(section, value)); setEditing(false); };

  const save = async e => {
    e.preventDefault();
    setBusy(true);
    try { await api.saveSetting(section.key, toValue(section, draft)); notify(`${section.title} saved`); onChanged(); setEditing(false); }
    catch (err) { notify(err.message, 'error'); }
    finally { setBusy(false); }
  };
  const reset = async () => {
    if (!confirm(`Clear “${section.title}”? The website will show nothing for it until you fill it in again.`)) return;
    try { await api.resetSetting(section.key); notify('Cleared'); onChanged(); setEditing(false); }
    catch (err) { notify(err.message, 'error'); }
  };

  const field = (label, val, onChange, { type, hint, lines } = {}) => (
    <label key={label}>{label}
      {lines
        ? <textarea rows={Math.max(3, val.split('\n').length + 1)} value={val} onChange={onChange} />
        : <input type={type || 'text'} value={val} onChange={onChange} />}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );

  return (
    <form className={'panel' + (editing ? ' editing' : '')} onSubmit={save}>
      <div className="panel-head">
        <h2>{section.title}</h2>
        {!editing && (
          <button type="button" className="btn sm" onClick={() => setEditing(true)} aria-label={`Edit ${section.title}`}>
            <LuPencil aria-hidden="true" />Edit
          </button>
        )}
      </div>
      {!editing && <SectionView section={section} value={value} />}
      {editing && (
        <>
          {section.hint && <p className="muted small">{section.hint}</p>}
          {section.kind === 'object' && section.fields.map(f =>
            field(f.label, draft[f.name], e => setDraft(d => ({ ...d, [f.name]: e.target.value })),
              { type: f.type === 'lines' ? undefined : f.type, hint: f.hint, lines: f.type === 'lines' }))}
          {section.kind === 'lines' && field('Items', draft, e => setDraft(e.target.value), { lines: true })}
          {section.kind === 'text' && field('Text', draft, e => setDraft(e.target.value))}
          {section.kind === 'modes' && <ModesEditor draft={draft} setDraft={setDraft} />}
          {section.kind === 'store' && (
            <>
              <label className="check"><input type="checkbox" checked={draft.accepting_orders}
                onChange={e => setDraft(d => ({ ...d, accepting_orders: e.target.checked }))} /> Accepting orders</label>
              {field('Message shown when closed', draft.closed_message, e => setDraft(d => ({ ...d, closed_message: e.target.value })),
                { hint: 'Customers see this and cannot place orders while the store is closed.' })}
              {field('Minimum order (₹, 0 = none)', String(draft.min_order), e => setDraft(d => ({ ...d, min_order: e.target.value })), { type: 'number' })}
            </>
          )}
          <div className="modal-foot flat">
            {section.kind !== 'store' && <button type="button" className="btn" onClick={reset} disabled={busy}>Clear</button>}
            <span className="spacer" />
            <button type="button" className="btn" onClick={cancel} disabled={busy}>Cancel</button>
            <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </>
      )}
    </form>
  );
}

export default function Settings() {
  const qc = useQueryClient();
  const { data: values, error } = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const reload = () => { qc.invalidateQueries({ queryKey: ['settings'] }); qc.invalidateQueries({ queryKey: ['brand'] }); };

  if (!values) return error ? <p className="error">{error.message}</p> : <PageSkeleton />;
  return (
    <>
      <h1 className="page-title">Website content</h1>
      <p className="muted">Everything customers see comes from here. Press Edit on a section to change it. Changes go live within about 30 seconds.</p>
      <div className="settings-grid">
        {SECTIONS.map(s => <SectionCard key={s.key} section={s} value={values[s.key]} onChanged={reload} />)}
      </div>
    </>
  );
}
