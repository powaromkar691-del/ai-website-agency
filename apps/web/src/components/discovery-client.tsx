"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownUp, Compass, ExternalLink, LoaderCircle, Search, ShieldCheck } from "lucide-react";
import AppShell from "@/components/app-shell";
import { apiFetch } from "@/lib/api";

type User = { name: string; email: string; role: string };
type Business = {
  id: string;
  name: string;
  category: string;
  website: string | null;
  websiteStatus: string;
  city: string;
  countryCode: string;
  sourceUrl: string;
};

const categories = ["restaurant", "cafe", "salon", "clinic", "retail", "hotel", "professional"];

export default function DiscoveryClient() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [city, setCity] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [category, setCategory] = useState("restaurant");
  const [limit, setLimit] = useState(20);
  const [results, setResults] = useState<Business[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ user: User }>("/api/v1/auth/me")
      .then(({ user: current }) => setUser(current))
      .catch((authError: unknown) => {
        const message = authError instanceof Error ? authError.message : "";
        if (message.includes("Authentication required")) router.replace("/login");
        else setError(message || "Could not verify workspace access.");
      });
  }, [router]);

  async function searchBusinesses(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setHasSearched(false);
    try {
      const response = await apiFetch<{ resultCount: number; businesses: Business[] }>("/api/v1/discovery/search", {
        method: "POST",
        body: JSON.stringify({ city, countryCode, category, limit }),
      });
      setResults(response.businesses);
      setHasSearched(true);
    } catch (searchError) {
      const message = searchError instanceof Error ? searchError.message : "The discovery request failed.";
      if (message.includes("Authentication required")) router.replace("/login");
      else setError(message);
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return <main className="boot-state">{error || "Checking workspace access..."}</main>;
  }

  return (
    <AppShell user={user}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">BUSINESS INTELLIGENCE</div>
          <h1>Business discovery</h1>
          <p>Search OpenStreetMap listings. Results are source-linked; website absence is never assumed.</p>
        </div>
      </div>
      <section className="discovery-search-panel">
        <div className="discovery-panel-title">
          <span className="discovery-icon"><Compass size={18} /></span>
          <div><h2>Find businesses</h2><p>Choose an area and category to run a source-backed search.</p></div>
        </div>
        <form className="discovery-form" onSubmit={searchBusinesses}>
          <div className="discovery-field city-field">
            <label htmlFor="city">City or locality</label>
            <input id="city" maxLength={120} minLength={2} onChange={(event) => setCity(event.target.value)} placeholder="e.g. Pune" required value={city} />
          </div>
          <div className="discovery-field country-field">
            <label htmlFor="country">Country code</label>
            <input id="country" maxLength={2} minLength={2} onChange={(event) => setCountryCode(event.target.value.toUpperCase())} placeholder="IN" required value={countryCode} />
          </div>
          <div className="discovery-field category-field">
            <label htmlFor="category">Business category</label>
            <select id="category" onChange={(event) => setCategory(event.target.value)} value={category}>
              {categories.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
            </select>
          </div>
          <div className="discovery-field limit-field">
            <label htmlFor="limit">Max results</label>
            <select id="limit" onChange={(event) => setLimit(Number(event.target.value))} value={limit}>
              {[10, 20, 50].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
          <button className="button button-primary discovery-submit" disabled={busy} type="submit">
            {busy ? <LoaderCircle className="spin" size={15} /> : <Search size={15} />}
            {busy ? "Searching sources..." : "Search businesses"}
          </button>
        </form>
        <div className="discovery-safety"><ShieldCheck size={14} /><span>Public OpenStreetMap data · Rate-limited · No outreach is sent</span></div>
      </section>

      {error && <div className="error-banner" role="alert">{error}</div>}

      <section className="discovery-results panel">
        <div className="results-header">
          <div><h2>Search results</h2><p>{hasSearched ? `${results.length} businesses found in checked sources` : "Results will be linked to their source and stored in your workspace."}</p></div>
          <button className="table-tool" disabled type="button" aria-label="Sorting is not available for this source-backed result set"><ArrowDownUp size={14} /> Sort</button>
        </div>
        {busy ? (
          <div className="results-empty"><LoaderCircle className="spin" size={21} /><strong>Checking public sources</strong><span>This may take a few seconds. Requests are rate-limited.</span></div>
        ) : !hasSearched ? (
          <div className="results-empty"><span className="results-empty-icon"><Search size={19} /></span><strong>Start with a location</strong><span>Searches use OpenStreetMap listings and save source attribution with each result.</span></div>
        ) : results.length === 0 ? (
          <div className="results-empty"><span className="results-empty-icon"><Compass size={19} /></span><strong>No matching listings found</strong><span>This means none were returned from the checked source, not that no such businesses exist.</span></div>
        ) : (
          <div className="table-scroll">
            <table className="business-table">
              <thead><tr><th>BUSINESS</th><th>CATEGORY</th><th>WEBSITE EVIDENCE</th><th>LOCATION</th><th>SOURCE</th></tr></thead>
              <tbody>
                {results.map((business) => (
                  <tr key={business.id}>
                    <td><strong>{business.name}</strong><small>Business record</small></td>
                    <td><span className="table-category">{business.category}</span></td>
                    <td><span className={`website-evidence ${business.website ? "evidence-likely" : "evidence-uncertain"}`}><i />{business.website ? "Website listed" : "Status uncertain"}</span></td>
                    <td>{business.city}, {business.countryCode}</td>
                    <td><a className="source-link" href={business.sourceUrl} rel="noreferrer" target="_blank">OpenStreetMap <ExternalLink size={12} /></a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {hasSearched && results.length > 0 && <div className="results-footnote">Website status is based only on the listing data. Verify ownership and reachability before qualification.</div>}
      </section>
    </AppShell>
  );
}