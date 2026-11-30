import { lazy, Suspense, useEffect } from "react";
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

const TITLES: Record<string, string> = {
  "/": "Sortivra · The Living Index",
  "/start": "Build your profile · Sortivra",
  "/matching": "Matching · Sortivra",
  "/insights": "Insights · Sortivra",
  "/how-it-works": "How it works · Sortivra",
  "/saved": "Saved jobs · Sortivra",
};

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

  useEffect(() => {
    if (TITLES[page.pathname]) document.title = TITLES[page.pathname];
    if (!background) window.scrollTo(0, 0);
  }, [page.pathname, background]);

  return (
    <>
      <SceneHost mode={mode} cards={cards} />
      <AppShell immersive={mode !== "hidden"}>
        <Routes location={page}>
          <Route path="/" element={<Landing />} />
          <Route path="/start" element={<Start />} />
          <Route path="/matching" element={<Matching />} />
          <Route path="/results" element={<Results />} />
          <Route path="/jobs/:jobId" element={<JobRoute overlay={false} />} />
          <Route
            path="/insights"
            element={
              <Suspense fallback={<div className="page skeleton" style={{ height: 480, marginTop: 32 }} aria-busy="true" />}>
                <Insights />
              </Suspense>
            }
          />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/saved" element={<Saved />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AppShell>
      {background && (
        <Routes>
          <Route path="/jobs/:jobId" element={<JobRoute overlay />} />
        </Routes>
      )}
    </>
  );
}
