"use client";
import { useEffect, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";

export default function Home() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => { try { setToken(localStorage.getItem("token")); } catch {} }, []);
  const save = (t: string | null) => {
    setToken(t);
    try { t ? localStorage.setItem("token", t) : localStorage.removeItem("token"); } catch {}
  };
  return token ? <Genie key={token} token={token} logout={() => save(null)} /> : <Auth done={save} />;
}

function Auth({ done }: { done: (t: string) => void }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const body = { ...f, budget: f.budget ? Number(f.budget) : null,
      allergens: (f.allergens ?? "").split(",").map(s => s.trim()).filter(Boolean) };
    const res = await fetch(`/api/auth/${signup ? "signup" : "login"}`, { method: "POST", body: JSON.stringify(body) });
    const data = await res.json();
    res.ok ? done(data.token) : setError(data.hint ?? "Something went wrong. Try again.");
  }
  return (
    <form className="auth" onSubmit={submit}>
      <h1>Twiggy Genie</h1>
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password (8+ characters)" minLength={8} required />
      {signup && <>
        <input name="address" placeholder="Delivery address" required />
        <select name="city">{["Bengaluru","Mumbai","Delhi","Hyderabad","Chennai","Pune"].map(c => <option key={c}>{c}</option>)}</select>
        <select name="diet">{["veg","jain","eggetarian","nonveg"].map(d => <option key={d}>{d}</option>)}</select>
        <input name="allergens" placeholder="Allergies, e.g. peanut, dairy" />
        <input name="budget" type="number" min={1} placeholder="Usual budget in ₹" />
      </>}
      <button>{signup ? "Create account" : "Log in"}</button>
      <button type="button" className="link" onClick={() => setSignup(!signup)}>
        {signup ? "I already have an account" : "Create an account"}</button>
      <p role="alert">{error}</p>
    </form>
  );
}

function Genie({ token, logout }: { token: string; logout: () => void }) {
  const headers = { Authorization: `Bearer ${token}` };
  const { messages, sendMessage, status, error } = useChat({ transport: new DefaultChatTransport({ api: "/api/chat", headers }) });
  const [text, setText] = useState("");
  const [cart, setCart] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const busy = status === "submitted" || status === "streaming";
  const outputs = (m: any) => m.parts.filter((p: any) => p.type === "dynamic-tool" && p.output);
  const ids: string[] = messages.flatMap(m => outputs(m).filter((p: any) => p.toolName === "place_order" && p.output.orderId).map((p: any) => p.output.orderId));
  const lastReply = messages.at(-1)?.role === "assistant" ? messages.at(-1) : null;
  const awaiting = !busy && lastReply && outputs(lastReply).some((p: any) => p.toolName === "preview_order" && !p.output.error);

  useEffect(() => {
    const load = async () => {
      const get = async (u: string) => { const r = await fetch(u, { headers }); if (r.status === 401) logout(); return r.ok ? r.json() : null; };
      setCart(await get("/api/cart"));
      setOrders((await Promise.all(ids.map(i => get(`/api/orders/${i}`)))).filter(Boolean));
    };
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [ids.join(), busy]);

  const send = (s: string) => { if (s.trim() && !busy) { sendMessage({ text: s }); setText(""); } };
  return (
    <div className="shop">
      <main>
        <header><h1>Twiggy Genie</h1><button className="link" onClick={logout}>Log out</button></header>
        <section className="chat" aria-live="polite">
          {!messages.length && <p>Try “something spicy under ₹300 in 30 minutes, no peanuts”.</p>}
          {messages.map(m => <div key={m.id} className={m.role}>
            {m.parts.map((p: any, i) => p.type === "text" ? <p key={i}>{p.text}</p>
              : p.type === "dynamic-tool" ? <details key={i}><summary>{p.toolName}: {p.output?.error ? "refused" : p.output ? "done" : "running"}</summary>
                <pre>{JSON.stringify({ input: p.input, output: p.output }, null, 1)}</pre></details> : null)}
          </div>)}
          {error && <p role="alert">{error.message}</p>}
        </section>
        {awaiting && <button onClick={() => send("yes")}>Yes, go ahead</button>}
        <form onSubmit={e => { e.preventDefault(); send(text); }}>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="What would you like to eat?" aria-label="Message" />
          <button disabled={busy}>Send</button>
        </form>
      </main>
      <aside>
        <h2>{cart?.restaurant?.name ?? "Your cart"}</h2>
        {cart?.items.length ? <ul>{cart.items.map((i: any) => <li key={i.dishId}><span>{i.qty} × {i.name}</span><span>₹{i.qty * i.price}</span></li>)}
          <li className="total"><span>Total</span><span>₹{cart.total}</span></li></ul> : <p>Nothing added yet.</p>}
        {orders.map(o => <p key={o.orderId}>Order {o.orderId.slice(0, 8)}: <strong>{o.status.replaceAll("_", " ").toLowerCase()}</strong></p>)}
      </aside>
    </div>
  );
}
