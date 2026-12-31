// Stands in for a screen that is not built yet: only its title. AppRoutes.tsx uses it for
// Assistant when pages.ts turns it on, until its real screen is built in src/features.
import styles from './TitlePage.module.css'

export function TitlePage({ title }: { title: string }) {
  return <h1 className={styles.title}>{title}</h1>
}
