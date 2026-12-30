import { Routes, Route } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import HomePage from "@/pages/HomePage";
import AnimePage from "@/pages/AnimePage";
import ScanPage from "@/pages/ScanPage";
import WatchPage from "@/pages/WatchPage";
import PlanningPage from "@/pages/PlanningPage";
import MyListPage from "@/pages/MyListPage";
import HistoryPage from "@/pages/HistoryPage";
import AchievementsPage from "@/pages/AchievementsPage";
import SettingsPage from "@/pages/SettingsPage";

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage key="tout" />} />
        <Route path="films" element={<HomePage key="films" kind="Film" title="Films" />} />
        <Route path="scans" element={<HomePage key="scans" kind="Scans" title="Scans" />} />
        <Route path="scan/:slug/:saison/:lang/:number" element={<ScanPage />} />
        <Route path="autres" element={<HomePage key="autres" kind="Autres" title="Autres séries" />} />
        <Route path="anime/:slug" element={<AnimePage />} />
        <Route path="watch/:slug/:saison/:lang/:ep" element={<WatchPage />} />
        <Route path="planning" element={<PlanningPage />} />
        <Route path="liste" element={<MyListPage />} />
        <Route path="historique" element={<HistoryPage />} />
        <Route path="succes" element={<AchievementsPage />} />
        <Route path="parametres" element={<SettingsPage />} />
        <Route path="*" element={<HomePage />} />
      </Route>
    </Routes>
  );
}
