import { Link } from 'react-router-dom';

export function LandingPage() {
  return (
    <main className="public-page"><section className="page-intro" aria-labelledby="welcome-title">
      <div className="page-intro__content">
        <p className="eyebrow">Frontend foundation</p>
        <h2 id="welcome-title">A clear starting point for daily rental operations.</h2>
        <p className="page-intro__lede">
          The shared application shell, routing, design tokens, API boundary, and role-aware state are ready for the next feature modules.
        </p>
        <div className="foundation-grid">
          <article className="foundation-card"><span className="foundation-card__number">01</span><h3>One workspace</h3><p>Responsive navigation and layout primitives keep future screens consistent.</p></article>
          <article className="foundation-card"><span className="foundation-card__number">02</span><h3>Ready to connect</h3><p>A typed request boundary is prepared for later backend integrations.</p></article>
          <article className="foundation-card"><span className="foundation-card__number">03</span><h3>Role-aware by design</h3><p>Authentication and authorization seams are defined without implementing login.</p></article>
        </div>
        <div className="page-intro__actions"><Link className="button" to="/login">Sign in</Link><Link className="button button--secondary" to="/register">Customer registration</Link></div>
      </div>
      <div className="page-intro__accent" aria-hidden="true"><span className="accent-ring accent-ring--one" /><span className="accent-ring accent-ring--two" /><span className="accent-card">MCRMS</span></div>
    </section></main>
  );
}
