import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getCatalogue } from "@/api/proxy";

export default function HomePage() {
  const [q, setQ] = useState("");
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getCatalogue(q, 1, 120);
        setItems(data.items);
        setTotal(data.total);
      } catch (e) {
        setError(String(e.message || e));
      } finally {
        setLoading(false);
      }
    }, q ? 350 : 0);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
      <h1 className="text-3xl font-black">Catalogue</h1>
      <p className="mt-1 text-sm text-muted">
        Via le proxy local vers anime-sama.tv — {total ? `${total} titres` : "chargement…"}
      </p>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Rechercher un anime…"
        className="mt-5 w-full max-w-xl rounded-xl border border-border bg-surface px-4 py-3 outline-none focus:border-primary"
      />
      {error && (
        <div className="mt-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm">
          Proxy local injoignable ({error}). Lance : <code>node proxy/server.cjs</code>
        </div>
      )}
      {loading ? (
        <p className="mt-8 text-muted">Chargement…</p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((a) => (
            <Link key={a.slug} to={`/anime/${a.slug}`} className="group overflow-hidden rounded-xl border border-border bg-surface">
              <div className="aspect-[3/4] overflow-hidden bg-black/40">
                {a.cover ? (
                  <img src={a.cover} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                ) : (
                  <div className="flex h-full items-center justify-center p-3 text-center text-xs text-muted">{a.title}</div>
                )}
              </div>
              <div className="p-3">
                <p className="truncate text-sm font-semibold">{a.title}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}