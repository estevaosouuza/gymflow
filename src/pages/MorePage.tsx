import { useNavigate } from 'react-router-dom';

export function MorePage() {
  const navigate = useNavigate();

  const items = [
    { label: 'Perfil', path: '/perfil', desc: 'Dados pessoais e objetivo', icon: '👤' },
    { label: 'Biblioteca', path: '/biblioteca', desc: 'Exercícios salvos localmente', icon: '🏋️' },
    { label: 'Configurações', path: '/configuracoes', desc: 'Tema, alerta, backup e mais', icon: '⚙️' },
    { label: 'Fichas de Treino', path: '/fichas', desc: 'Gerencie planos, dias e exercícios', icon: '📋' },
  ];

  return (
    <div className="page page--more">
      <section className="card more-hero-card">
        <div className="tiny-label">Acesso rápido</div>
        <h2>Mais opções do app</h2>
        <p className="more-hero-card__text">Atalhos para perfil, biblioteca, configurações e gerenciamento completo das fichas.</p>
      </section>

      <div className="list-cards">
        {items.map((item) => (
          <button key={item.path} className="list-card more-link-card" onClick={() => navigate(item.path)}>
            <div className="more-link-card__leading">
              <span className="more-link-card__icon" aria-hidden="true">{item.icon}</span>
              <div>
                <div className="list-card__title more-link-card__title">{item.label}</div>
                <div className="list-card__desc more-link-card__desc">{item.desc}</div>
              </div>
            </div>
            <span className="more-link-card__arrow" aria-hidden="true">→</span>
          </button>
        ))}
      </div>
    </div>
  );
}
