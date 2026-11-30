import { Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { API_BASE } from "../api/client";
import { useHealth } from "../api/hooks";
import { useSavedJobs } from "../state/profile";
import styles from "./AppShell.module.css";

export function Wordmark() {
  return (
    <Link to="/" className={styles.wordmark} aria-label="Sortivra home">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="9" cy="10" r="2.6" fill="#9DC88D" />
        <circle cx="20" cy="8" r="1.8" fill="#9DC88D" />
        <circle cx="24" cy="19" r="3" fill="#F1B24A" />
        <circle cx="12" cy="22" r="2.1" fill="#9DC88D" />
        <circle cx="17" cy="15" r="1.4" fill="#FFFFFF" />
      </svg>
      <span>Sortivra</span>
    </Link>
  );
}

function Header({ overlay }: { overlay: boolean }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const saved = useSavedJobs();
  useEffect(() => setOpen(false), [location.pathname]);
  const links = (
    <>
      <NavLink to="/how-it-works">How it works</NavLink>
      <NavLink to="/insights">Insights</NavLink>
      <NavLink to="/saved">
        Saved{saved.length > 0 && <span className={styles.count}>{saved.length}</span>}
      </NavLink>
    </>
  );
  return (
    <header className={styles.header} data-overlay={overlay}>
      <div className={styles.bar}>
        <Wordmark />
        <nav className={styles.nav} aria-label="Main">
          {links}
        </nav>
        <Link to="/start" className={`btn btn-sm btn-ghost-dark ${styles.start}`}>
          Start
        </Link>
        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      {open && (
        <nav id="mobile-menu" className={styles.mobileNav} aria-label="Main mobile">
          {links}
          <Link to="/start">Start a search</Link>
        </nav>
      )}
    </header>
  );
}

function HealthBanner() {
  const health = useHealth();
  if (!health.isError) return null;
  return (
    <div className={styles.banner} role="status">
      <span className={styles.pulse} aria-hidden="true" />
      Search is starting up. Results will appear as soon as the API answers.
    </div>
  );
}

export function AppShell({ children, immersive }: { children: ReactNode; immersive: boolean }) {
  return (
    <div className={styles.shell} data-immersive={immersive}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header overlay={immersive} />
      <HealthBanner />
      <main id="main" className={styles.main} tabIndex={-1}>
        {children}
      </main>
      {!immersive && <Footer />}
    </div>
  );
}

export function Footer({ dark = false }: { dark?: boolean }) {
  return (
    <footer className={styles.footer} data-dark={dark}>
      <div className={`page ${styles.footerInner}`}>
        <Wordmark />
        <p>
          A COMP50065 class project. Job ads from the VietJobs dataset (MIT licence). Ranking runs on hand-written
          data structures; nothing about you is stored unless you tick the consent box.
        </p>
        <nav aria-label="Footer">
          <Link to="/how-it-works">How it works</Link>
          <Link to="/insights">Insights</Link>
          <a href={API_BASE.replace(/\/api\/v1\/?$/, "") + "/docs"}>API docs</a>
        </nav>
      </div>
    </footer>
  );
}
