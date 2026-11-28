import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
const Context = createContext();
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null),
    timer = useRef();
  const dismiss = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);
  const notify = useCallback((message, type = 'success') => {
    clearTimeout(timer.current);
    setToast({ message, type, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), 4500);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Context.Provider value={notify}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast && (
          <div className={'toast toast-' + toast.type} key={toast.id}>
            {toast.type === 'error' ? <AlertCircle size={19} /> : <CheckCircle2 size={19} />}
            <span>{toast.message}</span>
            <button aria-label="Dismiss notification" onClick={dismiss}>
              <X size={17} />
            </button>
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
export const useToast = () => useContext(Context);
