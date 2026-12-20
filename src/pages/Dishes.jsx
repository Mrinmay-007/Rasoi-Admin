import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LuImage, LuPencil, LuPlus, LuStar, LuTags, LuTrash2, LuUndo2 } from 'react-icons/lu';
import { api, compressImage, mediaUrl, rupees } from '../api.js';
import { can } from '../constants.js';
import Modal from '../components/Modal.jsx';
import { TableSkeleton } from '../components/Skeleton.jsx';
import { useToast } from '../components/Toast.jsx';

const EMPTY = { name: '', price: '', description: '', category_id: '', sort_order: 0, is_available: true, is_featured: false };

// the server wants a latin-letters-and-dashes slug for every category
const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function DishModal({ dish, categories, onClose, onSaved }) {
  const notify = useToast();
  const [saved, setSaved] = useState(dish);
  const created = useRef(dish); // once the dish exists, pressing Save again edits it instead of creating a duplicate
  const [f, setF] = useState(dish ? {
    name: dish.name, price: dish.price, description: dish.description,
    category_id: dish.category_id ?? '', sort_order: dish.sort_order, is_available: dish.is_available, is_featured: dish.is_featured,
  } : EMPTY);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const set = k => e => setF(x => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const save = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {
        ...f, price: Number(f.price), sort_order: Number(f.sort_order) || 0,
        category_id: f.category_id === '' ? null : Number(f.category_id),
      };
      let current = created.current ? await api.updateDish(created.current.id, body) : await api.createDish(body);
      created.current = current;
      setSaved(current);
      if (file) current = await api.uploadDishImage(current.id, await compressImage(file));
      notify(dish ? 'Dish updated' : 'Dish added');
      onSaved();
      onClose();
    } catch (err) {
      if (created.current) onSaved(); // the dish exists now, so refresh the list
      notify(created.current ? `${err.message} The dish is saved; press Save to retry the photo.` : err.message, 'error');
    } finally { setBusy(false); }
  };

  const shownImage = preview || mediaUrl(saved?.image, 300);

  return (
    <Modal title={dish ? `Edit ${dish.name}` : 'Add dish'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="dish-form">
          <div className="photo-pick">
            <div className="thumb big">{shownImage ? <img src={shownImage} alt="" width="140" height="140" /> : <LuImage aria-hidden="true" />}</div>
            <label className="btn">
              {shownImage ? 'Change photo' : 'Choose photo'}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden
                onChange={e => setFile(e.target.files[0] || null)} />
            </label>
            <small className="muted">JPG, PNG or WebP. Large photos are shrunk automatically.</small>
          </div>
          <div>
            <label>Name<input required maxLength={120} value={f.name} onChange={set('name')} /></label>
            <label>Price (₹)<input required type="number" min="0" max="100000" value={f.price} onChange={set('price')} /></label>
            <label>Category
              <select value={f.category_id} onChange={set('category_id')}>
                <option value="">No category</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}{c.is_active ? '' : ' (hidden)'}</option>)}
              </select>
            </label>
            <label>Description<input maxLength={200} value={f.description} onChange={set('description')} placeholder="e.g. 10 pcs" /></label>
            <label>Sort order<input type="number" value={f.sort_order} onChange={set('sort_order')} /><small className="muted">Lower numbers appear first on the menu.</small></label>
            <label className="check"><input type="checkbox" checked={f.is_available} onChange={set('is_available')} /> Available to order</label>
            <label className="check"><input type="checkbox" checked={f.is_featured} onChange={set('is_featured')} /> Show under “Our favourites” on the home page</label>
          </div>
        </div>
        <div className="modal-foot">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

function CategoryRow({ cat, onChanged }) {
  const notify = useToast();
  const [name, setName] = useState(cat.name);
  useEffect(() => { setName(cat.name); }, [cat]);

  const patch = async body => {
    try { await api.updateCategory(cat.id, body); onChanged(); }
    catch (e) { notify(e.message, 'error'); setName(cat.name); }
  };
  const remove = async () => {
    if (!confirm(`Delete the category “${cat.name}”? Its dishes are kept and become uncategorised.`)) return;
    try { await api.deleteCategory(cat.id); notify('Category deleted'); onChanged(); }
    catch (e) { notify(e.message, 'error'); }
  };

  return (
    <div className="cat-row">
      <input value={name} maxLength={60} aria-label="Name" onChange={e => setName(e.target.value)}
        onBlur={() => name.trim() && name !== cat.name && patch({ name: name.trim() })} />
      <button className={`switch${cat.is_active ? ' on' : ''}`} role="switch" aria-checked={cat.is_active}
        aria-label={`${cat.name} shown on the menu`} title="Shown on the menu"
        onClick={() => patch({ is_active: !cat.is_active })}><i /></button>
      <button className="btn sm danger" onClick={remove}><LuTrash2 aria-hidden="true" />Delete</button>
    </div>
  );
}

function CategoriesModal({ categories, onClose, onChanged }) {
  const notify = useToast();
  const [name, setName] = useState('');

  const add = async e => {
    e.preventDefault();
    const slug = slugify(name);
    if (!slug) { notify('Use at least one letter or number in the category name', 'error'); return; }
    try {
      await api.createCategory({ name: name.trim(), slug, sort_order: categories.length });
      setName(''); notify('Category added'); onChanged();
    } catch (err) { notify(err.message, 'error'); }
  };

  return (
    <Modal title="Menu categories" onClose={onClose}>
      <p className="muted small">The switch shows or hides a category on the customer menu. Categories without dishes are never shown.</p>
      {categories.map(c => <CategoryRow key={c.id} cat={c} onChanged={onChanged} />)}
      {!categories.length && <p className="empty">No categories yet.</p>}
      <form className="cat-new" onSubmit={add}>
        <label>New category<input required maxLength={60} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Desserts" /></label>
        <button className="btn primary"><LuPlus aria-hidden="true" />Add</button>
      </form>
    </Modal>
  );
}

export default function Dishes({ permissions }) {
  const qc = useQueryClient();
  const notify = useToast();
  const canWrite = can(permissions, 'dishes:write');
  const [showRemoved, setShowRemoved] = useState(false);
  const [edit, setEdit] = useState(undefined); // undefined = closed, null = new, object = editing
  const [showCats, setShowCats] = useState(false);

  const dishesQ = useQuery({ queryKey: ['dishes', showRemoved], queryFn: () => api.dishes(showRemoved) });
  const catsQ = useQuery({ queryKey: ['categories'], queryFn: api.categories });
  const dishes = dishesQ.data;
  const categories = catsQ.data || [];
  const reload = () => { qc.invalidateQueries({ queryKey: ['dishes'] }); qc.invalidateQueries({ queryKey: ['categories'] }); };
  useEffect(() => { if (dishesQ.error) notify(dishesQ.error.message, 'error'); }, [dishesQ.error, notify]);

  // availability / featured: the row changes in place from the server's answer (no reload of both lists)
  const toggle = useMutation({
    mutationFn: ({ d, key }) => api.updateDish(d.id, { [key]: !d[key] }),
    onSuccess: updated => qc.setQueryData(['dishes', showRemoved], list => list?.map(x => (x.id === updated.id ? updated : x))),
    onError: e => notify(e.message, 'error'),
  });
  const remove = async d => {
    if (!confirm(`Remove “${d.name}” from the menu? Past orders keep their record.`)) return;
    try { await api.deleteDish(d.id); notify('Dish removed'); reload(); }
    catch (e) { notify(e.message, 'error'); }
  };
  const restore = async d => {
    try { await api.restoreDish(d.id); notify('Dish restored. Switch it on under Available when ready.'); reload(); }
    catch (e) { notify(e.message, 'error'); }
  };

  const catOf = id => categories.find(c => c.id === id);

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Menu</h1>
        {canWrite && (
          <span>
            <button className="btn" onClick={() => setShowCats(true)}><LuTags aria-hidden="true" />Categories</button>{' '}
            <button className="btn primary" onClick={() => setEdit(null)}><LuPlus aria-hidden="true" />Add dish</button>
          </span>
        )}
      </div>
      <label className="check show-removed"><input type="checkbox" checked={showRemoved} onChange={e => setShowRemoved(e.target.checked)} /> Show removed dishes</label>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th></th><th>Dish</th><th>Category</th><th className="r">Price</th><th>Available</th><th>Featured</th>{canWrite && <th></th>}</tr></thead>
          <tbody>
            {!dishes && <TableSkeleton rows={6} cols={6} />}
            {dishes?.map(d => {
              const cat = catOf(d.category_id);
              const removed = !!d.archived_at;
              return (
                <tr key={d.id} className={d.is_available && !removed ? '' : 'dim'}>
                  <td><div className="thumb">{d.image ? <img src={mediaUrl(d.image, 120)} alt="" width="52" height="52" loading="lazy" /> : <LuImage aria-hidden="true" />}</div></td>
                  <td data-label="Dish"><b>{d.name}</b>{removed && <span className="tag removed">Removed</span>}<br /><span className="muted">{d.description || 'Kitchen special'}</span></td>
                  <td data-label="Category">{cat ? <span className="tag">{cat.name}</span> : <span className="muted">—</span>}</td>
                  <td data-label="Price" className="r">{rupees(d.price)}</td>
                  <td data-label="Available">
                    <button className={`switch${d.is_available ? ' on' : ''}`} role="switch" aria-checked={d.is_available}
                      aria-label={`${d.name} available`} disabled={!canWrite || removed} onClick={() => toggle.mutate({ d, key: 'is_available' })}><i /></button>
                  </td>
                  <td data-label="Featured">
                    <button className={`star${d.is_featured ? ' on' : ''}`} aria-pressed={d.is_featured}
                      aria-label={`${d.name} featured`} disabled={!canWrite || removed} onClick={() => toggle.mutate({ d, key: 'is_featured' })}><LuStar aria-hidden="true" /></button>
                  </td>
                  {canWrite && (
                    <td className="actions">
                      {removed
                        ? <button className="btn sm" onClick={() => restore(d)}><LuUndo2 aria-hidden="true" />Restore</button>
                        : <>
                            <button className="btn sm" onClick={() => setEdit(d)}><LuPencil aria-hidden="true" />Edit</button>
                            <button className="btn sm danger" onClick={() => remove(d)}><LuTrash2 aria-hidden="true" />Remove</button>
                          </>}
                    </td>
                  )}
                </tr>
              );
            })}
            {dishes && !dishes.length && <tr><td colSpan="7" className="empty">No dishes yet.{canWrite ? ' Add your first one.' : ''}</td></tr>}
          </tbody>
        </table>
      </div>
      {edit !== undefined && <DishModal dish={edit} categories={categories} onClose={() => setEdit(undefined)} onSaved={reload} />}
      {showCats && <CategoriesModal categories={categories} onClose={() => setShowCats(false)} onChanged={reload} />}
    </>
  );
}
