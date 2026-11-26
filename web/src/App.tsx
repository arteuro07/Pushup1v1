import { useEffect, useRef, useState } from 'react';

type Phase = 'home' | 'searching' | 'ready' | 'playing' | 'finished';
type Opponent = { kind: 'human' | 'ai'; name: string; difficulty?: string };

const randomAiName = () => `${['NEXOR', 'VOLT', 'KRYPTON', 'RAVEN', 'TITAN'][Math.floor(Math.random()*5)]}-${Math.floor(10+Math.random()*90)}`;

export default function App() {
  const [phase, setPhase] = useState<Phase>('home');
  const [opponent, setOpponent] = useState<Opponent | null>(null);
  const [myReps, setMyReps] = useState(0);
  const [theirReps, setTheirReps] = useState(0);
  const [seconds, setSeconds] = useState(30);
  const [status, setStatus] = useState('Prêt à relever le défi ?');
  const socket = useRef<WebSocket | null>(null);
  const timer = useRef<number | null>(null);
  const aiTimer = useRef<number | null>(null);
  const fallbackTimer = useRef<number | null>(null);

  useEffect(() => () => { socket.current?.close(); if (timer.current) clearInterval(timer.current); if (aiTimer.current) clearInterval(aiTimer.current); if (fallbackTimer.current) clearTimeout(fallbackTimer.current); }, []);

  const startClock = () => {
    setSeconds(30);
    timer.current = window.setInterval(() => setSeconds(s => {
      if (s <= 1) { if (timer.current) clearInterval(timer.current); setPhase('finished'); setStatus('Duel terminé'); return 0; }
      return s - 1;
    }), 1000);
  };

  const beginAi = () => {
    if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
    socket.current?.close();
    const bot = { kind: 'ai' as const, name: randomAiName(), difficulty: 'Normal' };
    setOpponent(bot); setTheirReps(0); setMyReps(0); setPhase('ready');
    setStatus('Adversaire IA trouvé — simulation clairement identifiée');
  };

  const play = () => {
    setOpponent(null); setMyReps(0); setTheirReps(0); setPhase('searching');
    setStatus('Recherche d’un joueur réel…');
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${location.host}/ws/matchmaking`);
    socket.current = ws;
    let matched = false;
    fallbackTimer.current = window.setTimeout(() => { if (!matched) { setStatus('Aucun joueur disponible. Passage à une IA…'); beginAi(); } }, 12000);
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', name: `Joueur-${Math.floor(1000+Math.random()*9000)}` }));
    ws.onmessage = event => {
      const data = JSON.parse(event.data);
      if (data.type === 'matched') {
        matched = true; if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
        setOpponent({ kind: 'human', name: data.opponentName || 'Joueur' });
        setPhase('ready'); setStatus('Adversaire humain connecté');
      } else if (data.type === 'score') setTheirReps(Number(data.reps) || 0);
    };
    ws.onerror = () => { if (!matched) beginAi(); };
    ws.onclose = () => { if (!matched && phase === 'searching') setStatus('Connexion interrompue'); };
  };

  const startDuel = () => {
    setMyReps(0); setTheirReps(0); setPhase('playing'); startClock();
    if (opponent?.kind === 'ai') {
      aiTimer.current = window.setInterval(() => setTheirReps(v => v + (Math.random() < 0.76 ? 1 : 0)), 1700);
    }
  };

  const addDemoRep = () => {
    setMyReps(v => v + 1);
    if (opponent?.kind === 'human' && socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify({ type: 'score', reps: myReps + 1 }));
  };

  const reset = () => { socket.current?.close(); if (timer.current) clearInterval(timer.current); if (aiTimer.current) clearInterval(aiTimer.current); if (fallbackTimer.current) clearTimeout(fallbackTimer.current); setPhase('home'); setOpponent(null); setStatus('Prêt à relever le défi ?'); };

  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">P</span> PUSH<span>UP</span></a><span className="version">BETA 2.0</span></header>
    <section className="hero"><div className="eyebrow"><i/> COMPÉTITION EN TEMPS RÉEL</div><h1>PLUS FORT.<br/><em>À CHAQUE REP.</em></h1><p className="intro">Affronte un joueur en direct. Si personne n’est disponible, défie une IA — toujours annoncée clairement.</p></section>
    {phase === 'home' && <section className="panel home-panel"><div className="panel-icon">⚡</div><h2>Le prochain duel t’attend.</h2><p>30 secondes. Un adversaire. Un seul vainqueur.</p><button className="primary" onClick={play}>TROUVER UN ADVERSAIRE <span>→</span></button><div className="features"><span>◉ Caméra locale</span><span>◈ Score en direct</span><span>◎ Gratuit pour commencer</span></div></section>}
    {phase === 'searching' && <section className="panel searching"><div className="radar"><span/><span/><b>⌕</b></div><h2>Recherche en cours…</h2><p>{status}</p><div className="search-track"><i/></div><small>Si aucun joueur n’est trouvé après 12 secondes, une IA sera proposée automatiquement.</small><button className="secondary" onClick={beginAi}>Défier une IA maintenant</button></section>}
    {phase === 'ready' && opponent && <section className="panel matchup"><div className="versus"><div className="player"><div className="avatar">YOU</div><b>TOI</b><small>Joueur local</small></div><div className="vs">VS</div><div className="player"><div className="avatar rival">{opponent.kind === 'ai' ? 'AI' : '⚡'}</div><b>{opponent.name}</b><small className={opponent.kind === 'ai' ? 'ai-label' : 'human-label'}>{opponent.kind === 'ai' ? '● ADVERSAIRE IA · SIMULATION' : '● JOUEUR HUMAIN'}</small></div></div><p className="match-note">{opponent.kind === 'ai' ? 'Cet adversaire est une intelligence artificielle. Son score sera simulé.' : 'Un vrai joueur est connecté. Le duel se déroulera en direct.'}</p><button className="primary" onClick={startDuel}>LANCER LE DUEL <span>→</span></button></section>}
    {(phase === 'playing' || phase === 'finished') && <section className="panel game"><div className="game-head"><span className="live-dot">● {phase === 'playing' ? 'EN DIRECT' : 'TERMINÉ'}</span><span className="clock">00:{String(seconds).padStart(2,'0')}</span><span className={opponent?.kind === 'ai' ? 'ai-label' : 'human-label'}>{opponent?.kind === 'ai' ? 'IA' : 'HUMAIN'}</span></div><div className="scoreboard"><div><small>TOI</small><strong>{myReps}</strong><span>pompes</span></div><div className="score-divider">:</div><div><small>{opponent?.name}</small><strong>{theirReps}</strong><span>pompes</span></div></div>{phase === 'playing' ? <><p className="demo-warning">Prototype : bouton de test du compteur, la détection caméra arrive dans l’étape suivante.</p><button className="primary" onClick={addDemoRep}>+ AJOUTER UNE POMPE (TEST)</button></> : <><h2>{myReps > theirReps ? 'VICTOIRE !' : myReps === theirReps ? 'ÉGALITÉ !' : 'BIEN JOUÉ !'}</h2><button className="primary" onClick={reset}>RETOUR À L’ACCUEIL</button></>}</section>}
    <footer><span>© 2026 PUSHUP</span><span>FAIT POUR SE DÉPASSER.</span></footer>
  </main>;
}
