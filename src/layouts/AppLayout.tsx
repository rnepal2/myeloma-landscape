import { useAppData } from "../context/AppDataContext";
import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Footer } from "../components/layout/Footer";
import { Header } from "../components/layout/Header";
import { PageMetadata } from "../components/layout/PageMetadata";

export function AppLayout() {
  const location = useLocation();
  const { intelligence, sources } = useAppData();
  const [delayed, setDelayed] = useState(false);
  useEffect(
    () =>
      setDelayed(Date.now() - Date.parse(sources.generatedAt) > 9 * 86400000),
    [sources.generatedAt],
  );
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("profile"))
      window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);
  return (
    <div className="theme-obsidian min-h-screen bg-[#090b0e] text-[#f0f1ee]">
      <PageMetadata />
      <Header />
      {(delayed || intelligence.issues.length > 0) && (
        <Link
          to="/methodology"
          className="block bg-[#362817] p-3 text-center text-xs text-[#e5bc75]"
        >
          {delayed ? "Source refresh delayed. " : ""}
          {intelligence.issues.length > 0 &&
            "Partial coverage · " +
              intelligence.issues.length +
              " source exceptions. "}
          View refresh details
        </Link>
      )}
      <main>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
