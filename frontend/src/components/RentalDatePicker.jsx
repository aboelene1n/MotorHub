import api from '../services/api';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, X, ArrowRight } from 'lucide-react';
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => new Date(s + 'T12:00:00');
const dateLabel = (s) =>
  s
    ? parse(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : 'Choose date';
const fullLabel = (d) =>
  d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const times = Array.from(
  { length: 48 },
  (_, i) => pad(Math.floor(i / 2)) + ':' + (i % 2 ? '30' : '00'),
);
function earliestTime() {
  const now = new Date();
  const slot = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 30);
  return times[slot] || null;
}
export default function RentalDatePicker({
  value,
  onChange,
  disabled = false,
  vehicleId,
  excludeBookingId,
}) {
  const dialog = useRef(null),
    trigger = useRef(null),
    grid = useRef(null);
  const [open, setOpen] = useState(false),
    [start, setStart] = useState(''),
    [end, setEnd] = useState(''),
    [pickup, setPickup] = useState('10:00'),
    [dropoff, setDropoff] = useState('10:00'),
    [month, setMonth] = useState(
      () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    ),
    [choosing, setChoosing] = useState('start'),
    [error, setError] = useState('');
  const [intervals, setIntervals] = useState([]),
    [availabilityLoading, setAvailabilityLoading] = useState(false),
    [availabilityError, setAvailabilityError] = useState(''),
    [retry, setRetry] = useState(0);
  const fromISO = new Date(
    Math.min(
      +new Date(month.getFullYear(), month.getMonth(), 1),
      start ? +new Date(start + 'T00:00:00') : Infinity,
    ),
  ).toISOString();
  const toISO = new Date(
    Math.max(
      +new Date(month.getFullYear(), month.getMonth() + 1, 1),
      end ? +new Date(new Date(end + 'T00:00:00').setDate(parse(end).getDate() + 1)) : 0,
      start ? +new Date(new Date(start + 'T00:00:00').setDate(parse(start).getDate() + 1)) : 0,
    ),
  ).toISOString();
  useEffect(() => {
    if (!open || !vehicleId) return;
    const c = new AbortController();
    setAvailabilityLoading(true);
    setAvailabilityError('');
    api
      .get('/vehicles/' + vehicleId + '/availability', {
        params: { from: fromISO, to: toISO, exclude: excludeBookingId || undefined },
        signal: c.signal,
      })
      .then((r) =>
        setIntervals(
          r.data.intervals.map((i) => ({
            start: +new Date(i.startDate),
            end: +new Date(i.endDate),
          })),
        ),
      )
      .catch((e) => {
        if (e.code !== 'ERR_CANCELED')
          setAvailabilityError(
            e.response?.data?.message || 'Couldn’t check availability. Please retry.',
          );
      })
      .finally(() => {
        if (!c.signal.aborted) setAvailabilityLoading(false);
      });
    return () => c.abort();
  }, [open, vehicleId, excludeBookingId, fromISO, toISO, retry]);
  const conflicts = (from, to) => intervals.some((i) => i.start < +to && i.end > +from);
  function dayInfo(d) {
    const startDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()),
      endDay = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    const reserved = conflicts(startDay, endDay);
    const full =
      reserved &&
      !times.some((t) => {
        const from = new Date(key(d) + 'T' + t),
          to = new Date(+from + 1800000);
        if (choosing === 'end' && start) {
          const pickupDate = new Date(start + 'T' + pickup);
          return from > pickupDate && !conflicts(pickupDate, from);
        }
        return from > new Date() && to <= endDay && !conflicts(from, to);
      });
    return { reserved, full };
  }
  const today = key(new Date()),
    minimum = earliestTime()
      ? today
      : key(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + 1));
  function show() {
    const s = value.startDate?.slice(0, 10) || '',
      e = value.endDate?.slice(0, 10) || '';
    setStart(s);
    setEnd(e);
    setPickup(value.startDate?.slice(11, 16) || '10:00');
    setDropoff(value.endDate?.slice(11, 16) || '10:00');
    const d = s ? parse(s) : parse(minimum);
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    setChoosing(s && !e ? 'end' : 'start');
    setError('');
    setOpen(true);
  }
  function close() {
    setOpen(false);
    dialog.current?.close();
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
    return () => {
      if (dialog.current?.open) dialog.current.close();
    };
  }, [open]);
  const first = new Date(month.getFullYear(), month.getMonth(), 1),
    offset = (first.getDay() + 6) % 7,
    last = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((offset + last) / 7) * 7 }, (_, i) => {
    const day = i - offset + 1;
    return day > 0 && day <= last ? new Date(month.getFullYear(), month.getMonth(), day) : null;
  });
  const previous = new Date(month.getFullYear(), month.getMonth() - 1, 1),
    canPrevious = key(new Date(month.getFullYear(), month.getMonth(), 0)) >= minimum;
  function choose(d) {
    const day = key(d);
    setError('');
    if (choosing === 'start' || !start || day < start) {
      setStart(day);
      setEnd('');
      setChoosing('end');
      if (day === today && (!earliestTime() || pickup < earliestTime()))
        setPickup(earliestTime() || '10:00');
    } else {
      setEnd(day);
      if (day === start && dropoff <= pickup)
        setDropoff(times[times.indexOf(pickup) + 1] || dropoff);
      setChoosing('start');
    }
  }
  function moveFocus(e, d) {
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!(e.key in steps)) return;
    e.preventDefault();
    let next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + steps[e.key]);
    if (key(next) < minimum) return;
    for (let i = 0; i < 366 && dayInfo(next).full; i++) {
      next = new Date(next.getFullYear(), next.getMonth(), next.getDate() + steps[e.key]);
      if (key(next) < minimum) return;
    }
    if (next.getMonth() !== month.getMonth() || next.getFullYear() !== month.getFullYear())
      setMonth(new Date(next.getFullYear(), next.getMonth(), 1));
    requestAnimationFrame(() => grid.current?.querySelector(`[data-day="${key(next)}"]`)?.focus());
  }
  function apply() {
    if (!start || !end) {
      setError('Choose a pickup date and a return date.');
      return;
    }
    const from = new Date(start + 'T' + pickup),
      to = new Date(end + 'T' + dropoff);
    if (from <= new Date()) {
      setError('Choose a pickup time in the future.');
      return;
    }
    if (to <= from) {
      setError('Return must be after pickup.');
      return;
    }
    if (availabilityLoading || availabilityError) {
      setError('Wait for availability to load, or retry the check.');
      return;
    }
    if (conflicts(from, to)) {
      setError('This range includes reserved times. Choose different dates or times.');
      return;
    }
    onChange({ startDate: start + 'T' + pickup, endDate: end + 'T' + dropoff });
    close();
  }
  const startValue = value.startDate?.slice(0, 10),
    endValue = value.endDate?.slice(0, 10);
  return (
    <div className="rental-date-picker">
      <button
        ref={trigger}
        type="button"
        className="rental-date-trigger"
        onClick={show}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Choose pickup and return dates"
      >
        <CalendarDays size={21} />
        <span>
          <small>Pickup</small>
          <strong>{dateLabel(startValue)}</strong>
          {startValue && <em>{value.startDate.slice(11, 16)}</em>}
        </span>
        <ArrowRight size={17} />
        <span>
          <small>Return</small>
          <strong>{dateLabel(endValue)}</strong>
          {endValue && <em>{value.endDate.slice(11, 16)}</em>}
        </span>
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="rental-calendar-dialog"
          aria-labelledby="rental-calendar-title"
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              const r = e.currentTarget.getBoundingClientRect();
              if (
                e.clientX < r.left ||
                e.clientX > r.right ||
                e.clientY < r.top ||
                e.clientY > r.bottom
              )
                close();
            }
          }}
        >
          <div className="calendar-dialog-heading">
            <div>
              <span className="eyebrow red">PLAN YOUR DRIVE</span>
              <h2 id="rental-calendar-title">Choose rental dates</h2>
            </div>
            <button
              type="button"
              className="calendar-icon-button"
              onClick={close}
              aria-label="Close calendar"
            >
              <X size={21} />
            </button>
          </div>
          <div className="calendar-selection">
            <button
              type="button"
              className={choosing === 'start' ? 'is-active' : ''}
              onClick={() => setChoosing('start')}
            >
              <small>Pickup date</small>
              <strong>{dateLabel(start)}</strong>
            </button>
            <button
              type="button"
              className={choosing === 'end' ? 'is-active' : ''}
              disabled={!start}
              onClick={() => setChoosing('end')}
            >
              <small>Return date</small>
              <strong>{dateLabel(end)}</strong>
            </button>
          </div>
          <p className="calendar-instruction" role="status">
            {start && end
              ? 'Dates selected. Adjust your times below.'
              : choosing === 'start'
                ? 'Select your pickup date.'
                : 'Now select your return date.'}
          </p>
          <div className="calendar-month">
            <button
              type="button"
              className="calendar-icon-button"
              aria-label="Previous month"
              disabled={!canPrevious}
              onClick={() => setMonth(previous)}
            >
              <ChevronLeft size={20} />
            </button>
            <h3 aria-live="polite">
              {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </h3>
            <button
              type="button"
              className="calendar-icon-button"
              aria-label="Next month"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            >
              <ChevronRight size={20} />
            </button>
          </div>
          <table ref={grid} className="rental-calendar-grid" aria-label="Rental date calendar">
            <thead>
              <tr>
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                  <th key={d} scope="col">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: cells.length / 7 }, (_, row) => (
                <tr key={row}>
                  {cells.slice(row * 7, row * 7 + 7).map((d, i) => {
                    if (!d) return <td key={i} />;
                    const day = key(d),
                      selected = day === start || day === end,
                      inside = start && end && day > start && day < end,
                      { reserved, full } = dayInfo(d);
                    return (
                      <td key={i} className={inside ? 'in-range' : ''}>
                        <button
                          type="button"
                          data-day={day}
                          className={
                            (selected ? 'is-selected ' : '') +
                            (day === today ? 'is-today ' : '') +
                            (reserved ? 'is-reserved' : '')
                          }
                          aria-label={
                            fullLabel(d) +
                            (full ? ' — unavailable' : reserved ? ' — partly reserved' : '')
                          }
                          aria-pressed={selected}
                          aria-current={day === today ? 'date' : undefined}
                          disabled={
                            day < minimum || full || availabilityLoading || !!availabilityError
                          }
                          onClick={() => choose(d)}
                          onKeyDown={(e) => moveFocus(e, d)}
                        >
                          {d.getDate()}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {vehicleId && (
            <div className="calendar-availability">
              <span className="calendar-reserved-key" />
              Reserved times
              {availabilityLoading && <span role="status">Checking availability…</span>}
            </div>
          )}
          {availabilityError && (
            <div className="calendar-error" role="alert">
              {availabilityError}
              <button type="button" className="text-button" onClick={() => setRetry((v) => v + 1)}>
                Retry availability
              </button>
            </div>
          )}
          <div className="calendar-time-row">
            <label>
              Pickup time
              <select
                aria-label="Pickup time"
                value={pickup}
                onChange={(e) => {
                  setPickup(e.target.value);
                  setError('');
                }}
              >
                {times.map((t) => (
                  <option
                    key={t}
                    disabled={
                      (start === today && (!earliestTime() || t < earliestTime())) ||
                      (!!start &&
                        conflicts(
                          new Date(start + 'T' + t),
                          new Date(+new Date(start + 'T' + t) + 1800000),
                        ))
                    }
                  >
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Return time
              <select
                aria-label="Return time"
                value={dropoff}
                onChange={(e) => {
                  setDropoff(e.target.value);
                  setError('');
                }}
              >
                {times.map((t) => (
                  <option
                    key={t}
                    disabled={
                      !!start &&
                      !!end &&
                      (new Date(end + 'T' + t) <= new Date(start + 'T' + pickup) ||
                        conflicts(new Date(start + 'T' + pickup), new Date(end + 'T' + t)))
                    }
                  >
                    {t}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {error && (
            <p className="calendar-error" role="alert">
              {error}
            </p>
          )}
          <div className="calendar-actions">
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setStart('');
                setEnd('');
                setChoosing('start');
                setError('');
              }}
            >
              Clear dates
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!start || !end || availabilityLoading || !!availabilityError}
              onClick={apply}
            >
              Apply dates
            </button>
          </div>
        </dialog>,
        document.body,
      )}
    </div>
  );
}
