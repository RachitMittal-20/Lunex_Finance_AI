// Stands in for a screen that is not built yet: only its title. AppRoutes.tsx uses it for
// every screen except Today and Owed. Each one is replaced by a real screen from src/features.
import styles from './TitlePage.module.css'

export function TitlePage({ title }: { title: string }) {
  return <h1 className={styles.title}>{title}</h1>
}
