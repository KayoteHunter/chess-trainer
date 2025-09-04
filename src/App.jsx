import React, { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'

function eloToMovetime(elo) {
  const min = 50
  const max = 2000
  const clamped = Math.max(300, Math.min(3000, elo))
  const t = (clamped - 300) / (3000 - 300)
  return Math.round(min + (max - min) * t)
}

export default function App() {
  const [route, setRoute] = useState('home')
  const [elo, setElo] = useState(() => {
    try { return Number(localStorage.getItem('trainchess_elo')) || 1200 } catch(e){ return 1200 }
  })
  useEffect(()=>{ try{ localStorage.setItem('trainchess_elo', String(elo)) }catch(e){} }, [elo])

  // chess + engine
  const chessRef = useRef(new Chess())
  const [fen, setFen] = useState(chessRef.current.fen())
  const engineWorkerRef = useRef(null)
  const [engineThinking, setEngineThinking] = useState(false)

  // achievements starts empty per request
  const [achievements, setAchievements] = useState([])
  const [filter, setFilter] = useState('recent')

  useEffect(()=>{
    // try to create worker from package, fallback to CDN script
    try {
      engineWorkerRef.current = new Worker(new URL('stockfish', import.meta.url))
    } catch (e) {
      try {
        engineWorkerRef.current = new Worker('https://cdn.jsdelivr.net/npm/stockfish@15.1.0/src/stockfish.js')
      } catch (e2) {
        console.error('Stockfish worker failed', e, e2)
        engineWorkerRef.current = null
      }
    }

    const worker = engineWorkerRef.current
    if (!worker) return
    worker.postMessage('uci')
    worker.postMessage('isready')

    worker.onmessage = (ev) => {
      const line = ev.data && (typeof ev.data === 'string' ? ev.data : (ev.data && ev.data.message))
      if (!line) return
      if (line.startsWith('bestmove')) {
        setEngineThinking(false)
        const parts = line.split(' ')
        const mv = parts[1]
        if (mv && mv !== '(none)') {
          const move = chessRef.current.move({ from: mv.slice(0,2), to: mv.slice(2,4), promotion: 'q' })
          if (move) setFen(chessRef.current.fen())
        }
      }
    }

    return ()=>{
      try { engineWorkerRef.current.terminate() } catch(e){}
      engineWorkerRef.current = null
    }
  }, [])

  function makeEngineMove() {
    const worker = engineWorkerRef.current
    if (!worker) return
    const movetime = eloToMovetime(elo)
    worker.postMessage('position fen ' + chessRef.current.fen())
    setEngineThinking(true)
    worker.postMessage('go movetime ' + movetime)
  }

  function onDrop(src, dst) {
    const move = chessRef.current.move({ from: src, to: dst, promotion: 'q' })
    if (move === null) return false
    setFen(chessRef.current.fen())
    if (!chessRef.current.game_over()) setTimeout(()=>makeEngineMove(), 250)
    return true
  }

  function newGame() {
    chessRef.current = new Chess()
    setFen(chessRef.current.fen())
  }

  function getFiltered() {
    let list = [...achievements]
    if (filter === 'recent') return list
    if (filter === 'difficulty') return list.sort((a,b)=> (['Common','Rare','Legendary'].indexOf(b.rarity) - ['Common','Rare','Legendary'].indexOf(a.rarity)))
    if (filter === 'category') return list.sort((a,b)=> (a.category||'').localeCompare(b.category||''))
    if (filter === 'locked') return list.filter(x=>!x.unlockedAt)
    return list
  }

  return (
    <div className='min-h-screen bg-gradient-to-b from-black to-slate-900 text-white'>
      <header className='px-4 py-3 flex items-center justify-between bg-black/60 backdrop-blur-sm'>
        <div>
          <h1 className='text-2xl font-semibold text-white'>TrainChess</h1>
          <p className='text-xs text-slate-400'>Level 1 • Start</p>
        </div>
        <div className='flex items-center gap-3'>
          <div className='text-sm text-amber-400 font-semibold'>🔥 0</div>
          <button onClick={()=>setRoute('profile')} className='w-10 h-10 rounded-full bg-white/10 flex items-center justify-center' aria-label='Profile'>CD</button>
        </div>
      </header>

      <main className='max-w-md mx-auto pb-24 p-4'>
        {route === 'home' && (
          <div className='space-y-4'>
            <div className='rounded-xl bg-gradient-to-r from-slate-800 to-slate-900 p-4'>
              <div className='flex items-center justify-between'>
                <div>
                  <h2 className='text-white text-lg font-semibold'>Daily Goals</h2>
                  <p className='text-sm text-slate-400'>Complete to keep your streak</p>
                </div>
                <div className='text-sm text-amber-400 font-semibold'>Streak: 0🔥</div>
              </div>
            </div>

            <div className='space-y-3'>
              <button onClick={()=>setRoute('play')} className='w-full rounded-xl p-4 flex items-center gap-4 bg-slate-800'>
                <div className='w-12 h-12 rounded-lg bg-white/5 flex items-center justify-center'>♔</div>
                <div className='text-left flex-1'>
                  <div className='text-white font-semibold'>Play vs Engine</div>
                  <div className='text-sm text-slate-400'>Choose your opponent</div>
                </div>
                <div className='text-slate-400'>›</div>
              </button>
            </div>

            <div>
              <h3 className='text-white font-semibold mb-2'>Achievements</h3>
              <div className='flex items-center gap-2 mb-3'>
                <button className={`px-3 py-1 rounded-full text-sm ${filter==='recent'?'bg-amber-500 text-black':'bg-white/6 text-white/80'}`} onClick={()=>setFilter('recent')}>Recent</button>
                <button className={`px-3 py-1 rounded-full text-sm ${filter==='difficulty'?'bg-amber-500 text-black':'bg-white/6 text-white/80'}`} onClick={()=>setFilter('difficulty')}>Difficulty</button>
                <button className={`px-3 py-1 rounded-full text-sm ${filter==='category'?'bg-amber-500 text-black':'bg-white/6 text-white/80'}`} onClick={()=>setFilter('category')}>Category</button>
                <button className={`px-3 py-1 rounded-full text-sm ${filter==='locked'?'bg-amber-500 text-black':'bg-white/6 text-white/80'}`} onClick={()=>setFilter('locked')}>Locked</button>
              </div>

              <div className='flex gap-3 overflow-x-auto pb-2'>
                {getFiltered().length===0 ? (
                  <div className='text-slate-400'>No achievements yet — play to unlock badges!</div>
                ) : getFiltered().map(a => (
                  <div key={a.id} className='min-w-[160px] rounded-xl bg-gradient-to-br from-slate-800 to-slate-900 p-4 mr-3'>
                    <div className='flex items-center gap-3'>
                      <div className='w-12 h-12 rounded-md bg-white/6 flex items-center justify-center text-amber-400 font-semibold'>🏆</div>
                      <div className='flex-1'>
                        <div className='text-sm font-semibold'>{a.title}</div>
                        <div className='text-xs text-slate-400'>{a.rarity}</div>
                      </div>
                    </div>
                    <div className='mt-3 h-2 bg-white/6 rounded-full overflow-hidden'>
                      <div style={{width: `${a.progress}%`}} className='h-full bg-amber-400'></div>
                    </div>
                    <div className='text-xs text-slate-400 mt-2'>{a.unlockedAt?`Unlocked ${a.unlockedAt}`:`Progress ${a.progress}%`}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {route === 'play' && (
          <div className='space-y-4'>
            <div className='rounded-xl bg-slate-800 p-4'>
              <label className='text-sm text-slate-300'>Engine Strength (ELO)</label>
              <div className='mt-3'>
                <div className='flex items-center gap-3'>
                  <input id='eloRange' type='range' min='300' max='3000' value={elo} onChange={(e)=>setElo(Number(e.target.value))} className='w-full' />
                  <input type='number' min='300' max='3000' value={elo} onChange={(e)=>{const n=Number(e.target.value||0);if(!isNaN(n)){setElo(Math.max(300,Math.min(3000,Math.round(n))))}}} className='w-24 rounded-md bg-slate-700 p-2 text-white' />
                </div>
                <div className='relative mt-2'>
                  <div className='flex justify-between text-xs text-slate-400'>
                    <div>Beginner</div>
                    <div>Expert</div>
                    <div className='text-amber-400'>Master</div>
                  </div>
                  <div className='absolute right-0 transform translate-y-4 text-xs text-amber-400'>Master</div>
                </div>
              </div>
            </div>

            <div className='rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 p-4'>
              <div className='flex flex-col items-center gap-3'>
                <div className='w-full bg-black/20 rounded-md p-2 flex justify-center'>
                  <Chessboard
                    position={fen}
                    onPieceDrop={(src,dst)=>{
                      // react-chessboard uses onPieceDrop; it expects true/false for legal move
                      const move = chessRef.current.move({ from: src, to: dst, promotion: 'q' })
                      if (move===null) return false
                      setFen(chessRef.current.fen())
                      if (!chessRef.current.game_over()) setTimeout(()=>makeEngineMove(), 250)
                      return true
                    }}
                    boardWidth={320}
                    arePiecesDraggable={!chessRef.current.game_over()}
                    customBoardStyle={{borderRadius: '8px'}}
                    customDarkSquareStyle={{backgroundColor: '#596275'}}
                    customLightSquareStyle={{backgroundColor: '#f0d9b5'}}
                  />
                </div>

                <div className='flex gap-3 w-full'>
                  <button onClick={()=>{ // hint: request short engine move and then undo by creating a copy
                    const worker = engineWorkerRef.current; if(!worker) return;
                    worker.postMessage('position fen ' + chessRef.current.fen()); worker.postMessage('go movetime ' + Math.max(100, Math.round(eloToMovetime(elo)/2)));
                    setTimeout(()=>{}, 500)
                  }} className='flex-1 py-3 rounded-xl bg-amber-500 text-black font-semibold'>Hint</button>
                  <button onClick={()=>newGame()} className='flex-1 py-3 rounded-xl bg-white/6 text-white'>New Game</button>
                </div>
                <div className='w-full text-sm text-slate-400'>Engine thinking: {engineThinking ? 'Yes' : 'No'}</div>
              </div>
            </div>
          </div>
        )}

        {route === 'puzzles' && (
          <div className='space-y-4'>
            <div className='rounded-xl bg-slate-800 p-4'>
              <h3 className='text-white font-semibold'>Daily Puzzles</h3>
              <p className='text-sm text-slate-400'>Coming soon — will load 3 puzzles per day</p>
            </div>
            <div className='rounded-xl bg-slate-900 p-4'>
              <div className='h-48 flex items-center justify-center text-slate-400'>[Puzzle board placeholder]</div>
            </div>
          </div>
        )}

        {route === 'profile' && (
          <div className='space-y-4'>
            <div className='rounded-xl bg-slate-800 p-4 flex items-center gap-4'>
              <div className='w-16 h-16 rounded-full bg-white/6 flex items-center justify-center text-white font-semibold'>CD</div>
              <div>
                <div className='text-white font-semibold'>Clint D'mello</div>
                <div className='text-sm text-slate-400'>Rating (local): 1200</div>
              </div>
            </div>
            <div className='rounded-xl bg-slate-900 p-4'>
              <div className='flex items-center justify-between mb-3'>
                <div>
                  <div className='text-sm text-slate-400'>Accuracy</div>
                  <div className='text-white font-semibold'>0%</div>
                </div>
                <div>
                  <div className='text-sm text-slate-400'>Win Rate</div>
                  <div className='text-white font-semibold'>0%</div>
                </div>
                <div>
                  <div className='text-sm text-slate-400'>Streak</div>
                  <div className='text-amber-400 font-semibold'>0 🔥</div>
                </div>
              </div>
              <div className='h-32 rounded-md bg-black/30 flex items-center justify-center text-slate-400'>[Rating trend graph placeholder]</div>
            </div>
          </div>
        )}
      </main>

      <nav className='fixed bottom-4 left-0 right-0 max-w-md mx-auto px-4'>
        <div className='bg-slate-800 rounded-2xl p-3 flex items-center justify-between'>
          <button onClick={()=>setRoute('home')} className={`flex-1 flex flex-col items-center gap-1 py-2 ${route==='home'?'text-amber-400':'text-white/80'}`}><div className='text-xs'>Home</div></button>
          <button onClick={()=>setRoute('achievements')} className={`flex-1 flex flex-col items-center gap-1 py-2 ${route==='achievements'?'text-amber-400':'text-white/80'}`}><div className='text-xs'>Achievements</div></button>
          <button onClick={()=>setRoute('profile')} className={`flex-1 flex flex-col items-center gap-1 py-2 ${route==='profile'?'text-amber-400':'text-white/80'}`}><div className='text-xs'>Profile</div></button>
        </div>
      </nav>
    </div>
  )
}
