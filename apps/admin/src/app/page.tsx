import ui from "../content/ui.json";
import LoginForm from "../components/login-form";
import { setupConfigured } from "../lib/setup-service";
export default function Admin() { const ready=setupConfigured();return <main className="admin-screen"><div className="admin-wordmark"><img src="/images/deneme-logo.webp" width="96" height="96" alt={ui.brand}/><span>{ui.caption}</span></div><section className="login-card"><span className="lock" aria-hidden="true">⌑</span><h1>{ui.title}</h1><p>{ui.intro}</p>{ready?<LoginForm/>:<fieldset disabled><label htmlFor="email">{ui.email}</label><input id="email" type="email" autoComplete="username"/><label htmlFor="password">{ui.password}</label><input id="password" type="password" autoComplete="current-password"/><button type="button" disabled>{ui.submit}</button></fieldset>}{!ready&&<div className="setup-notice"><strong>{ui.locked}</strong><p>{ui.description}</p></div>}<small>{ui.note}</small></section></main>; }

