import { Link, NavLink, Outlet } from "react-router-dom";
import { embeddedProxy } from "@/api/proxy";

const LINKS = [
  ["/", "Catalogue"],
  ["/films", "Films"],
  ["/scans", "Scans"],
  ["/autres", "Autres séries"],
  ["/planning", "Planning"],
  ["/liste", "Ma liste"],
  ["/historique", "Historique"],
  ["/succes", "Succès"],
  ["/parametres", "Paramètres"],
];

const linkClass = ({ isActive }) =>
  `whitespace-nowrap rounded-lg px-3 py-2 font-semibold ${isActive ? "bg-primary/15 text-primary" : "text-muted hover:bg-white/5 hover:text-text"}`;

const links = LINKS.map(([to, label]) => (
  <NavLink key={to} to={to} end={to === "/"} className={linkClass}>
    {label}
  </NavLink>
));

export default function AppLayout() {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg text-text md:flex-row">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface p-4 md:flex">
        <Link to="/" className="mb-8 flex items-center gap-2 px-2 text-xl font-black tracking-wide">
          <span className="text-primary">N</span> Nartya
        </Link>
        <nav className="flex flex-col gap-1 text-sm">{links}</nav>
        <p className="mt-auto px-2 text-xs text-muted">
          Source : anime-sama.tv
          {!embeddedProxy && (
            <>
              <br />
              Démarre le proxy : <code>node proxy/server.cjs</code>
            </>
          )}
        </p>
      </aside>
      <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-surface p-2 text-sm md:hidden">{links}</nav>
      <main className="relative z-10 flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
