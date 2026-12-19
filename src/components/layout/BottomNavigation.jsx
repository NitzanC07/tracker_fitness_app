const tabs = [
  { id: 'workouts', icon: '💪', label: 'אימונים' },
  { id: 'nutrition', icon: '🥗', label: 'תזונה' },
  { id: 'summary', icon: '📊', label: 'משקל וסיכום' },
  { id: 'settings', icon: '⚙️', label: 'הגדרות' },
];

export default function BottomNavigation({ activeTab, onChange }) {
  return (
    <nav className="bottom-nav">
      <div className="nav-inner">
        {tabs.map((tab) => (
          <button
            type="button"
            key={tab.id}
            className={`nav-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => onChange(tab.id)}
          >
            <span className="nav-icon">{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
