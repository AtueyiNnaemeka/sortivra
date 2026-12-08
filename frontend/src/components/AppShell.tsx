import { Menu, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useLocation } from "react-router-dom";
import { API_BASE } from "../api/client";
import { useHealth } from "../api/hooks";
import { useSavedJobs } from "../state/profile";
import styles from "./AppShell.module.css";
import { LanguageSwitcher } from "./LanguageSwitcher";

const BRAND = "Sortivra";

/** The brand is never translated: translate="no" keeps page translators from touching it. */
export function Wordmark() {
  const { t } = useTranslation();
  return (
    <Link to="/" className={styles.wordmark} aria-label={t("nav.home")} translate="no">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="9" cy="10" r="2.6" fill="#9DC88D" />
        <circle cx="20" cy="8" r="1.8" fill="#9DC88D" />
        <circle cx="24" cy="19" r="3" fill="#F1B24A" />
        <circle cx="12" cy="22" r="2.1" fill="#9DC88D" />
        <circle cx="17" cy="15" r="1.4" fill="#FFFFFF" />
      </svg>
      <span>{BRAND}</span>
    </Link>
  );
}

function Header({ overlay }: { overlay: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const saved = useSavedJobs();
  useEffect(() => setOpen(false), [location.pathname]);
  // over the landing hero the bar is see-through; once light sections scroll under it, it turns solid
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!overlay) return;
    const onScroll = () => setScrolled(window.scrollY > 48);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [overlay]);
  const links = (
    <>
      <NavLink to="/how-it-works">{t("nav.howItWorks")}</NavLink>
      {/* Insights (benchmarks) is for markers and the curious, not for job seekers: footer link only */}
      <NavLink to="/saved">
        <span>{t("nav.saved")}</span>
        {saved.length > 0 && <span className={styles.count}>{saved.length}</span>}
      </NavLink>
    </>
  );
  return (
    <header className={styles.header} data-overlay={overlay} data-scrolled={overlay && scrolled}>
      <div className={styles.bar}>
        <Wordmark />
        <nav className={styles.nav} aria-label={t("nav.main")}>
          {links}
        </nav>
        <div className={styles.lang}>
          <LanguageSwitcher />
        </div>
        <Link to="/start" className={`btn btn-sm btn-ghost-dark ${styles.start}`}>
          {t("nav.start")}
        </Link>
        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      {open && (
        <nav id="mobile-menu" className={styles.mobileNav} aria-label={t("nav.mainMobile")}>
          {links}
          <Link to="/start">{t("nav.startSearch")}</Link>
          <div className={styles.mobileLang}>
            <LanguageSwitcher align="left" />
          </div>
        </nav>
      )}
    </header>
  );
}

function HealthBanner() {
  const { t } = useTranslation();
  const health = useHealth();
  if (!health.isError) return null;
  return (
    <div className={styles.banner} role="status">
      <span className={styles.pulse} aria-hidden="true" />
      <span>{t("banner.startingUp")}</span>
    </div>
  );
}

export function AppShell({ children, immersive }: { children: ReactNode; immersive: boolean }) {
  const { t } = useTranslation();
  return (
    <div className={styles.shell} data-immersive={immersive}>
      <a className="skip-link" href="#main">
        {t("nav.skip")}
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
  const { t } = useTranslation();
  return (
    <footer className={styles.footer} data-dark={dark}>
      <div className={`page ${styles.footerInner}`}>
        <Wordmark />
        <p>{t("footer.blurb")}</p>
        <nav aria-label={t("nav.footer")}>
          <Link to="/how-it-works">{t("nav.howItWorks")}</Link>
          <Link to="/insights">{t("nav.insights")}</Link>
          <a href={API_BASE.replace(/\/api\/v1\/?$/, "") + "/docs"}>{t("footer.apiDocs")}</a>
        </nav>
      </div>
    </footer>
  );
}
