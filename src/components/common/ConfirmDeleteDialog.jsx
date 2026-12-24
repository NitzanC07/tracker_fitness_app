import { useEffect, useState } from 'react';

export default function ConfirmDeleteDialog() {
  const [request, setRequest] = useState(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const handleRequest = (event) => {
      setRequest(event.detail);
    };
    window.addEventListener('confirm-delete-request', handleRequest);
    return () => window.removeEventListener('confirm-delete-request', handleRequest);
  }, []);

  if (!request) return null;

  const resolveRequest = (confirmed) => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      request.resolve(confirmed);
      setRequest(null);
      setClosing(false);
    }, 180);
  };

  return (
    <div className={`confirm-dialog-backdrop ${closing ? 'closing' : 'open'}`} role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) resolveRequest(false);
    }}>
      <div className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-delete-title">
        <h3 id="confirm-delete-title" className="confirm-dialog-title">אישור מחיקה</h3>
        <p className="confirm-dialog-message">
          האם למחוק את <strong>{request.itemName}</strong>?
        </p>
        <div className="confirm-dialog-actions">
          <button type="button" className="btn btn-ghost" onClick={() => resolveRequest(false)}>
            ביטול
          </button>
          <button type="button" className="btn btn-danger" onClick={() => resolveRequest(true)} autoFocus>
            מחיקה
          </button>
        </div>
      </div>
    </div>
  );
}
