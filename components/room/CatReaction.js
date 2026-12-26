import styles from "./CatReaction.module.css"

const HEART_OFFSETS = [-26, 4, 30]

// Positioned in world pixels, so it has to sit inside the scaled room layer
export default function CatReaction({ reaction, x, y, reducedMotion }) {
  return (
    <div className={styles.anchor} style={{ left: x, top: y }} role="status">
      {reaction ? (
        <>
          <p key={reaction.id} className={styles.bubble}>{reaction.bubble}</p>
          {reaction.hearts && !reducedMotion
            ? HEART_OFFSETS.map((offset, i) => (
                <span
                  key={`${reaction.id}-${offset}`}
                  className={styles.heart}
                  style={{ left: offset, animationDelay: `${i * 160}ms` }}
                  aria-hidden="true"
                >
                  ♥
                </span>
              ))
            : null}
        </>
      ) : null}
    </div>
  )
}
