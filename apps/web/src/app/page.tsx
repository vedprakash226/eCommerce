import Link from "next/link";
import { Brand } from "../components/shared/Brand";
import { Icon } from "../components/shared/Icon";

export default function HomePage() {
  return (
    <main className="auth-page">
      <section className="auth-shell">
        <div className="auth-story">
          <div><Brand href="/" /><div className="auth-operational"><span />System operational</div></div>
          <div className="auth-story-copy"><h2>One dashboard for Flipkart and Meesho.</h2><p>Track orders, settlements, returns and profit across your seller accounts. Engineered for focused seller operations.</p></div>
          <p className="auth-story-footer">Nexus marketplace operations</p>
        </div>
        <div className="auth-form-panel">
          <div className="auth-form-content">
            <div className="auth-mobile-brand"><Brand href="/" /></div>
            <p className="eyebrow">Unified seller workspace</p>
            <h1 className="auth-heading">Operate Flipkart and Meesho with clarity.</h1>
            <p className="auth-subtitle">Connect seller APIs, reconcile settlements, and understand your estimated profit.</p>
            <div className="mt-8 grid gap-3">
              <Link className="button-primary w-full" href="/signup">Create account <Icon name="arrow" size={17} /></Link>
              <Link className="button-secondary w-full" href="/login">Log in</Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
