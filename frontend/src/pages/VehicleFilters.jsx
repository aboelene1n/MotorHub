import { vehicleCatalog, listingYears, bodyTypes, formatPrice } from '../services/vehicleCatalog';
import GovernorateSelect from '../components/GovernorateSelect';
import useSmoothNavigate from '../hooks/useSmoothNavigate';
import SmoothLink from '../components/SmoothLink';
import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, MapPin, Wallet, Settings2 } from 'lucide-react';
import { readFilters, filterKeys } from '../services/filters';
export default function VehicleFilters() {
  const location = useLocation(),
    navigate = useSmoothNavigate(),
    [params] = useSearchParams();
  const base = location.pathname.startsWith('/rentals') ? '/rentals' : '/cars';
  const [form, setForm] = useState(() => readFilters(params)),
    [error, setError] = useState('');
  useEffect(() => {
    setForm(readFilters(new URLSearchParams(location.search)));
    setError('');
  }, [location.key]);
  const change = (e) => {
    setError('');
    const { name, value } = e.target;
    const raw = name.endsWith('Price') ? value.replaceAll(',', '') : value;
    if (name.endsWith('Price') && !/^\d*(\.\d{0,2})?$/.test(raw)) return;
    setForm((f) => ({ ...f, [name]: raw, ...(name === 'brand' ? { model: '' } : {}) }));
  };
  const yearError = error.includes('year') ? error : '';
  const priceError = error && !yearError ? error : '';
  const back = base + (params.toString() ? '?' + params.toString() : '');
  function apply(e) {
    e.preventDefault();
    const { minPrice, maxPrice } = form;
    if (
      [minPrice, maxPrice].some((v) => v !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0))
    ) {
      setError('Enter a valid price of zero or more.');
      return;
    }
    if (minPrice !== '' && maxPrice !== '' && Number(minPrice) > Number(maxPrice)) {
      setError('Your maximum price should be higher than your minimum.');
      return;
    }
    if (form.minYear && form.maxYear && Number(form.minYear) > Number(form.maxYear)) {
      setError('Your latest year should be the same as or later than your earliest year.');
      return;
    }
    const next = new URLSearchParams();
    if (params.get('sort')) next.set('sort', params.get('sort'));
    if (params.get('search')) next.set('search', params.get('search'));
    for (const k of filterKeys) if (form[k].trim()) next.set(k, form[k].trim());
    navigate(base + (next.toString() ? '?' + next.toString() : ''));
  }
  return (
    <main className="container workspace filter-page">
      <SmoothLink className="back-link" to={back}>
        <ArrowLeft size={16} />
        Back to {base === '/rentals' ? 'rentals' : 'the collection'}
      </SmoothLink>
      <header className="filter-heading">
        <span className="eyebrow">MAKE IT YOURS</span>
        <h1>Refine your search.</h1>
        <p>Narrow your results. All filters are optional.</p>
      </header>
      <form onSubmit={apply} className="refine-form">
        <section className="refine-section">
          <div className="refine-title">
            <Settings2 size={20} />
            <div>
              <h2>Your vehicle</h2>
              <p>Choose a brand, model, year range, or body type.</p>
            </div>
          </div>
          <div className="form-grid">
            {[
              ['brand', 'Brand', Object.keys(vehicleCatalog).sort((a, b) => a.localeCompare(b))],
              ['model', 'Model', vehicleCatalog[form.brand] || []],
              ['minYear', 'Year from', listingYears],
              ['maxYear', 'Year to', listingYears],
              ['bodyType', 'Body type', bodyTypes],
            ].map(([name, label, options]) => (
              <label key={name}>
                {label}
                <select
                  name={name}
                  aria-label={label}
                  value={form[name]}
                  onChange={change}
                  disabled={name === 'model' && !form.brand}
                  aria-invalid={name.endsWith('Year') && !!yearError}
                  aria-describedby={name.endsWith('Year') && yearError ? 'year-error' : undefined}
                >
                  <option value="">
                    {name === 'model' && !form.brand
                      ? 'Select a brand first'
                      : 'Any ' + label.toLowerCase()}
                  </option>
                  {form[name] && !options.includes(form[name]) && <option>{form[name]}</option>}
                  {options.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {yearError && (
            <p id="year-error" className="field-error" role="alert">
              {yearError}
            </p>
          )}
        </section>
        <section className="refine-section">
          <div className="refine-title">
            <Wallet size={20} />
            <div>
              <h2>Your budget</h2>
              <p>{base === '/rentals' ? 'Daily rental rate in EGP.' : 'Asking price in EGP.'}</p>
            </div>
          </div>
          <div className="form-grid">
            <label>
              Minimum price
              <div className="currency-input">
                <span aria-hidden="true">EGP</span>
                <input
                  inputMode="decimal"
                  type="text"
                  min="0"
                  pattern="[0-9,]+([.][0-9]{1,2})?"
                  aria-label="Minimum price"
                  name="minPrice"
                  aria-describedby={priceError ? 'price-error' : undefined}
                  aria-invalid={!!priceError}
                  value={formatPrice(form.minPrice)}
                  onChange={change}
                  placeholder="No minimum"
                />
              </div>
            </label>
            <label>
              Maximum price
              <div className="currency-input">
                <span aria-hidden="true">EGP</span>
                <input
                  inputMode="decimal"
                  type="text"
                  min="0"
                  pattern="[0-9,]+([.][0-9]{1,2})?"
                  aria-label="Maximum price"
                  name="maxPrice"
                  aria-invalid={!!priceError}
                  aria-describedby={priceError ? 'price-error' : undefined}
                  value={formatPrice(form.maxPrice)}
                  onChange={change}
                  placeholder="No maximum"
                />
              </div>
            </label>
          </div>
          {priceError && (
            <p id="price-error" className="field-error" role="alert">
              {priceError}
            </p>
          )}
        </section>
        <section className="refine-section">
          <div className="refine-title">
            <MapPin size={20} />
            <div>
              <h2>Closer to home</h2>
              <p>Choose where you want to find a vehicle.</p>
            </div>
          </div>
          <label>
            Governorate
            <GovernorateSelect value={form.location} onChange={change} />
          </label>
        </section>
        <section className="refine-section">
          <div className="refine-title">
            <Settings2 size={20} />
            <div>
              <h2>The way you drive</h2>
              <p>Choose what feels right.</p>
            </div>
          </div>
          <div className="form-grid">
            <label>
              Transmission
              <select name="transmission" value={form.transmission} onChange={change}>
                <option value="">Any transmission</option>
                <option>Automatic</option>
                <option>Manual</option>
              </select>
            </label>
            <label>
              Fuel type
              <select name="fuelType" value={form.fuelType} onChange={change}>
                <option value="">Any fuel type</option>
                {['Petrol', 'Diesel', 'Electric', 'Hybrid'].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
          </div>
        </section>
        <div className="filter-actions">
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setForm(Object.fromEntries(filterKeys.map((k) => [k, ''])));
              setError('');
            }}
          >
            Reset preferences
          </button>
          <button className="btn btn-primary" type="submit">
            Show vehicles <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </main>
  );
}
