import { useAppContext } from '../../contexts/AppContext';

export function ToastContainer() {
  const { toast } = useAppContext();
  if (!toast) return null;

  return (
    <div className={`toast toast--${toast.type}`} role="alert">
      {toast.message}
    </div>
  );
}
