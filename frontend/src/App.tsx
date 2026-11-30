import { lazy, Suspense, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Route, Routes, useLocation, useNavigate, useParams, useSearchParams, type Location } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { JobDrawer } from "./components/JobDrawer";
import { Landing } from "./pages/Landing";
import { Matching } from "./pages/Matching";
import { Results } from "./pages/Results";
import { Start } from "./pages/Start";
import { HowItWorks, NotFound, Saved } from "./pages/StaticPages";
import { useSceneCards } from "./state/scene";
import type { SceneMode } from "./three/bus";
import { SceneHost } from "./three/SceneHost";

const Insights = lazy(() => import("./pages/Insights").then((m) => ({ default: m.Insights })));

function JobRoute({ overlay }: { overlay: boolean }) {
  const { jobId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const close = () => (overlay ? navigate(-1) : navigate("/results"));
  return <JobDrawer jobId={jobId!} runId={params.get("run")} onClose={close} asPage={!overlay} />;
}

export function App() {
  const location = useLocation();
  const background = (location.state as { background?: Location } | null)?.background;
  const page = background ?? location;
  const mode: SceneMode = page.pathname === "/" ? "landing" : page.pathname === "/matching" ? "matching" : "hidden";
  const cards = useSceneCards();

  useEffect(() => {
    // the 3D routes sit on forest; set it on <body> so there is no white flash while the scene fades in
    document.body.dataset.immersive = String(mode !== "hidden");
  }, [mode]);

  const { t, i18n } = useTranslation();
  useEffect(() => {
    // /results sets its own title (it includes the count); everything else is static per route
    const titles: Record<string, string> = {
      "/": t("titles.home"),
      "/start": t("titles.start"),
      "/matching": t("titles.matching"),
      "/insights": t("titles.insights"),
      "/how-it-works": t("titles.howItWorks"),
      "/saved": t("titles.saved"),
    };
    if (titles[page.pathname]) document.title = titles[page.pathname];
    else if (page.pathname.startsWith("/jobs/")) document.title = t("titles.job");
    else if (page.pathname !== "/results") document.title = t("titles.notFound");
  }, [page.pathname, t, i18n.language]);

  useEffect(() => {
    if (!background) window.scrollTo(0, 0);
  }, [page.pathname, background]);

  return (
    <>
      <SceneHost mode={mode} cards={cards} />
      <AppShell immersive={mode !== "hidden"}>
        <Suspense fallback={<div className="page skeleton" style={{ height: 480, marginTop: 32 }} aria-busy="true" />}>
        <Routes location={page}>
          <Route path="/" element={<Landing />} />
          <Route path="/start" element={<Start />} />
          <Route path="/matching" element={<Matching />} />
          <Route path="/results" element={<Results />} />
          <Route path="/jobs/:jobId" element={<JobRoute overlay={false} />} />
          <Route
            path="/insights"
            element={
              <Insights />
            }
          />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/saved" element={<Saved />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </AppShell>
      {background && (
        <Routes>
          <Route path="/jobs/:jobId" element={<JobRoute overlay />} />
        </Routes>
      )}
    </>
  );
}
