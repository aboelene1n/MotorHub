import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 20000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.response.use(
  (response) => {
    if (
      response.config.method !== 'get' &&
      (/^\/(?:admin\/)?vehicles(?:\/|$)/.test(response.config.url || '') ||
        /^\/admin\/users\/[^/]+\/archive$/.test(response.config.url || ''))
    )
      window.dispatchEvent(new Event('motorhub:vehicles-changed'));
    if (
      response.config.method !== 'get' &&
      !String(response.config.url).startsWith('/notifications')
    )
      window.dispatchEvent(new Event('motorhub:activity'));
    return response;
  },
  (error) => {
    if (
      [401, 403].includes(error.response?.status) &&
      (/\/auth\/profile$/.test(error.config?.url || '') ||
        (error.response?.status === 401 && !/\/auth\/login$/.test(error.config?.url || '')))
    )
      window.dispatchEvent(new Event('motorhub:session-expired'));
    return Promise.reject(error);
  },
);

export default api;
