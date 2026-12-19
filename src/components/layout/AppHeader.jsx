import { formatDateHeader, getTodayStr } from '../../storage';

export default function AppHeader({ settings, onLogout }) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <img
          src="/wellness-header-white.png"
          alt="Wellness Diary"
          className="app-header-logo"
        />
        <div className="header-actions">
          <p className="app-subtitle">היום: {formatDateHeader(getTodayStr())}</p>
          <button type="button" className="logout-btn" onClick={onLogout} title="יציאה">
            יציאה
          </button>
        </div>
      </div>
    </header>
  );
}
