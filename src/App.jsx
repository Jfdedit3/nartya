import { Routes, Route } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import HomePage from "@/pages/HomePage";
import AnimePage from "@/pages/AnimePage";
import WatchPage from "@/pages/WatchPage";

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="anime/:slug" element={<AnimePage />} />
        <Route path="watch/:slug/:saison/:lang/:ep" element={<WatchPage />} />
        <Route path="*" element={<HomePage />} />
      </Route>
    </Routes>
  );
}