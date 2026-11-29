import { useAuth } from '../context/AuthContext';
import { vehicleCatalog, listingYears, bodyTypes, formatPrice } from '../services/vehicleCatalog';
import GovernorateSelect from '../components/GovernorateSelect';
import useSmoothNavigate from '../hooks/useSmoothNavigate';
import SmoothLink from '../components/SmoothLink';
import { imageUrl, imageUploadData } from '../services/images';
import { useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
const blank = {
  title: '',
  brand: '',
  model: '',
  year: '',
  price: '',
  mileage: 0,
  transmission: 'Automatic',
  fuelType: 'Petrol',
  condition: 'Used',
  listingType: 'Sale',
  location: '',
  bodyType: '',
  description: '',
  images: [],
  status: 'Available',
};
const choices = {
  transmission: ['Automatic', 'Manual'],
  fuelType: ['Petrol', 'Diesel', 'Electric', 'Hybrid'],
  condition: ['Used', 'New'],
  listingType: ['Sale', 'Rent'],
  status: ['Available', 'Sold', 'Rented'],
};
export default function Sell() {
  const { user } = useAuth();
  const pendingUploads = useRef(new Set());
  useEffect(
    () => () => {
      for (const url of pendingUploads.current) api.delete(url).catch(() => {});
    },
    [],
  );
  async function removePhoto(url, index) {
    setForm((f) => ({ ...f, images: f.images.filter((_, j) => j !== index) }));
    if (pendingUploads.current.has(url)) {
      try {
        await api.delete(url);
        pendingUploads.current.delete(url);
      } catch {
        /* The scheduled orphan sweep retries discarded uploads. */
      }
    }
  }

  const [params] = useSearchParams(),
    edit = params.get('edit'),
    navigate = useSmoothNavigate();
  const [form, setForm] = useState(blank),
    [loading, setLoading] = useState(!!edit),
    [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setForm(blank);
    setLoading(!!edit);
    setError('');
    if (edit)
      api
        .get('/vehicles/' + edit)
        .then((r) => {
          if (active) setForm({ ...blank, ...r.data });
        })
        .catch((e) => {
          if (active) setError(e.response?.data?.message || 'Unable to load listing.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    return () => {
      active = false;
    };
  }, [edit]);
  const [customBrand, setCustomBrand] = useState(false);
  const [customModel, setCustomModel] = useState(false);
  const brands = Object.keys(vehicleCatalog).sort((a, b) => a.localeCompare(b));
  const models = vehicleCatalog[form.brand] || [];
  const change = (e) => {
    const { name, value } = e.target;
    if (name === 'price') {
      const raw = value.replaceAll(',', '');
      if (!/^\d*(\.\d{0,2})?$/.test(raw)) return;
      setForm((f) => ({ ...f, price: raw }));
    } else setForm((f) => ({ ...f, [name]: value }));
  };
  function selectBrand(e) {
    const other = e.target.value === '__other';
    setCustomBrand(other);
    setCustomModel(false);
    setForm((f) => ({ ...f, brand: other ? '' : e.target.value, model: '' }));
  }
  function selectModel(e) {
    const other = e.target.value === '__other';
    setCustomModel(other);
    setForm((f) => ({ ...f, model: other ? '' : e.target.value }));
  }
  const optionsWithCurrent = (options, current) =>
    current && !options.includes(String(current)) ? [String(current), ...options] : options;
  async function upload(e) {
    const files = Array.from(e.target.files);
    e.target.value = '';
    if (files.length + form.images.length > 8) {
      setError('Choose up to 8 images per listing.');
      return;
    }
    if (
      files.some(
        (f) =>
          !['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024,
      )
    ) {
      setError('Use PNG, JPEG or WebP images, up to 5 MB each.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      for (const file of files) {
        const data = await imageUploadData(file);
        const r = await api.post('/uploads', { data });
        pendingUploads.current.add(r.data.url);
        setForm((f) => ({ ...f, images: [...f.images, r.data.url] }));
      }
    } catch (e) {
      setError(e.response?.data?.message || e.message || 'Unable to upload image.');
    } finally {
      setUploading(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const payload = {
        ...form,
        year: Number(form.year),
        price: Number(form.price),
        mileage: Number(form.mileage),
      };
      const { data } = edit
        ? await api.put('/vehicles/' + edit, payload)
        : await api.post('/vehicles', payload);
      for (const url of data.vehicle.images) pendingUploads.current.delete(url);
      navigate('/cars/' + data.vehicle._id);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to save listing.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="container workspace">
      <div className="section-heading">
        <div>
          <span className="eyebrow red">SELL. RENT. CONNECT.</span>
          <h1>{edit ? 'Edit your listing' : 'List your vehicle'}</h1>
          <p>Clear details and great photos make a great first impression.</p>
        </div>
        <SmoothLink
          className="btn btn-secondary"
          to={user?.role === 'admin' ? '/admin?tab=vehicles' : '/my-listings'}
        >
          {user?.role === 'admin' ? 'Listing management' : 'My listings'}
        </SmoothLink>
      </div>
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {loading ? (
        <p role="status">Loading listing…</p>
      ) : (
        <form className="panel listing-form" onSubmit={submit}>
          <h2>01 / The essentials</h2>
          <div className="form-grid">
            {[
              ['title', 'Listing title'],
              ['brand', 'Brand'],
              ['model', 'Model'],
              ['year', 'Year'],
              ['price', form.listingType === 'Rent' ? 'Daily rate (EGP)' : 'Price (EGP)'],
              ['mileage', 'Mileage (km)'],
              ['location', 'Governorate'],
              ['bodyType', 'Body type (optional)'],
            ].map(([name, label]) => (
              <label key={name}>
                {label}
                {name === 'brand' ? (
                  <>
                    <select
                      name="brand"
                      value={customBrand ? '__other' : form.brand}
                      onChange={selectBrand}
                      required
                    >
                      <option value="">Select a brand</option>
                      {optionsWithCurrent(brands, customBrand ? '' : form.brand).map((brand) => (
                        <option key={brand}>{brand}</option>
                      ))}
                      <option value="__other">Other brand</option>
                    </select>
                    {customBrand && (
                      <input
                        aria-label="Other brand name"
                        name="brand"
                        value={form.brand}
                        onChange={(e) => {
                          change(e);
                          setForm((f) => ({ ...f, model: '' }));
                        }}
                        placeholder="Enter brand name"
                        maxLength={200}
                        required
                      />
                    )}
                  </>
                ) : name === 'model' ? (
                  <>
                    <select
                      name="model"
                      value={customModel ? '__other' : form.model}
                      onChange={selectModel}
                      disabled={!form.brand}
                      required
                    >
                      <option value="">
                        {form.brand ? 'Select a model' : 'Select a brand first'}
                      </option>
                      {optionsWithCurrent(models, customModel ? '' : form.model).map((model) => (
                        <option key={model}>{model}</option>
                      ))}
                      <option value="__other">Other model</option>
                    </select>
                    {customModel && (
                      <input
                        aria-label="Other model name"
                        name="model"
                        value={form.model}
                        onChange={change}
                        placeholder="Enter model name"
                        maxLength={200}
                        required
                      />
                    )}
                  </>
                ) : name === 'year' || name === 'bodyType' ? (
                  <select
                    name={name}
                    value={form[name]}
                    onChange={change}
                    required={name === 'year'}
                  >
                    <option value="">
                      {name === 'year' ? 'Select a year' : 'Select a body type (optional)'}
                    </option>
                    {optionsWithCurrent(name === 'year' ? listingYears : bodyTypes, form[name]).map(
                      (option) => (
                        <option key={option}>{option}</option>
                      ),
                    )}
                  </select>
                ) : name === 'location' ? (
                  <GovernorateSelect value={form.location} onChange={change} required />
                ) : (
                  <input
                    name={name}
                    value={name === 'price' ? formatPrice(form.price) : form[name]}
                    inputMode={name === 'price' ? 'decimal' : undefined}
                    pattern={name === 'price' ? '[0-9,]+([.][0-9]{1,2})?' : undefined}
                    onChange={change}
                    required={name !== 'bodyType' && name !== 'mileage'}
                    type={name === 'mileage' ? 'number' : 'text'}
                    min={name === 'year' ? 1900 : 0}
                    max={name === 'year' ? new Date().getFullYear() + 1 : undefined}
                    maxLength={200}
                  />
                )}
              </label>
            ))}
            {Object.entries(choices)
              .filter(([name]) => edit || name !== 'status')
              .map(([name, options]) => (
                <label key={name}>
                  {{ fuelType: 'Fuel type', listingType: 'Listing type' }[name] ||
                    name[0].toUpperCase() + name.slice(1)}
                  <select name={name} value={form[name]} onChange={change}>
                    {options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </label>
              ))}
          </div>
          <h2>02 / Tell its story</h2>
          <label>
            Description
            <textarea
              name="description"
              rows={5}
              value={form.description}
              onChange={change}
              required
              maxLength={5000}
            />
          </label>
          <h2>03 / Add photographs</h2>
          <p className="muted">
            Up to 8 PNG, JPEG or WebP photos, 5 MB each. Large photos are optimized for upload. The
            first image is your cover.
          </p>
          <label className="upload-label">
            Choose vehicle photos
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={upload}
              disabled={uploading || busy}
            />
          </label>
          {uploading && <p role="status">Uploading photographs…</p>}
          <div className="photo-strip">
            {form.images.map((url, i) => (
              <div key={url + i}>
                <img src={imageUrl(url)} alt={'Listing photo ' + (i + 1)} />
                <button type="button" onClick={() => removePhoto(url, i)}>
                  Remove photo {i + 1}
                </button>
              </div>
            ))}
          </div>
          <button className="btn btn-primary" disabled={busy || uploading}>
            {busy ? 'Saving…' : edit ? 'Save changes' : 'Publish listing'}
          </button>
        </form>
      )}
    </main>
  );
}
