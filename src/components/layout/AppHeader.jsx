import { formatDateShort, getTodayStr } from '../../storage';

export default function AppHeader({ settings, onLogout }) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <div>
          <h1 className="app-title">
            {settings.userName ? `המעקב של ${settings.userName}` : 'מעקב כושר ותזונה'}
          </h1>
          <p className="app-subtitle">היום: {formatDateShort(getTodayStr())}</p>
        </div>
        <div className="header-actions">
          <span className="goal-badge">{settings.goal}</span>
          <button type="button" className="logout-btn" onClick={onLogout} title="יציאה">
            יציאה
          </button>
        </div>
      </div>
    </header>
  );
}
