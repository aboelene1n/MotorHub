import React from 'react';
import { installViewTransitionHandling } from './services/viewTransitions';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './premium.css';
import './features.css';
import './admin.css';
import './ux.css';

installViewTransitionHandling();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
