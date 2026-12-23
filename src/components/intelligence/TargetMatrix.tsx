import { useState, Fragment } from "react";
import { Link } from "react-router-dom";
import type { StrategicIntelligence } from "../../types";

export function TargetMatrix({
  rows,
}: {
  rows: StrategicIntelligence["targetLandscape"];
}) {
  const [showDetails, setShowDetails] = useState(false);
  const maxPhase3 = Math.max(1, ...rows.map((row) => row.phase3Trials));
  return (
    <div className="overflow-hidden rounded-lg border border-[#dbe5e1] bg-white">
      <button
        className="w-full border-b border-white/10 px-3 py-2 text-left text-xs text-[#a4afff] lg:hidden"
        aria-expanded={showDetails}
        onClick={() => setShowDetails(!showDetails)}
      >
        {showDetails ? "Hide" : "Show"} additional counts
      </button>
      <table className="w-full table-fixed text-left text-xs tabular-nums text-[#65797b]">
        <thead className="bg-[#eef3f0] text-[10px] uppercase tracking-wider">
          <tr>
            <th
              scope="col"
              className="w-[43%] py-3 pl-3 sm:w-[26%] sm:pl-5 lg:w-[22%]"
            >
              Target family
            </th>
            <th scope="col" className="w-[20%] sm:w-[14%] lg:w-[11%]">
              Trials
            </th>
            <th scope="col" className="sm:w-[28%] lg:w-[21%]">
              Phase 3
            </th>
            <th scope="col" className="hidden sm:table-cell lg:w-[11%]">
              Entities
            </th>
            <th scope="col" className="hidden sm:table-cell lg:w-[11%]">
              Sponsors
            </th>
            <th scope="col" className="hidden lg:table-cell">
              Research records
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const url = "/trials?target=" + encodeURIComponent(row.target);
            const research =
              (row.recentPublications === null
                ? "PubMed unqueried"
                : row.recentPublications.toLocaleString() + " PubMed") +
              " · " +
              row.recentGrants +
              " NIH";
            return (
              <Fragment key={row.target}>
                <tr className="border-t border-[#e3eae6] hover:bg-white/[.02]">
                  <th
                    scope="row"
                    className="py-3 pr-1 pl-3 text-[#e3e7ef] sm:pl-5 sm:text-[13px]"
                  >
                    <Link to={url} className="hover:underline">
                      {row.target}
                    </Link>
                  </th>
                  <td>
                    <Link
                      to={url}
                      className="inline-block py-3 font-semibold text-[#a4afff] hover:underline"
                      aria-label={
                        row.activeTrials + " active trials for " + row.target
                      }
                    >
                      {row.activeTrials}
                    </Link>
                  </td>
                  <td className="pr-3 sm:pr-8">
                    <Link
                      to={url + "&phase=PHASE3"}
                      className="flex items-center gap-2 py-3 font-semibold text-[#a4afff] hover:underline"
                      aria-label={
                        row.phase3Trials + " Phase 3 trials for " + row.target
                      }
                    >
                      <span className="w-5 shrink-0">{row.phase3Trials}</span>
                      <span
                        aria-hidden="true"
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[.065]"
                      >
                        <span
                          className="block h-full rounded-full bg-[#8595ff]"
                          style={{
                            width: (100 * row.phase3Trials) / maxPhase3 + "%",
                          }}
                        />
                      </span>
                    </Link>
                  </td>
                  <td className="hidden sm:table-cell">{row.activeAssets}</td>
                  <td className="hidden sm:table-cell">{row.sponsors}</td>
                  <td className="hidden lg:table-cell">{research}</td>
                </tr>
                {showDetails && (
                  <tr className="lg:hidden">
                    <td
                      colSpan={6}
                      className="px-3 pb-3 text-[11px] leading-5 sm:px-5"
                    >
                      <span className="sm:hidden">
                        {row.activeAssets} entities · {row.sponsors} sponsors
                        ·{" "}
                      </span>
                      {research}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
