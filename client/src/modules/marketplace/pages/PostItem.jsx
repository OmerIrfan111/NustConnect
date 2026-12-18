import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ImagePlus, X } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, ErrorState, Input, Loading, PageHeader } from '@core/ui';
import { CATEGORIES, CONDITIONS, CONTACTS, HARDWARE_CONDITIONS, PROJECT_TYPES } from '../constants.js';
import compressImage from '../compressImage.js';
import styles from './PostItem.module.css';

const MAX_FILES = 3;
const MAX_MB = 5;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const EMPTY = {
  title: '',
  category: '',
  condition: '',
  price: '',
  description: '',
  contactPreference: 'in-app',
  contactValue: '',
  projectType: '',
  hardwareCondition: '',
  components: '',
};
const PHONE = /^(?:\+92|0092|0)3\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

/** Client-side checks mirror the server (which re-validates everything, including file type and size). */
export function validate(form, files = [], kept = 0) {
  const e = {};
  const pref = form.contactPreference || 'in-app';
  const contact = String(form.contactValue || '').trim();
  if (pref === 'phone' && !PHONE.test(contact.replace(/[\s-]/g, ''))) e.contactValue = 'Enter a mobile number like 0300-1234567';
  if (pref === 'email' && !EMAIL.test(contact)) e.contactValue = 'Enter a valid email address';
  if (form.title.trim().length < 3) e.title = 'Give the item a name (at least 3 characters)';
  if (!form.category) e.category = 'Choose a category';
  if (!form.condition) e.condition = 'Choose the condition';
  const price = Number(form.price);
  if (form.price === '' || !Number.isInteger(price) || price < 0) e.price = 'Enter a whole price in PKR (0 for free)';
  if (form.description.trim().length < 10) e.description = 'Describe the item in at least 10 characters';
  if (files.length + kept > MAX_FILES) e.photos = `Add at most ${MAX_FILES} photos`;
  else if (files.some((f) => !TYPES.includes(f.type))) e.photos = 'Photos must be JPEG, PNG or WebP';
  else if (files.some((f) => f.size > MAX_MB * 1024 * 1024)) e.photos = `Each photo must be ${MAX_MB} MB or smaller`;
  return e;
}

/**
 * Post an Item, and Edit listing at /marketplace/:id/edit (seller only). Not in the A2 wireframes: design-system form with
 * photo upload. Photos are compressed in the browser before upload; FYP/ESE Hardware gets extra fields.
 */
export default function PostItem() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState([]);
  const [kept, setKept] = useState([]); // photo URLs already on the listing (edit)
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [loadState, setLoadState] = useState(editing ? 'loading' : 'ready');

  useEffect(() => {
    if (!editing) return undefined;
    let alive = true;
    http
      .get(`/marketplace/items/${id}`)
      .then(({ data }) => {
        if (!alive) return;
        if (!data.isSeller) return setLoadState('forbidden');
        const it = data.item;
        setForm({
          title: it.title,
          category: it.category,
          condition: it.condition,
          price: String(it.price),
          description: it.description,
          contactPreference: it.contactPreference || 'in-app',
          contactValue: it.contact || '',
          projectType: it.hardware?.projectType || '',
          hardwareCondition: it.hardware?.condition || '',
          components: (it.hardware?.components || []).join('\n'),
        });
        setKept(it.photos || []);
        setLoadState('ready');
      })
      .catch(() => alive && setLoadState('error'));
    return () => {
      alive = false;
    };
  }, [editing, id]);

  // One object URL per selected file, released when the selection changes or the page closes.
  const previews = useMemo(() => files.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);

  const field = (key) => ({
    value: form[key],
    error: errors[key],
    onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const addFiles = async (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    setPreparing(true);
    const shrunk = await Promise.all(picked.map((f) => compressImage(f)));
    setPreparing(false);
    const next = [...files, ...shrunk].slice(0, Math.max(0, MAX_FILES - kept.length));
    setFiles(next);
    setErrors((er) => ({ ...er, photos: validate(form, next, kept.length).photos }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form, files, kept.length);
    setErrors(found);
    setMessage('');
    if (Object.keys(found).length) return;
    setBusy(true);
    const body = new FormData();
    for (const [k, v] of Object.entries(form)) body.append(k, String(v).trim());
    if (editing) body.append('keepPhotos', JSON.stringify(kept));
    for (const f of files) body.append('photos', f);
    const opts = { headers: { 'Content-Type': undefined } };
    try {
      const { data } = editing
        ? await http.patch(`/marketplace/items/${id}`, body, opts)
        : await http.post('/marketplace/items', body, opts);
      navigate(`/marketplace/${data.item.id}`);
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || (editing ? 'Could not save the listing.' : 'Could not post the item.'));
      setBusy(false);
    }
  };

  const backTo = editing ? `/marketplace/${id}` : '/marketplace';
  if (loadState === 'loading') return <Loading label="Loading listing" />;
  if (loadState !== 'ready') {
    return (
      <div className={styles.page}>
        <ErrorState
          message={loadState === 'forbidden' ? 'Only the seller can edit this listing.' : 'Could not load the listing.'}
        />
      </div>
    );
  }
  const slots = MAX_FILES - kept.length - files.length;

  return (
    <div className={styles.page}>
      <Link to={backTo} className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> {editing ? 'Back to the listing' : 'Back to Marketplace'}
      </Link>
      <PageHeader
        title={editing ? 'Edit listing' : 'Post an Item'}
        subtitle={
          editing
            ? 'Saving also renews the listing. Buyers who contacted you hear about price drops.'
            : 'Sell or give away something to verified NUST students.'
        }
      />
      <Card as="form" onSubmit={submit} noValidate className={styles.form}>
        {message && (
          <p role="alert" className={styles.alert}>
            {message}
          </p>
        )}
        <Input label="Item name" placeholder="e.g. Scientific Calculator" maxLength={100} {...field('title')} />
        <div className={styles.row}>
          <Input as="select" label="Category" {...field('category')}>
            <option value="">Choose…</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Input>
          <Input as="select" label="Condition" {...field('condition')}>
            <option value="">Choose…</option>
            {CONDITIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Input>
          <Input
            label="Price (PKR)"
            type="number"
            min="0"
            step="50"
            inputMode="numeric"
            placeholder="e.g. 2500"
            {...field('price')}
          />
        </div>
        <Input
          as="textarea"
          rows={5}
          maxLength={2000}
          label="Description"
          placeholder="Brand, model, age, any defects, where to meet…"
          {...field('description')}
        />

        {form.category === 'fyp' && (
          <fieldset className={styles.group}>
            <legend className={styles.legend}>FYP / ESE hardware details</legend>
            <div className={styles.pair}>
              <Input as="select" label="Project type" {...field('projectType')}>
                <option value="">Not specified</option>
                {PROJECT_TYPES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Input>
              <Input as="select" label="Does it work?" {...field('hardwareCondition')}>
                <option value="">Not specified</option>
                {HARDWARE_CONDITIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Input>
            </div>
            <Input
              as="textarea"
              rows={4}
              label="Components included"
              hint="One per line, up to 20 (buyers can search these)"
              placeholder={'Arduino Uno R3\nHC-05 Bluetooth module'}
              {...field('components')}
            />
          </fieldset>
        )}

        <fieldset className={styles.group}>
          <legend className={styles.legend}>How should buyers reach you?</legend>
          <div className={styles.pair}>
            <Input as="select" label="Contact preference" {...field('contactPreference')}>
              {CONTACTS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Input>
            {form.contactPreference !== 'in-app' && (
              <Input
                label={form.contactPreference === 'phone' ? 'Mobile / WhatsApp number' : 'Email address'}
                type={form.contactPreference === 'phone' ? 'tel' : 'email'}
                placeholder={form.contactPreference === 'phone' ? '0300-1234567' : 'you@example.com'}
                hint="Shown only to buyers who press Contact Seller"
                {...field('contactValue')}
              />
            )}
          </div>
        </fieldset>

        <fieldset className={styles.photos}>
          <legend className={styles.legend}>
            Photos (optional, up to {MAX_FILES}: JPEG, PNG or WebP, {MAX_MB} MB each)
          </legend>
          <ul className={styles.previews}>
            {kept.map((url, i) => (
              <li key={url}>
                <img src={url} alt={`Current photo ${i + 1}`} />
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove current photo ${i + 1}`}
                  onClick={() => setKept((k) => k.filter((u) => u !== url))}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
            {previews.map((p, i) => (
              <li key={p.url}>
                <img src={p.url} alt={`Selected photo ${i + 1}`} />
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => setFiles((fs) => fs.filter((f) => f !== p.file))}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
            {slots > 0 && (
              <li>
                <button
                  type="button"
                  className={styles.add}
                  onClick={() => fileRef.current?.click()}
                  disabled={preparing}
                  aria-busy={preparing || undefined}
                >
                  <ImagePlus size={22} aria-hidden="true" />
                  {preparing ? 'Preparing…' : 'Add photo'}
                </button>
              </li>
            )}
          </ul>
          <input
            ref={fileRef}
            type="file"
            accept={TYPES.join(',')}
            multiple
            onChange={addFiles}
            className="nc-sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />
          {errors.photos && (
            <p role="alert" className={styles.fieldError}>
              {errors.photos}
            </p>
          )}
        </fieldset>

        <div className={styles.actions}>
          <Button type="submit" loading={busy} disabled={preparing}>
            {editing ? 'Save changes' : 'Post Item'}
          </Button>
          <Button to={backTo} variant="outline">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
