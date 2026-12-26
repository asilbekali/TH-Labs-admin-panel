import { useRef, useState } from 'react'
import { ArrowLeft, Copy, Maximize, Swords } from 'lucide-react'
import { endpoints, isMissingRoute } from '../lib/api'
import { useMutation, useQuery } from '../lib/useApi'
import type { Game } from '../lib/types'
import { useToast } from '../components/Toast'
import { EmptyState, ErrorState, MissingRouteNote } from '../components/ui'

/**
 * The break room. No games of our own: the list comes from GameMonetize's free
 * catalogue through our API, and the chess board is a free Lichess room.
 */

const KINDS: Array<[string, string]> = [
  ['Multiplayer', 'Online with others'],
  ['2 Player', 'Two on one screen'],
  ['.IO', '.io games'],
  ['Soccer', 'Football'],
  ['Racing', 'Racing'],
  ['Sports', 'Sports'],
  ['Puzzle', 'Puzzles'],
]

export function Games() {
  const [kind, setKind] = useState(KINDS[0][0])
  const [game, setGame] = useState<Game | null>(null)
  const games = useQuery((signal) => endpoints.games(kind, signal), [kind])

  if (game) return <Play game={game} onBack={() => setGame(null)} />
  return (
    <>
      <ChessRoom />
      <div className="kinds" role="group" aria-label="Kind of game">
        {KINDS.map(([k, label]) => <button key={k} type="button" aria-pressed={k === kind} className={k === kind ? 'on' : ''} onClick={() => setKind(k)}>{label}</button>)}
      </div>
      {isMissingRoute(games.error) ? (
        <MissingRouteNote what="game list" routes={['/v1/admin/games']} />
      ) : games.error ? (
        <ErrorState error={games.error} onRetry={games.refetch} />
      ) : games.loading || !games.data ? (
        <div className="game-grid" aria-busy="true">{Array.from({ length: 10 }, (_, i) => <div key={i} className="skeleton" style={{ height: 196, borderRadius: 20 }} />)}</div>
      ) : games.data.length ? (
        <div className="game-grid">
          {games.data.map((g) => (
            <button key={g.id} type="button" className="game-tile" onClick={() => setGame(g)}>
              <img src={g.thumb} alt="" loading="lazy" />
              <span>{g.title}</span>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState title="No games here right now" message="Pick another kind." />
      )}
      <p className="game-credit">Free games from GameMonetize. They can show ads. Chess by Lichess.</p>
    </>
  )
}

function Play({ game, onBack }: { game: Game; onBack: () => void }) {
  const frame = useRef<HTMLDivElement>(null)
  return (
    <div className="game-stage">
      <div className="game-top">
        <button type="button" className="btn" onClick={onBack}><ArrowLeft aria-hidden />All games</button>
        <h2>{game.title}</h2>
        <button type="button" className="btn" onClick={() => void frame.current?.requestFullscreen?.()}><Maximize aria-hidden />Full screen</button>
      </div>
      <div className="game-frame" ref={frame}>
        {/* It can run and use the keyboard; it cannot open windows or move our page. */}
        <iframe src={game.url} title={game.title} sandbox="allow-scripts allow-same-origin allow-pointer-lock" allow="autoplay; fullscreen; gamepad" referrerPolicy="origin" />
      </div>
      {(game.howToPlay || game.description) && <p className="page-intro">{game.howToPlay || game.description}</p>}
    </div>
  )
}

/** A Lichess room: whoever opens the link first plays, no account needed. */
async function openChess(): Promise<string> {
  const res = await fetch('https://lichess.org/api/challenge/open', {
    method: 'POST',
    body: new URLSearchParams({ 'clock.limit': '300', 'clock.increment': '3', name: 'TH-Labs break room' }),
  })
  const made = (await res.json().catch(() => null)) as { url?: string } | null
  if (!res.ok || !made?.url?.startsWith('https://lichess.org/')) throw new Error('Lichess did not answer. Try again in a minute.')
  return made.url
}

function ChessRoom() {
  const { toast, toastError } = useToast()
  const [url, setUrl] = useState<string | null>(null)
  const make = useMutation(openChess)
  return (
    <section className="team-game">
      <div>
        <h2>Chess with a teammate</h2>
        <p>{url ? 'Send this link to a teammate, then open it yourself. The game starts when both are in.' : '5 minutes each, in the browser. No account needed.'}</p>
      </div>
      <div className="row">
        {url ? (
          <>
            <input className="input" readOnly value={url} aria-label="Link to the game" onFocus={(e) => e.target.select()} />
            <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(url).then(() => toast('Link copied'), () => toast('Select the link and copy it'))}><Copy aria-hidden />Copy link</button>
            <a className="btn" href={url} target="_blank" rel="noreferrer">Open the game</a>
          </>
        ) : (
          <button type="button" className="btn" disabled={make.pending} onClick={() => void make.mutate().then(setUrl, (e) => toastError(e, 'Could not open a chess room'))}><Swords aria-hidden />{make.pending ? 'Opening…' : 'Start a game'}</button>
        )}
      </div>
    </section>
  )
}
