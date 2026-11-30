import { ArrowDown, ArrowRight, Binary, Database, GitBranch, Layers, ListOrdered, Sparkles } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useHealth } from "../api/hooks";
import { Footer } from "../components/AppShell";
import { ScoreRing } from "../components/ScoreRing";
import { formatCount } from "../lib/format";
import { bus } from "../three/bus";
import styles from "./Landing.module.css";

function useScrollProgress() {
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bus.scroll = max > 0 ? window.scrollY / max : 0;
      bus.invalidate();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      bus.scroll = 0;
    };
  }, []);
}

const ENGINE = [
  { icon: Layers, name: "Inverted index", text: "Skill → job lists, so only jobs sharing a skill are ever scored." },
  { icon: ListOrdered, name: "Min-heap Top-K", text: "Keeps the best K in O(m log K) instead of sorting every job." },
  { icon: GitBranch, name: "AVL salary tree", text: "Balanced range queries for the salary filter." },
  { icon: Binary, name: "Binary search", text: "Autocomplete over sorted skill aliases and job titles." },
  { icon: Database, name: "SHA-256 dedupe", text: "Repeated ads collapse to one before indexing." },
  { icon: Sparkles, name: "Multilingual embedding", text: "Vietnamese and English ads compared by meaning, not just words." },
];

export function Landing() {
  useScrollProgress();
  const health = useHealth();
  const jobs = health.data?.jobs_indexed;
  return (
    <div className={styles.landing}>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={`page ${styles.heroInner}`}>
          <div className={styles.copy}>
            <p className={styles.kicker}>
              <span className={styles.kickerDot} aria-hidden="true" /> The Living Index
            </p>
            <h1 id="hero-title">
              Find the jobs that fit you, <em>ranked by how well they match.</em>
            </h1>
            <p className={styles.lede}>
              Every point behind this text stands for job ads in the index. Tell Sortivra your skills and watch the field narrow to
              the few that fit, with the reason for every rank.
            </p>
            <div className={styles.ctas}>
              <Link to="/start" className="btn btn-accent btn-lg">
                Find my matches <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/how-it-works" className="btn btn-ghost-dark btn-lg">
                How the score works
              </Link>
            </div>
            <dl className={styles.stats}>
              <div>
                <dt>Jobs indexed</dt>
                <dd>{jobs != null ? formatCount(jobs) : "…"}</dd>
              </div>
              <div>
                <dt>Typical search</dt>
                <dd>&lt; 50 ms</dd>
              </div>
              <div>
                <dt>Semantic scoring</dt>
                <dd>{health.data ? (health.data.semantic_enabled ? "On" : "Off") : "…"}</dd>
              </div>
            </dl>
          </div>

          <figure className={styles.sample} aria-label="Example of a ranked result">
            <div className={styles.sampleHead}>
              <span className={styles.sampleRank}>#1</span>
              <ScoreRing score={0.87} size={72} onDark />
            </div>
            <p className={styles.sampleTitle}>Data Engineer</p>
            <p className={styles.sampleMeta}>Acme Vietnam · Hà Nội · Hybrid</p>
            <ul className={styles.sampleChips}>
              <li className="chip chip-matched">Python</li>
              <li className="chip chip-matched">SQL</li>
              <li className="chip chip-matched">ETL</li>
              <li className="chip chip-missing">
                <span className="visually-hidden">Missing: </span>Airflow
              </li>
            </ul>
            <div className={styles.sampleBars} aria-hidden="true">
              {[0.86, 0.79, 1, 1, 0.5].map((v, i) => (
                <span key={i} style={{ ["--v" as string]: v }} />
              ))}
            </div>
            <figcaption>Sample card. Your real matches come from the live index.</figcaption>
          </figure>
        </div>
        <a href="#how" className={styles.scrollCue}>
          <ArrowDown size={16} aria-hidden="true" /> Scroll into the index
        </a>
      </section>

      <section id="how" className={styles.band} aria-labelledby="how-title">
        <div className="page">
          <p className={styles.kicker}>Three steps</p>
          <h2 id="how-title" className={styles.bandTitle}>
            From a list of skills to a ranked shortlist.
          </h2>
          <ol className={styles.steps}>
            <li>
              <span className={styles.stepNo}>1</span>
              <h3>Tell us your skills</h3>
              <p>Drop a CV or type skills. Add years of experience, target roles and the cities you would work in.</p>
            </li>
            <li>
              <span className={styles.stepNo}>2</span>
              <h3>We search the index</h3>
              <p>The inverted index pulls only jobs that share a skill with you. Filters cut the pool further.</p>
            </li>
            <li>
              <span className={styles.stepNo}>3</span>
              <h3>See why you rank</h3>
              <p>Each job gets five scores, combined with fixed weights. A heap keeps the best K; every card shows its reasons.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className={styles.band} aria-labelledby="engine-title">
        <div className="page">
          <p className={styles.kicker}>Under the field</p>
          <h2 id="engine-title" className={styles.bandTitle}>
            Hand-written data structures, one job each.
          </h2>
          <ul className={styles.engine}>
            {ENGINE.map(({ icon: Icon, name, text }) => (
              <li key={name}>
                <Icon size={22} aria-hidden="true" />
                <h3>{name}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
          <p className={styles.engineNote}>
            Measured, not claimed: the <Link to="/insights">Insights page</Link> plots the optimised pipeline against a linear scan and full
            sort on the same data.
          </p>
        </div>
      </section>

      <section className={`${styles.band} ${styles.final}`} aria-labelledby="final-title">
        <div className="page">
          <h2 id="final-title">Your skills are the query.</h2>
          <p>About a minute to fill in. No account, no sign-up.</p>
          <Link to="/start" className="btn btn-ghost-dark btn-lg">
            Start a search <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <Footer dark />
    </div>
  );
}
