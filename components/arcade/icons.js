function Svg(props) {
  return <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...props} />
}

function IconReaction(props) {
  return (
    <Svg {...props}>
      <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8z" fill="currentColor" />
    </Svg>
  )
}

function IconSnake(props) {
  return (
    <Svg {...props}>
      <path
        d="M4 6a3 3 0 0 1 3-3h1a3 3 0 0 1 3 3v6a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1V9a3 3 0 0 1 3-3h1a3 3 0 0 1 3 3v3a5 5 0 0 1-5 5h-1"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="18" cy="19" r="1.6" fill="currentColor" />
    </Svg>
  )
}

function IconMemory(props) {
  return (
    <Svg {...props}>
      <path
        d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3.5 3.5 0 0 0 2 6.4V19a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1V5a2 2 0 0 0-1-2Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3.5 3.5 0 0 1-2 6.4V19a2 2 0 0 1-2 2h-1a1 1 0 0 1-1-1V5a2 2 0 0 1 1-2Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

function Icon2048(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="3" width="8" height="8" rx="1.5" fill="currentColor" opacity="0.45" />
      <rect x="13" y="3" width="8" height="8" rx="1.5" fill="currentColor" opacity="0.7" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" fill="currentColor" opacity="0.7" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" fill="currentColor" />
    </Svg>
  )
}

function IconTicTacToe(props) {
  return (
    <Svg {...props}>
      <path d="M9 3v18M15 3v18M3 9h18M3 15h18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="6" cy="6" r="1.8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M13.6 12.4l4.8 4.8M18.4 12.4l-4.8 4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </Svg>
  )
}

function IconStack(props) {
  return (
    <Svg {...props}>
      <rect x="4" y="17" width="16" height="3" rx="1" fill="currentColor" opacity="0.5" />
      <rect x="6" y="12" width="12" height="3" rx="1" fill="currentColor" opacity="0.7" />
      <rect x="8" y="7" width="9" height="3" rx="1" fill="currentColor" />
      <rect x="11" y="3" width="6" height="3" rx="1" fill="currentColor" opacity="0.8" />
    </Svg>
  )
}

export const GAME_ICONS = {
  reaction: IconReaction,
  snake: IconSnake,
  memory: IconMemory,
  "2048": Icon2048,
  tictactoe: IconTicTacToe,
  stack: IconStack,
}
