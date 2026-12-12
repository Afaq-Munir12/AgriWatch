import { NavLink } from "react-router-dom";
import { Menu } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { useMobileNav } from "./MobileNavContext";

// Bottom tab bar for phones and tablets (below 1024px, where the side menu is hidden).
// The main pages are one tap away; "More" opens the full side menu.
// tabs: [{ to, icon, en, ur }]  (to is relative to basePath, "" = portal home)
export default function MobileTabBar({ tabs, basePath }) {
  const { lang } = useLanguage();
  const { open, toggle } = useMobileNav();
  const ur = lang === "ur";
  return (
    <nav className="aw-tabbar" aria-label={ur ? "اہم صفحات" : "Main pages"} dir={ur ? "rtl" : "ltr"}>
      {tabs.map(({ to, icon: Icon, en, ur: urLabel }) => (
        <NavLink key={to} to={`${basePath}${to}`} end={to === ""} className={({ isActive }) => `aw-tab ${isActive ? "is-active" : ""}`}>
          <Icon size={22} aria-hidden="true" />
          <span>{ur ? urLabel : en}</span>
        </NavLink>
      ))}
      <button type="button" className={`aw-tab ${open ? "is-active" : ""}`} onClick={toggle} aria-expanded={open}>
        <Menu size={22} aria-hidden="true" />
        <span>{ur ? "مزید" : "More"}</span>
      </button>
    </nav>
  );
}
