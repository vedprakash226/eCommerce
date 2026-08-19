import { Brand } from "../shared/Brand";

export function AuthShell({
  title,
  subtitle,
  centered = false,
  children
}: Readonly<{
  title: string;
  subtitle: string;
  centered?: boolean;
  children: React.ReactNode;
}>) {
  return (
    <main className="auth-page">
      <section className={`auth-shell ${centered ? "auth-centered" : ""}`}>
        <div className="auth-story">
          <div><Brand href="/" /><div className="auth-operational"><span />System operational</div></div>
          <div className="auth-story-copy"><h2>One dashboard for every marketplace.</h2><p>Track orders, settlements, returns, products and profit from one secure seller workspace.</p></div>
          <p className="auth-story-footer">Nexus marketplace operations</p>
        </div>
        <div className="auth-form-panel">
          <div className="auth-form-content">
            <div className="auth-mobile-brand"><Brand href="/" /></div>
            <h1 className="auth-heading">{title}</h1>
            <p className="auth-subtitle">{subtitle}</p>
            {children}
          </div>
        </div>
      </section>
    </main>
  );
}
