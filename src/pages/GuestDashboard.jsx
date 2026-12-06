import {Link} from "react-router-dom";
import logo from "../assets/logo.jpeg";
import Card from "../components/Card";
import LanguageToggle from "../components/LanguageToggle";
import ThemeToggle from "../components/ThemeToggle";
export default function GuestDashboard(){return <div className="min-h-screen bg-paper"><header className="border-b border-line bg-surface px-6 py-4 flex justify-between items-center"><Link to="/" className="flex items-center gap-3"><img src={logo} className="w-10 h-10 rounded-full" alt="AgriWatch"/><strong>AgriWatch Pakistan</strong></Link><div className="flex gap-3"><LanguageToggle/><ThemeToggle/></div></header><main className="max-w-3xl mx-auto p-6 sm:p-12"><Card><h1 className="font-display text-2xl font-semibold">Drought monitoring and forecasts</h1><p className="my-4 text-ink/70">Sign in to your existing farmer or public portal to view your area's forecast. The full national monitoring map is restricted to approved NDMA officers.</p><Link className="inline-block bg-primary text-white rounded-lg px-4 py-3" to="/login">Sign in</Link><Link className="ms-4 text-primary underline" to="/">Back to home</Link></Card></main></div>}
