import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import type { PaperLookupEntry } from "../types";

const VENUE_ALIASES = [
  ["AAAI", /aaai conference on artificial intelligence/i],
  ["AISTATS", /artificial intelligence and statistics/i],
  ["CoRL", /conference on robot learning/i],
  ["CVPR", /computer vision and pattern recognition/i],
  ["ICCV", /international conference on computer vision/i],
  ["ICLR", /international conference on learning representations/i],
  ["ICML", /international conference on machine learning/i],
  ["IJCAI", /international joint conference on artificial intelligence/i],
  ["NeurIPS", /neural information processing systems/i],
] as const;

function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function PaperLookup() {
  const [params, setParams] = useSearchParams();
  const [papers, setPapers] = useState<PaperLookupEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = params.get("q") ?? "";
  const venue = params.get("venue") ?? "";
  const year = params.get("year") ?? "";
  const hasFilters = Boolean(query || venue || year);

  useEffect(() => {
    let active = true;
    api.papers()
      .then((entries) => {
        if (active) setPapers(entries);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Could not load papers.");
      });
    return () => {
      active = false;
    };
  }, []);

  const { entries, venues, years } = useMemo(() => {
    const venues = new Set<string>();
    const years = new Set<number>();
    const entries = (papers ?? []).map((paper) => {
      const { id, title, authors, venue, year } = paper;
      const aliases = VENUE_ALIASES.filter(([, pattern]) => pattern.test(venue))
        .map(([alias]) => alias);
      if (venue.trim()) venues.add(venue.trim());
      for (const alias of aliases) venues.add(alias);
      if (year !== null) years.add(year);
      return {
        paper,
        names: normalize([title, ...authors, id].join(" ")),
        venueNames: normalize([venue, ...aliases].join(" ")),
      };
    });
    return {
      entries,
      venues: [...venues].sort((a, b) => a.localeCompare(b)),
      years: [...years].sort((a, b) => b - a),
    };
  }, [papers]);

  const nameTerms = normalize(query).split(" ").filter(Boolean);
  const venueTerm = normalize(venue);
  const matches = entries.filter(({ paper, names, venueNames }) =>
    nameTerms.every((term) => names.includes(term)) &&
    venueNames.includes(venueTerm) &&
    (!year || String(paper.year) === year),
  );

  function setFilter(key: "q" | "venue" | "year", value: string) {
    // The URL updates immediately, even when React has yet to render the previous filter change.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  return (
    <main className="atlas-page paper-lookup">
      <header className="atlas-page-header">
        <h1>Find a paper</h1>
        <Link to="/map" className="full-map-link">Return to atlas map</Link>
      </header>

      <form
        className="paper-lookup-filters"
        role="search"
        aria-label="Papers in your atlas"
        onSubmit={(event) => event.preventDefault()}
      >
        <label>
          Paper, model, or author
          <input
            type="search"
            value={query}
            onChange={(event) => setFilter("q", event.target.value)}
            placeholder="e.g. ProFITi"
          />
        </label>
        <label>
          Venue
          <input
            type="search"
            value={venue}
            onChange={(event) => setFilter("venue", event.target.value)}
            list="paper-venues"
            placeholder="e.g. AAAI"
          />
          <datalist id="paper-venues">
            {venues.map((value) => <option key={value} value={value} />)}
          </datalist>
        </label>
        <label>
          Year
          <select value={year} onChange={(event) => setFilter("year", event.target.value)}>
            <option value="">All years</option>
            {year && !years.some((value) => String(value) === year) ? <option value={year}>{year}</option> : null}
            {years.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
      </form>

      <div className="paper-lookup-status">
        <p role="status">
          {error ? null : papers === null ? "Loading papers…" : matches.length + (matches.length === 1 ? " paper" : " papers")}
        </p>
        {hasFilters ? (
          <button
            type="button"
            className="button button-quiet"
            onClick={() => setParams({ view: "papers" }, { replace: true })}
          >
            Clear filters
          </button>
        ) : null}
      </div>
      {error ? <div className="error-panel" role="alert">{error}</div> : null}
      {papers !== null && matches.length === 0 ? (
        <div className="empty-state compact">
          <h2>{papers.length ? "No papers match these filters" : "No papers in your atlas yet"}</h2>
        </div>
      ) : null}
      {matches.length > 0 ? (
        <ul className="paper-lookup-results" aria-label="Matching papers">
          {matches.map(({ paper }) => <PaperLookupResult key={paper.id} paper={paper} />)}
        </ul>
      ) : null}
    </main>
  );
}

function PaperLookupResult({ paper }: { paper: PaperLookupEntry }) {
  const { id, title, authors, year, venue, pdfUrl, canonicalUrl, directions } = paper;
  const paperParams = new URLSearchParams({ view: "library", paper: id });
  const metadata = [authors.join(", "), venue, year].filter(Boolean).join(" · ");
  const sourceUrl = pdfUrl ?? canonicalUrl;

  return (
    <li className="paper-lookup-result">
      <div>
        <h2>{title}</h2>
        {metadata ? <p>{metadata}</p> : null}
        {directions.length > 0 ? (
          <ul className="paper-lookup-directions" aria-label={"Directions for " + title}>
            {directions.map((direction) => (
              <li key={direction.id}>
                <Link to={"/nodes/" + encodeURIComponent(direction.id) + "?" + paperParams}>
                  {direction.title}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p>No linked directions</p>}
      </div>
      {sourceUrl ? (
        <a className="pdf-link" href={sourceUrl} target="_blank" rel="noreferrer">
          {pdfUrl ? "Open PDF" : "Open paper"} <span aria-hidden="true">↗</span>
        </a>
      ) : null}
    </li>
  );
}
