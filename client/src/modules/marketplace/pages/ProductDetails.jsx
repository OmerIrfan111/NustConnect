import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Cpu, Mail, MessageCircle, Pencil, Phone, RefreshCw, Trash2 } from 'lucide-react';
import http from '@core/api/http.js';
import { Badge, Button, Card, ErrorState, Loading, ReportButton, SampleDataBanner } from '@core/ui';
import ItemImage from '../components/ItemImage.jsx';
import {
  CATEGORY,
  CONDITION_LABEL,
  CONTACTS,
  HARDWARE_LABEL,
  PROJECT_TYPE_LABEL,
  formatPKR,
} from '../constants.js';
import styles from './ProductDetails.module.css';

/** Product Details (prototype screen `product`): photo, price, condition, seller, description, Contact Seller. */
export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data: body } = await http.get(`/marketplace/items/${id}`);
      setData(body);
    } catch (err) {
      setError(
        err?.status === 404 ? 'This item does not exist or was removed.' : err?.message || 'Could not load the item.',
      );
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn) => {
    setBusy(true);
    setActionError('');
    try {
      await fn();
    } catch (err) {
      setActionError(err?.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const contact = () =>
    run(async () => {
      const { data: body } = await http.post(`/marketplace/items/${id}/interest`);
      setData((d) => ({
        ...d,
        contacted: true,
        item: body.contact !== undefined ? { ...d.item, contact: body.contact } : d.item,
      }));
      setNotice(
        body.contact
          ? 'The seller has been notified. Their contact details are now shown in the seller card.'
          : 'The seller has been notified that you are interested in this item.',
      );
    });

  const setStatus = (status) =>
    run(async () => {
      const { data: body } = await http.patch(`/marketplace/items/${id}/status`, { status });
      setData((d) => ({ ...d, item: { ...body.item, contact: d.item.contact } }));
    });

  const renew = () =>
    run(async () => {
      const { data: body } = await http.post(`/marketplace/items/${id}/renew`);
      setData((d) => ({ ...d, item: { ...body.item, contact: d.item.contact } }));
      setNotice('Listing renewed: it is back in the Marketplace results.');
    });

  const remove = () =>
    run(async () => {
      if (!window.confirm('Delete this listing? This cannot be undone.')) return;
      await http.delete(`/marketplace/items/${id}`);
      navigate('/marketplace?mine=true', { replace: true });
    });

  const back = (
    <Link to="/marketplace" className={styles.back}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to Marketplace
    </Link>
  );

  if (error) {
    return (
      <div className={styles.page}>
        {back}
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) return <Loading label="Loading item" />;

  const { item, isSeller, contacted, interestCount } = data;
  const { seller } = item;
  const sold = item.status === 'sold';
  const prefLabel = CONTACTS.find((c) => c.value === item.contactPreference)?.label;
  const hw = item.hardware;

  return (
    <div className={styles.page}>
      {back}
      {item.isSample && <SampleDataBanner>Sample listing: a demo item, not a real offer.</SampleDataBanner>}

      <div className={styles.layout}>
        <div className={styles.gallery}>
          <ItemImage item={item} large index={photo} />
          {item.photos.length > 1 && (
            <div className={styles.thumbs} role="group" aria-label="Photos">
              {item.photos.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  className={i === photo ? styles.thumbOn : styles.thumb}
                  aria-pressed={i === photo}
                  onClick={() => setPhoto(i)}
                >
                  <img src={src} alt={`Photo ${i + 1} of ${item.title}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.info}>
          <p className={styles.category}>{CATEGORY[item.category]?.label}</p>
          <h1 className={styles.title}>{item.title}</h1>
          <p className={styles.price}>{formatPKR(item.price)}</p>
          <p className={styles.badges}>
            <Badge variant="new">Condition: {CONDITION_LABEL[item.condition]}</Badge>
            {sold && <Badge variant="full">Sold</Badge>}
          </p>

          <Card>
            <h2 className={styles.h2}>Seller</h2>
            <p className={styles.seller}>
              {seller.name} {seller.verified && <Badge variant="verified" />}
            </p>
            {(seller.department || seller.batch) && (
              <p className={styles.muted}>
                {[seller.department, seller.batch && `Batch ${seller.batch}`].filter(Boolean).join(' · ')}
              </p>
            )}
            {prefLabel && <p className={styles.muted}>Preferred contact: {prefLabel}</p>}
            {item.contact ? (
              <p className={styles.contact}>
                {item.contactPreference === 'phone' ? (
                  <a href={`tel:${item.contact.replace(/-/g, '')}`}>
                    <Phone size={16} aria-hidden="true" /> {item.contact}
                  </a>
                ) : (
                  <a href={`mailto:${item.contact}`}>
                    <Mail size={16} aria-hidden="true" /> {item.contact}
                  </a>
                )}
              </p>
            ) : (
              !isSeller &&
              item.contactPreference !== 'in-app' &&
              !sold && <p className={styles.muted}>Press Contact Seller to see their {item.contactPreference}.</p>
            )}
          </Card>

          {hw && (hw.projectType || hw.condition || hw.components.length > 0) && (
            <Card>
              <h2 className={styles.h2}>
                <Cpu size={18} aria-hidden="true" /> Hardware details
              </h2>
              {(hw.projectType || hw.condition) && (
                <p className={styles.badges}>
                  {hw.projectType && <Badge>{PROJECT_TYPE_LABEL[hw.projectType]}</Badge>}
                  {hw.condition && (
                    <Badge variant={hw.condition === 'working' ? 'verified' : 'new'}>{HARDWARE_LABEL[hw.condition]}</Badge>
                  )}
                </p>
              )}
              {hw.components.length > 0 && (
                <>
                  <h3 className={styles.h3}>Components included</h3>
                  <ul className={styles.components}>
                    {hw.components.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          )}

          <Card>
            <h2 className={styles.h2}>Description</h2>
            <p className={styles.description}>{item.description}</p>
          </Card>

          {actionError && (
            <p role="alert" className={styles.error}>
              {actionError}
            </p>
          )}
          {notice && (
            <p role="status" className={styles.notice}>
              {notice}
            </p>
          )}

          {isSeller ? (
            <Card className={styles.manage}>
              <h2 className={styles.h2}>Your listing</h2>
              {item.archived && (
                <p role="status" className={styles.archived}>
                  Archived: this listing is over 60 days old, so buyers no longer see it in the results. Renew it to
                  list it again.
                </p>
              )}
              <p className={styles.muted}>
                {interestCount === 1 ? '1 person has' : `${interestCount || 0} people have`} contacted you about this
                item.
              </p>
              <div className={styles.actions}>
                {sold ? (
                  <Button variant="outline" onClick={() => setStatus('available')} loading={busy}>
                    Mark as available
                  </Button>
                ) : (
                  <Button onClick={() => setStatus('sold')} loading={busy}>
                    Mark as sold
                  </Button>
                )}
                {item.archived && !sold && (
                  <Button onClick={renew} loading={busy}>
                    <RefreshCw size={16} aria-hidden="true" /> Renew listing
                  </Button>
                )}
                <Button to={`/marketplace/${item.id}/edit`} variant="outline">
                  <Pencil size={16} aria-hidden="true" /> Edit
                </Button>
                <Button variant="outline" onClick={remove} disabled={busy}>
                  <Trash2 size={16} aria-hidden="true" /> Delete
                </Button>
              </div>
            </Card>
          ) : (
            <div className={styles.actions}>
              <Button onClick={contact} loading={busy} disabled={sold || contacted}>
                <MessageCircle size={16} aria-hidden="true" />{' '}
                {contacted ? 'Seller notified' : sold ? 'Sold' : 'Contact Seller'}
              </Button>
              <ReportButton targetType="item" targetId={item.id} label="Report listing" />
            </div>
          )}
          <p className={styles.muted}>
            No payment or chat inside NUSTConnect yet: meet on campus to complete the sale.
          </p>
        </div>
      </div>
    </div>
  );
}
