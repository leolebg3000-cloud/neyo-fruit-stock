import React, { useEffect, useMemo, useState } from 'react'
import raw from './data/items.json'
import placeholder from './assets/placeholder.svg'
import { supabase, isSupabaseConfigured } from './lib/supabase'

type Category = 'Fruit' | 'Gamepass' | 'Skin'
type Item = {
  id: string
  name: string
  category: Category
  rarity: string
  demand: string
  valueDisplay: string
  value: number
  image: string
  source: string
}
type Data = {
  meta: {
    title: string
    updatedFrom: string
    sourceUrl: string
    note: string
  }
  items: Item[]
}

type TradeRow = {
  id: string
  user_id: string
  author: string
  title: string
  note: string | null
  offer_ids: string[]
  want_ids: string[]
  created_at: string
}

type MsgRow = {
  id: string
  trade_id: string
  user_id: string
  body: string
  created_at: string
}

type LiveStock = {
  ok: boolean
  source?: string
  fetchedAt?: number
  wikiUrl?: string
  normal?: string[]
  mirage?: string[]
  error?: string
  details?: string
}

const data = raw as unknown as Data
const DISCORD_INVITE = "https://discord.gg/mSPQNsF7pJ"

function formatNumber(n: number) {
  if (n >= 1_000_000_000) return `${(n/1_000_000_000).toFixed(2).replace(/\.00$/,'')}B`
  if (n >= 1_000_000) return `${(n/1_000_000).toFixed(2).replace(/\.00$/,'')}M`
  if (n >= 1_000) return `${(n/1_000).toFixed(2).replace(/\.00$/,'')}K`
  return String(n)
}

function wfl(yours: number, theirs: number, thresholdPct: number) {
  const denom = Math.max(theirs, 1)
  const diffPct = ((yours - theirs) / denom) * 100
  if (diffPct >= thresholdPct) return { label: 'WIN', cls: 'win', diffPct }
  if (diffPct <= -thresholdPct) return { label: 'LOSE', cls: 'lose', diffPct }
  return { label: 'FAIR', cls: 'fair', diffPct }
}

function Img({src, alt}: {src: string, alt: string}) {
  const [ok, setOk] = useState(true)
  return (
    <img
      src={ok ? src : placeholder}
      alt={alt}
      loading="lazy"
      onError={() => setOk(false)}
    />
  )
}

function DiscordIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style={{display:'block'}}>
      <path fill="currentColor" d="M20.317 4.369a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.078.037c-.211.375-.444.864-.608 1.249a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.249.077.077 0 0 0-.078-.037 19.736 19.736 0 0 0-4.885 1.515.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.027c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.105 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.371-.291a.074.074 0 0 1 .077-.01c3.927 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.099.246.197.372.291a.077.077 0 0 1-.006.128 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.04.106c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.87 19.87 0 0 0 6.002-3.03.077.077 0 0 0 .031-.055c.5-5.177-.838-9.673-3.548-13.66a.061.061 0 0 0-.031-.028ZM8.02 15.331c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.418 2.157-2.418 1.21 0 2.176 1.094 2.157 2.418 0 1.334-.955 2.419-2.157 2.419Zm7.974 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.418 2.157-2.418 1.21 0 2.176 1.094 2.157 2.418 0 1.334-.946 2.419-2.157 2.419Z"/>
    </svg>
  )
}

function uid() {
  return Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36)
}

export default function App() {
  const [view, setView] = useState<'values'|'calculator'|'trades'|'stock'>('values')

  const [tab, setTab] = useState<'all'|'fruits'|'gamepasses'|'skins'>('all')
  const [q, setQ] = useState('')
  const [rarity, setRarity] = useState<string>('All')
  const [sort, setSort] = useState<'valueDesc'|'valueAsc'|'az'|'za'>('valueDesc')

  // calculator
  const [threshold, setThreshold] = useState(5)
  const [offerYou, setOfferYou] = useState<Item[]>([])
  const [offerThem, setOfferThem] = useState<Item[]>([])

  // supabase auth
  const [sessionEmail, setSessionEmail] = useState<string | null>(null)
  const [sessionUserId, setSessionUserId] = useState<string | null>(null)
  const [authMode, setAuthMode] = useState<'signin'|'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [authBusy, setAuthBusy] = useState(false)

  // trades
  const [trades, setTrades] = useState<TradeRow[]>([])
  const [tradesLoading, setTradesLoading] = useState(false)
  const [tradeTitle, setTradeTitle] = useState('')
  const [tradeNote, setTradeNote] = useState('')
  const [tradeOffer, setTradeOffer] = useState<Item[]>([])
  const [tradeWant, setTradeWant] = useState<Item[]>([])
  const [activeTrade, setActiveTrade] = useState<TradeRow | null>(null)

  // messages
  const [msgs, setMsgs] = useState<MsgRow[]>([])
  const [msgText, setMsgText] = useState('')
  const [msgBusy, setMsgBusy] = useState(false)

  // live stock
  const [stockLoading, setStockLoading] = useState(false)
  const [liveStock, setLiveStock] = useState<LiveStock | null>(null)

  const items = data.items
  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items])

  const rarities = useMemo(() => {
    const set = new Set(items.map(i => i.rarity))
    return ['All', ...Array.from(set).sort((a,b)=>a.localeCompare(b))]
  }, [items])

  const filtered = useMemo(() => {
    let out = items.slice()

    if (tab === 'fruits') out = out.filter(i => i.category === 'Fruit')
    if (tab === 'gamepasses') out = out.filter(i => i.category === 'Gamepass')
    if (tab === 'skins') out = out.filter(i => i.category === 'Skin')

    const qq = q.trim().toLowerCase()
    if (qq) out = out.filter(i => i.name.toLowerCase().includes(qq))

    if (rarity !== 'All') out = out.filter(i => i.rarity === rarity)

    out.sort((a,b) => {
      if (sort === 'valueDesc') return b.value - a.value
      if (sort === 'valueAsc') return a.value - b.value
      if (sort === 'az') return a.name.localeCompare(b.name)
      return b.name.localeCompare(a.name)
    })

    return out
  }, [items, tab, q, rarity, sort])

  // calculator totals
  const youTotal = useMemo(() => offerYou.reduce((s,i)=>s+i.value, 0), [offerYou])
  const themTotal = useMemo(() => offerThem.reduce((s,i)=>s+i.value, 0), [offerThem])
  const verdict = useMemo(() => wfl(youTotal, themTotal, threshold), [youTotal, themTotal, threshold])

  function addTo(side: 'you'|'them', item: Item) {
    if (side === 'you') setOfferYou(prev => [...prev, item])
    else setOfferThem(prev => [...prev, item])
  }
  function removeFrom(side: 'you'|'them', idx: number) {
    if (side === 'you') setOfferYou(prev => prev.filter((_,i)=>i!==idx))
    else setOfferThem(prev => prev.filter((_,i)=>i!==idx))
  }
  function resetTrade() {
    setOfferYou([])
    setOfferThem([])
  }

  function addToPosted(side:'offer'|'want', item: Item){
    if(side==='offer') setTradeOffer(p=>[...p,item])
    else setTradeWant(p=>[...p,item])
  }
  function removeFromPosted(side:'offer'|'want', idx:number){
    if(side==='offer') setTradeOffer(p=>p.filter((_,i)=>i!==idx))
    else setTradeWant(p=>p.filter((_,i)=>i!==idx))
  }

  async function refreshTrades() {
    if (!supabase) return
    setTradesLoading(true)
    const { data: rows, error } = await supabase
      .from('trades')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    setTradesLoading(false)
    if (!error && rows) setTrades(rows as any)
  }

  async function loadMessages(tradeId: string) {
    if (!supabase) return
    const { data: rows } = await supabase
      .from('trade_messages')
      .select('*')
      .eq('trade_id', tradeId)
      .order('created_at', { ascending: true })
      .limit(300)
    setMsgs((rows as any) || [])
  }

  async function publishTrade() {
    if (!supabase || !sessionUserId || !sessionEmail) return
    const title = tradeTitle.trim() || 'Trade'
    const payload = {
      user_id: sessionUserId,
      author: sessionEmail,
      title,
      note: tradeNote.trim() || null,
      offer_ids: tradeOffer.map(i=>i.id),
      want_ids: tradeWant.map(i=>i.id),
    }
    const { error } = await supabase.from('trades').insert(payload)
    if (!error) {
      setTradeTitle('')
      setTradeNote('')
      setTradeOffer([])
      setTradeWant([])
      await refreshTrades()
    }
  }

  async function sendMessage() {
    if (!supabase || !activeTrade || !sessionUserId) return
    const body = msgText.trim()
    if (!body) return
    setMsgBusy(true)
    const { error } = await supabase.from('trade_messages').insert({
      trade_id: activeTrade.id,
      user_id: sessionUserId,
      body,
    })
    setMsgBusy(false)
    if (!error) setMsgText('')
  }

  async function signInUp() {
    if (!supabase) return
    setAuthBusy(true)
    setAuthError(null)
    try {
      if (authMode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) setAuthError(error.message)
      } else {
        const { error } = await supabase.auth.signUp({ email, password })
        if (error) setAuthError(error.message)
        else setAuthError('Vérifiez votre email pour confirmer le compte, puis reconnectez-vous.')
      }
    } finally {
      setAuthBusy(false)
    }
  }

  async function signOut() {
    if (!supabase) return
    await supabase.auth.signOut()
  }

  async function fetchStock(){
    setStockLoading(true)
    try{
      const res = await fetch('/.netlify/functions/stock')
      const js = await res.json()
      setLiveStock(js)
    } catch (e:any) {
      setLiveStock({ ok:false, error: String(e) })
    } finally {
      setStockLoading(false)
    }
  }

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      const s = data.session
      setSessionEmail(s?.user?.email ?? null)
      setSessionUserId(s?.user?.id ?? null)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      setSessionEmail(s?.user?.email ?? null)
      setSessionUserId(s?.user?.id ?? null)
    })
    return () => { sub.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (view === 'stock' && !liveStock && !stockLoading) fetchStock()
    if (view === 'trades' && supabase) refreshTrades()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view])

  // realtime messages
  useEffect(() => {
    if (!supabase || !activeTrade) return
    loadMessages(activeTrade.id)
    const channel = supabase
      .channel('trade:'+activeTrade.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trade_messages', filter: `trade_id=eq.${activeTrade.id}` }, () => {
        loadMessages(activeTrade.id)
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [activeTrade?.id])

  const sourceName = data.meta.sourceUrl?.includes('fruityblox') ? 'FruityBlox' : 'Source'

  return (
    <div className="container">
      <div className="header">
        <div className="brand">
          <img className="logoImg" src="/logo.svg" alt="Neyo logo" />
          <div>
            <div className="h1">Neyo Fruit Stock</div>
            <div className="sub">
              Live stock · Fruit value · trade and more · Source: <a href={data.meta.sourceUrl} target="_blank" rel="noreferrer">{sourceName}</a>
            </div>
          </div>
        </div>

        <div className="nav">
          <button className={"tab "+(view==='values'?'active':'')} onClick={()=>setView('values')}>Valeurs</button>
          <button className={"tab "+(view==='calculator'?'active':'')} onClick={()=>setView('calculator')}>Calculator</button>
          <button className={"tab "+(view==='trades'?'active':'')} onClick={()=>setView('trades')}>Trades</button>
          <button className={"tab "+(view==='stock'?'active':'')} onClick={()=>setView('stock')}>Stock</button>
          <a className="tabIcon" href={DISCORD_INVITE} target="_blank" rel="noreferrer" title="Discord">
            <DiscordIcon />
          </a>
        </div>
      </div>

      {/* VALUES */}
      {view === 'values' ? (
        <div className="panel" style={{marginTop:16}}>
          <div className="panelHeader">
            <div>
              <div style={{fontWeight:900}}>Value List</div>
              <div className="small">Valeur + demande (fruits, gamepasses, limited).</div>
            </div>
            <div className="controls">
              <input className="input" value={q} onChange={e=>setQ(e.target.value)} placeholder="Rechercher..." />
              <select className="select" value={tab} onChange={e=>setTab(e.target.value as any)}>
                <option value="all">Tout</option>
                <option value="fruits">Fruits</option>
                <option value="gamepasses">Gamepasses</option>
                <option value="skins">Limited</option>
              </select>
              <select className="select" value={rarity} onChange={e=>setRarity(e.target.value)}>
                {rarities.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
              <select className="select" value={sort} onChange={e=>setSort(e.target.value as any)}>
                <option value="valueDesc">Valeur ↓</option>
                <option value="valueAsc">Valeur ↑</option>
                <option value="az">A → Z</option>
                <option value="za">Z → A</option>
              </select>
            </div>
          </div>

          <div className="list">
            {filtered.map(item => (
              <div className="card" key={item.id}>
                <div className="cardTop">
                  <div className="thumb"><Img src={item.image} alt={item.name} /></div>
                  <div style={{minWidth:0}}>
                    <div className="cardTitle" title={item.name}>{item.name}</div>
                    <div className="meta">
                      <span className="chip">{item.category}</span>
                      <span className="chip">{item.rarity}</span>
                      {item.demand && item.demand !== '—' ? <span className="chip">Demande: {item.demand}</span> : null}
                    </div>
                  </div>
                </div>
                <div className="cardBottom">
                  <div className="value">{item.valueDisplay || "—"} <span className="small">({formatNumber(item.value)})</span></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* CALCULATOR */}
      {view === 'calculator' ? (
        <div className="splitPanel">
          <div className="splitGrid">
            <div className="splitCol">
              <div className="panel panelBare">
                <div className="panelHeader">
                  <div>
                    <div style={{fontWeight:900}}>Ajouter des items</div>
                    <div className="small">Recherchez puis ajoutez à “Vous” ou “Lui”.</div>
                  </div>
                  <div className="controls">
                    <input className="input" value={q} onChange={e=>setQ(e.target.value)} placeholder="Rechercher..." />
                    <select className="select" value={tab} onChange={e=>setTab(e.target.value as any)}>
                      <option value="all">Tout</option>
                      <option value="fruits">Fruits</option>
                      <option value="gamepasses">Gamepasses</option>
                      <option value="skins">Limited</option>
                    </select>
                    <select className="select" value={rarity} onChange={e=>setRarity(e.target.value)}>
                      {rarities.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <select className="select" value={sort} onChange={e=>setSort(e.target.value as any)}>
                      <option value="valueDesc">Valeur ↓</option>
                      <option value="valueAsc">Valeur ↑</option>
                      <option value="az">A → Z</option>
                      <option value="za">Z → A</option>
                    </select>
                  </div>
                </div>

                <div className="list">
                  {filtered.map(item => (
                    <div className="card" key={item.id}>
                      <div className="cardTop">
                        <div className="thumb"><Img src={item.image} alt={item.name} /></div>
                        <div style={{minWidth:0}}>
                          <div className="cardTitle" title={item.name}>{item.name}</div>
                          <div className="meta">
                            <span className="chip">{item.category}</span>
                            <span className="chip">{item.rarity}</span>
                            {item.demand && item.demand !== '—' ? <span className="chip">Demande: {item.demand}</span> : null}
                          </div>
                        </div>
                      </div>
                      <div className="cardBottom">
                        <div className="value">{item.valueDisplay || "—"} <span className="small">({formatNumber(item.value)})</span></div>
                        <div className="btnRow">
                          <button className="btn primary" onClick={()=>addTo('you', item)}>→ Vous</button>
                          <button className="btn" onClick={()=>addTo('them', item)}>→ Lui</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="splitCol">
              <div className="panel panelBare">
                <div className="panelHeader">
                  <div>
                    <div style={{fontWeight:900}}>Trade Simulator</div>
                    <div className="small">W/F/L basé sur la différence de valeur.</div>
                  </div>
                  <div className="controls">
                    <label className="small" style={{display:'flex', gap:8, alignItems:'center'}}>
                      Seuil:
                      <input
                        className="input"
                        style={{width:90, minWidth: 90}}
                        type="number"
                        min={0}
                        step={1}
                        value={threshold}
                        onChange={e=>setThreshold(Number(e.target.value))}
                      />
                      %
                    </label>
                    <button className="btn danger" onClick={resetTrade}>Reset</button>
                  </div>
                </div>

                <div className="trade">
                  <div className="tradeBox">
                    <div className="tradeHead">
                      <div className="tradeTitle">Votre offre</div>
                      <div className="pills"><span className="pill">Total: {formatNumber(youTotal)}</span></div>
                    </div>
                    <div className="tradeItems">
                      {offerYou.length === 0 ? <div className="small">Ajoutez des items depuis la liste.</div> : null}
                      {offerYou.map((it, idx) => (
                        <div className="tradeItem" key={idx}>
                          <Img src={it.image} alt={it.name} />
                          <div style={{minWidth:0}}>
                            <div className="tradeItemName">{it.name}</div>
                            <div className="tradeItemMeta">{it.valueDisplay} {it.demand && it.demand !== '—' ? `• Demande: ${it.demand}` : ''}</div>
                          </div>
                          <div className="tradeItemRight"><button className="btn" onClick={()=>removeFrom('you', idx)}>Retirer</button></div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="tradeBox">
                    <div className="tradeHead">
                      <div className="tradeTitle">Son offre</div>
                      <div className="pills"><span className="pill">Total: {formatNumber(themTotal)}</span></div>
                    </div>
                    <div className="tradeItems">
                      {offerThem.length === 0 ? <div className="small">Ajoutez des items depuis la liste.</div> : null}
                      {offerThem.map((it, idx) => (
                        <div className="tradeItem" key={idx}>
                          <Img src={it.image} alt={it.name} />
                          <div style={{minWidth:0}}>
                            <div className="tradeItemName">{it.name}</div>
                            <div className="tradeItemMeta">{it.valueDisplay} {it.demand && it.demand !== '—' ? `• Demande: ${it.demand}` : ''}</div>
                          </div>
                          <div className="tradeItemRight"><button className="btn" onClick={()=>removeFrom('them', idx)}>Retirer</button></div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="tradeBox">
                    <div className="tradeHead">
                      <div className="tradeTitle">Résultat</div>
                      <span className={`badge ${verdict.cls}`}>{verdict.label}</span>
                    </div>
                    <div className="small">
                      Différence: <b>{verdict.diffPct.toFixed(2)}%</b> (seuil ±{threshold}%).
                      <br />
                      <b>WIN</b> = vous surpayez • <b>LOSE</b> = vous gagnez en valeur.
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      ) : null}

      {/* TRADES */}
      {view === 'trades' ? (
        <div className="splitPanel">
          <div className="splitGrid">
            <div className="splitCol">
              <div className="panel panelBare">
                <div className="panelHeader">
                  <div>
                    <div style={{fontWeight:900}}>Trades</div>
                    <div className="small">Publiez un trade et discutez directement dans le trade.</div>
                  </div>
                  <div className="controls">
                    {sessionEmail ? (
                      <>
                        <span className="pill">{sessionEmail}</span>
                        <button className="btn" onClick={signOut}>Logout</button>
                      </>
                    ) : null}
                    <button className="btn" onClick={refreshTrades} disabled={!supabase || tradesLoading}>
                      {tradesLoading ? "..." : "Rafraîchir"}
                    </button>
                  </div>
                </div>

                {!isSupabaseConfigured() ? (
                  <div style={{padding:14}}>
                    <div className="tradeBox">
                      <div className="tradeHead">
                        <div className="tradeTitle">Configuration requise</div>
                        <span className="badge fair">INFO</span>
                      </div>
                      <div className="small">
                        Pour activer Trades (comptes + chat) : configurez <b>VITE_SUPABASE_URL</b> et <b>VITE_SUPABASE_ANON_KEY</b> sur Netlify.
                        Le fichier <code>supabase/schema.sql</code> est fourni.
                      </div>
                    </div>
                  </div>
                ) : null}

                {!sessionEmail && isSupabaseConfigured() ? (
                  <div style={{padding:14, display:'grid', gap:12}}>
                    <div className="tradeBox">
                      <div className="tradeHead">
                        <div className="tradeTitle">Connexion</div>
                        <div className="pills">
                          <button className={"btn "+(authMode==='signin'?'primary':'')} onClick={()=>setAuthMode('signin')}>Sign in</button>
                          <button className={"btn "+(authMode==='signup'?'primary':'')} onClick={()=>setAuthMode('signup')}>Sign up</button>
                        </div>
                      </div>
                      <div style={{display:'grid', gap:10, marginTop:10}}>
                        <input className="input" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
                        <input className="input" placeholder="Password" type="password" value={password} onChange={e=>setPassword(e.target.value)} />
                        {authError ? <div className="small" style={{color:'var(--danger)'}}>{authError}</div> : null}
                        <button className="btn primary" onClick={signInUp} disabled={authBusy}>
                          {authBusy ? "..." : (authMode==='signin' ? "Sign in" : "Create account")}
                        </button>
                      </div>
                    </div>

                    <div className="small">
                      En créant un compte, vous pourrez publier des trades et envoyer des messages.
                    </div>
                  </div>
                ) : null}

                {sessionEmail && isSupabaseConfigured() ? (
                  <div style={{padding:14, display:'grid', gap:12}}>
                    <div className="tradeBox">
                      <div className="tradeHead">
                        <div className="tradeTitle">Publier un trade</div>
                      </div>
                      <div style={{display:'grid', gap:10, marginTop:10}}>
                        <input className="input" value={tradeTitle} onChange={e=>setTradeTitle(e.target.value)} placeholder="Titre (ex: Dragon contre Kitsune)" />
                        <textarea className="input" style={{minHeight:70}} value={tradeNote} onChange={e=>setTradeNote(e.target.value)} placeholder="Note (optionnel)" />
                        <div className="grid" style={{gridTemplateColumns:'1fr 1fr', gap:12}}>
                          <div className="tradeBox" style={{margin:0}}>
                            <div className="tradeHead">
                              <div className="tradeTitle">Offre</div>
                              <span className="pill">{formatNumber(tradeOffer.reduce((s,i)=>s+i.value,0))}</span>
                            </div>
                            <div className="tradeItems">
                              {tradeOffer.length===0 ? <div className="small">Ajoutez depuis la liste (à droite).</div> : null}
                              {tradeOffer.map((it, idx)=>(
                                <div className="tradeItem" key={idx}>
                                  <Img src={it.image} alt={it.name} />
                                  <div className="tradeItemName" style={{minWidth:0}}>{it.name}</div>
                                  <div className="tradeItemRight"><button className="btn" onClick={()=>removeFromPosted('offer', idx)}>Retirer</button></div>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="tradeBox" style={{margin:0}}>
                            <div className="tradeHead">
                              <div className="tradeTitle">Want</div>
                              <span className="pill">{formatNumber(tradeWant.reduce((s,i)=>s+i.value,0))}</span>
                            </div>
                            <div className="tradeItems">
                              {tradeWant.length===0 ? <div className="small">Ajoutez depuis la liste (à droite).</div> : null}
                              {tradeWant.map((it, idx)=>(
                                <div className="tradeItem" key={idx}>
                                  <Img src={it.image} alt={it.name} />
                                  <div className="tradeItemName" style={{minWidth:0}}>{it.name}</div>
                                  <div className="tradeItemRight"><button className="btn" onClick={()=>removeFromPosted('want', idx)}>Retirer</button></div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        <button className="btn primary" onClick={publishTrade} disabled={tradeOffer.length===0 || tradeWant.length===0}>
                          Publier
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

              </div>
            </div>

            <div className="splitCol">
              <div className="panel panelBare">
                <div className="panelHeader">
                  <div>
                    <div style={{fontWeight:900}}>Explorer & discuter</div>
                    <div className="small">Cliquez un trade pour ouvrir la discussion.</div>
                  </div>
                  <div className="controls">
                    <input className="input" value={q} onChange={e=>setQ(e.target.value)} placeholder="Rechercher..." />
                    <select className="select" value={tab} onChange={e=>setTab(e.target.value as any)}>
                      <option value="all">Tout</option>
                      <option value="fruits">Fruits</option>
                      <option value="gamepasses">Gamepasses</option>
                      <option value="skins">Limited</option>
                    </select>
                  </div>
                </div>

                <div className="list">
                  {filtered.map(item => (
                    <div className="card" key={item.id}>
                      <div className="cardTop">
                        <div className="thumb"><Img src={item.image} alt={item.name} /></div>
                        <div style={{minWidth:0}}>
                          <div className="cardTitle">{item.name}</div>
                          <div className="meta">
                            <span className="chip">{item.category}</span>
                            <span className="chip">{item.rarity}</span>
                          </div>
                        </div>
                      </div>
                      <div className="cardBottom">
                        <div className="value">{item.valueDisplay || "—"}</div>
                        <div className="btnRow">
                          <button className="btn primary" onClick={()=>addToPosted('offer', item)}>→ Offre</button>
                          <button className="btn" onClick={()=>addToPosted('want', item)}>→ Want</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{padding:14}}>
                  <div className="tradeBox">
                    <div className="tradeHead">
                      <div className="tradeTitle">Trades publiés</div>
                      <span className="pill">{trades.length}</span>
                    </div>
                    <div className="tradeItems">
                      {trades.length===0 ? <div className="small">Aucun trade pour l’instant.</div> : null}
                      {trades.map(t => {
                        const offer = (t.offer_ids || []).map(id=>byId.get(id)).filter(Boolean) as Item[]
                        const want = (t.want_ids || []).map(id=>byId.get(id)).filter(Boolean) as Item[]
                        const offerTotal = offer.reduce((s,i)=>s+i.value,0)
                        const wantTotal = want.reduce((s,i)=>s+i.value,0)
                        const v = wfl(offerTotal, wantTotal, 5)
                        return (
                          <button
                            key={t.id}
                            className="tradeRowBtn"
                            onClick={() => setActiveTrade(t)}
                            style={{textAlign:'left'}}
                          >
                            <div style={{display:'flex', gap:10, justifyContent:'space-between', flexWrap:'wrap', alignItems:'center'}}>
                              <div style={{minWidth:0}}>
                                <div className="tradeItemName">{t.title}</div>
                                <div className="small">par {t.author} • {new Date(t.created_at).toLocaleString()}</div>
                              </div>
                              <div style={{display:'flex', gap:10, alignItems:'center', flexWrap:'wrap'}}>
                                <span className={`badge ${v.cls}`}>{v.label}</span>
                                <span className="pill">{formatNumber(offerTotal)} → {formatNumber(wantTotal)}</span>
                              </div>
                            </div>
                            <div className="small" style={{marginTop:6}}>
                              <b>Offre</b>: {offer.map(x=>x.name).join(', ') || '—'}<br/>
                              <b>Want</b>: {want.map(x=>x.name).join(', ') || '—'}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {activeTrade ? (
                    <div className="tradeBox" style={{marginTop:12}}>
                      <div className="tradeHead">
                        <div className="tradeTitle">Discussion</div>
                        <div className="pills">
                          <span className="pill">{activeTrade.title}</span>
                          <button className="btn" onClick={()=>{ setActiveTrade(null); setMsgs([]) }}>Fermer</button>
                        </div>
                      </div>

                      {!sessionEmail ? (
                        <div className="small" style={{padding:10}}>
                          Connectez-vous pour envoyer des messages.
                        </div>
                      ) : (
                        <>
                          <div className="chat">
                            {msgs.length===0 ? <div className="small">Aucun message.</div> : null}
                            {msgs.map(m => (
                              <div key={m.id} className={"chatMsg "+(m.user_id===sessionUserId ? "me":"")}>
                                <div className="small" style={{opacity:.8}}>{new Date(m.created_at).toLocaleString()}</div>
                                <div>{m.body}</div>
                              </div>
                            ))}
                          </div>
                          <div className="chatComposer">
                            <input className="input" value={msgText} onChange={e=>setMsgText(e.target.value)} placeholder="Écrire un message..." />
                            <button className="btn primary" onClick={sendMessage} disabled={msgBusy || !msgText.trim()}>
                              {msgBusy ? "..." : "Envoyer"}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ) : null}

                </div>
              </div>
            </div>

          </div>
        </div>
      ) : null}

      {/* STOCK */}
      {view === 'stock' ? (
        <div className="panel" style={{marginTop:16}}>
          <div className="panelHeader">
            <div>
              <div style={{fontWeight:900}}>Fruits en stock (live)</div>
              <div className="small">Normal + Mirage.</div>
            </div>
            <div className="controls">
              <button className={"btn "+(stockLoading?'':'primary')} onClick={fetchStock} disabled={stockLoading}>
                {stockLoading ? "..." : "Rafraîchir"}
              </button>
            </div>
          </div>

          <div style={{padding:14, display:'grid', gap:12}}>
            {!liveStock ? <div className="small">Chargement...</div> : null}
            {liveStock && !liveStock.ok ? (
              <div className="tradeBox">
                <div className="tradeHead">
                  <div className="tradeTitle">Erreur</div>
                  <span className="badge lose">FAIL</span>
                </div>
                <div className="small">{liveStock.error}</div>
              </div>
            ) : null}

            {liveStock && liveStock.ok ? (
              <div className="grid" style={{gridTemplateColumns:'1fr 1fr', marginTop:0}}>
                <div className="tradeBox" style={{margin:0}}>
                  <div className="tradeHead">
                    <div className="tradeTitle">Normal Stock</div>
                    <span className="pill">{liveStock.normal?.length || 0}</span>
                  </div>
                  <div className="tradeItems">
                    {(liveStock.normal || []).map((name, idx) => (
                      <div className="tradeItem" key={idx}>
                        <div className="tradeItemName">{name}</div>
                      </div>
                    ))}
                    {(liveStock.normal || []).length===0 ? <div className="small">Aucun item détecté.</div> : null}
                  </div>
                </div>

                <div className="tradeBox" style={{margin:0}}>
                  <div className="tradeHead">
                    <div className="tradeTitle">Mirage Stock</div>
                    <span className="pill">{liveStock.mirage?.length || 0}</span>
                  </div>
                  <div className="tradeItems">
                    {(liveStock.mirage || []).map((name, idx) => (
                      <div className="tradeItem" key={idx}>
                        <div className="tradeItemName">{name}</div>
                      </div>
                    ))}
                    {(liveStock.mirage || []).length===0 ? <div className="small">Aucun item détecté.</div> : null}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="footer">
        <div className="footerRow">
          <div className="small">Made by Neyo</div>
          <a className="discordLink" href={DISCORD_INVITE} target="_blank" rel="noreferrer" title="Discord">
            <DiscordIcon /> <span>Rejoindre le Discord</span>
          </a>
        </div>
      </div>
    </div>
  )
}
