import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ImagePlus, X } from 'lucide-react';
import http from '@core/api/http.js';
import { Button, Card, Input, PageHeader } from '@core/ui';
import { CATEGORIES, CONDITIONS } from '../constants.js';
import styles from './PostItem.module.css';

const MAX_FILES = 3;
const MAX_MB = 5;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const EMPTY = { title: '', category: '', condition: '', price: '', description: '' };

/** Client-side checks mirror the server (which re-validates everything, including file type and size). */
export function validate(form, files = []) {
  const e = {};
  if (form.title.trim().length < 3) e.title = 'Give the item a name (at least 3 characters)';
  if (!form.category) e.category = 'Choose a category';
  if (!form.condition) e.condition = 'Choose the condition';
  const price = Number(form.price);
  if (form.price === '' || !Number.isInteger(price) || price < 0) e.price = 'Enter a whole price in PKR (0 for free)';
  if (form.description.trim().length < 10) e.description = 'Describe the item in at least 10 characters';
  if (files.length > MAX_FILES) e.photos = `Add at most ${MAX_FILES} photos`;
  else if (files.some((f) => !TYPES.includes(f.type))) e.photos = 'Photos must be JPEG, PNG or WebP';
  else if (files.some((f) => f.size > MAX_MB * 1024 * 1024)) e.photos = `Each photo must be ${MAX_MB} MB or smaller`;
  return e;
}

/** Post an Item (not in the A2 wireframes: design-system form with photo upload). */
export default function PostItem() {
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // One object URL per selected file, released when the selection changes or the page closes.
  const previews = useMemo(() => files.map((f) => ({ file: f, url: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);

  const field = (key) => ({
    value: form[key],
    error: errors[key],
    onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const addFiles = (e) => {
    const next = [...files, ...Array.from(e.target.files || [])].slice(0, MAX_FILES);
    setFiles(next);
    setErrors((er) => ({ ...er, photos: validate(form, next).photos }));
    e.target.value = '';
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form, files);
    setErrors(found);
    setMessage('');
    if (Object.keys(found).length) return;
    setBusy(true);
    const body = new FormData();
    for (const [k, v] of Object.entries(form)) body.append(k, v.trim());
    for (const f of files) body.append('photos', f);
    try {
      const { data } = await http.post('/marketplace/items', body, { headers: { 'Content-Type': undefined } });
      navigate(`/marketplace/${data.item.id}`);
    } catch (err) {
      setErrors(err?.details || {});
      setMessage(err?.message || 'Could not post the item.');
      setBusy(false);
    }
  };

  return (
    <div className={styles.page}>
      <Link to="/marketplace" className={styles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to Marketplace
      </Link>
      <PageHeader title="Post an Item" subtitle="Sell or give away something to verified NUST students." />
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

        <fieldset className={styles.photos}>
          <legend className={styles.legend}>
            Photos (optional, up to {MAX_FILES}: JPEG, PNG or WebP, {MAX_MB} MB each)
          </legend>
          <ul className={styles.previews}>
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
            {files.length < MAX_FILES && (
              <li>
                <button type="button" className={styles.add} onClick={() => fileRef.current?.click()}>
                  <ImagePlus size={22} aria-hidden="true" />
                  Add photo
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
          <Button type="submit" loading={busy}>
            Post Item
          </Button>
          <Button to="/marketplace" variant="outline">
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
