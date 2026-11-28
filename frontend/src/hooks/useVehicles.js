import { useEffect, useState } from 'react';
import api from '../services/api';
const cache = new Map(),
  pending = new Map();
let generation = 0;
window.addEventListener('motorhub:vehicles-changed', () => {
  generation++;
  cache.clear();
  pending.clear();
});
const payload = (data) => ({
  rows: data.vehicles,
  count: data.count ?? data.vehicles.length,
  page: data.page || 1,
  limit: data.limit || 12,
  totalPages: data.totalPages ?? 1,
});
function load(key, params) {
  if (pending.has(key)) return pending.get(key);
  const version = generation;
  const promise = api
    .get('/vehicles', { params })
    .then(({ data }) => {
      const result = payload(data);
      if (version === generation) {
        cache.delete(key);
        cache.set(key, { ...result, time: Date.now() });
        if (cache.size > 30) cache.delete(cache.keys().next().value);
      }
      return result;
    })
    .finally(() => {
      if (pending.get(key) === promise) pending.delete(key);
    });
  pending.set(key, promise);
  return promise;
}
export default function useVehicles(params, retry = 0) {
  const key = JSON.stringify(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '')
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const [tick, setTick] = useState(0),
    [state, setState] = useState(() => ({
      ...cache.get(key),
      rows: cache.get(key)?.rows || [],
      loading: !cache.has(key),
      loaded: cache.has(key),
      error: '',
    }));
  useEffect(() => {
    const refresh = () => setTick((v) => v + 1);
    window.addEventListener('motorhub:vehicles-changed', refresh);
    return () => window.removeEventListener('motorhub:vehicles-changed', refresh);
  }, []);
  useEffect(() => {
    let active = true;
    const cached = cache.get(key);
    if (cached && Date.now() - cached.time < 30000 && !retry) {
      setState({ ...cached, loading: false, loaded: true, error: '' });
      return;
    }
    setState((s) => ({ ...s, ...cached, loading: true, error: '' }));
    load(key, Object.fromEntries(JSON.parse(key)))
      .then((data) => {
        if (active) setState({ ...data, loading: false, loaded: true, error: '' });
      })
      .catch((e) => {
        if (active)
          setState((s) => ({
            ...s,
            loading: false,
            error: e.response?.data?.message || 'Unable to load vehicles. Please try again.',
          }));
      });
    return () => {
      active = false;
    };
  }, [key, retry, tick]);
  return state;
}
