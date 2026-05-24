import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

interface HeaderProps {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: ReactNode;
}

export function Header({ title, showBack = false, onBack, rightAction }: HeaderProps) {
  const navigate = useNavigate();

  function handleBack() {
    if (onBack) onBack();
    else navigate(-1);
  }

  return (
    <header className="app-header">
      <div className="app-header__left">
        {showBack && (
          <button className="icon-btn" onClick={handleBack} aria-label="Voltar">
            ←
          </button>
        )}
      </div>
      <h1 className="app-header__title">{title}</h1>
      <div className="app-header__right">{rightAction ?? null}</div>
    </header>
  );
}
