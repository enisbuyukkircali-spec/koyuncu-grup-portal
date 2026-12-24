import '@/components/bulletin.css';
import './settings-bulletin.css';

export default function SettingsLayout({children}:{children:React.ReactNode}) {
  return <div className="settings-bulletin">{children}</div>;
}
