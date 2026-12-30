import { Outlet, Link, useLocation } from "react-router-dom";
import { embeddedProxy } from "@/api/proxy";

export default function AppLayout() {
  const { pathname } = useLocation();
  const active = pathname === "/" || pathname === "";
  return (
    <div className="flex h-full w-full overflow-hidden bg-bg text-fg">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface p-4 md:flex">
        <Link to="/" className="mb-8 flex items-center gap-2 px-2 text-xl font-black tracking-wide">
          <span className="text-primary">N</span> Nartya
          <span className="ml-auto rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary">proxy</span>
        </Link>
        <nav className="flex flex-col gap-1 text-sm">
          <Link
            to="/"
            className={`rounded-lg px-3 py-2 font-semibold ${active ? "bg-primary/15 text-primary" : "text-muted hover:bg-white/5 hover:text-fg"}`}
          >
            Catalogue
          </Link>
          <span className="px-3 py-2 text-muted">Source : anime-sama.tv{embeddedProxy ? "" : " (proxy local :8787)"}</span>
        </nav>
        {!embeddedProxy && (
          <p className="mt-auto px-2 text-xs text-muted">Démarre le proxy : <code>node proxy/server.cjs</code></p>
        )}
      </aside>
      <main className="relative z-10 flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}