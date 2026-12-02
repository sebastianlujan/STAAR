import styles from './HeroBackdrop.module.css';

export function HeroBackdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <img
        className={styles.poster}
        src="/scene/poster-1280.webp"
        srcSet="/scene/poster-1280.webp 1280w, /scene/poster.webp 2560w"
        sizes="100vw"
        alt=""
        width={2560}
        height={1440}
        fetchPriority="low"
        decoding="async"
      />
      <div className={styles.fade} />
    </div>
  );
}
