import { useEffect } from "react";
import { useLocation } from "react-router-dom";
const pages: Record<string, [string, string]> = {
  "/": [
    "Myeloma Landscape — clinical and research intelligence",
    "Track multiple myeloma clinical development, reviewed treatment evidence, regulatory actions and weekly source changes.",
  ],
  "/pipeline": [
    "Treatment landscape | Myeloma Landscape",
    "Explore treatment lines, reviewed indications and investigational regimens, and linked registry studies.",
  ],
  "/trials": [
    "Clinical studies | Myeloma Landscape",
    "Search and filter multiple myeloma clinical studies by therapy, target, phase, status and country.",
  ],
  "/evidence": [
    "Clinical evidence | Myeloma Landscape",
    "Explore source-linked clinical outcomes, publications and research funding.",
  ],
  "/regulatory": [
    "Regulatory landscape | Myeloma Landscape",
    "Explore reviewed US indications, FDA obligations and retrieved regulatory, label and supply records.",
  ],
  "/methodology": [
    "Sources and limitations | Myeloma Landscape",
    "Read source coverage, retrieval status, definitions and limitations for Myeloma Landscape.",
  ],
};
export function PageMetadata() {
  const { pathname } = useLocation();
  useEffect(() => {
    const path = pathname.replace(/\/$/, "") || "/";
    const [title, description] = pages[path] ?? pages["/"];
    document.title = title;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", description);
    let canonical = document.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    canonical.href = `https://myeloma-landscape.pages.dev${path}`;
  }, [pathname]);
  return null;
}
