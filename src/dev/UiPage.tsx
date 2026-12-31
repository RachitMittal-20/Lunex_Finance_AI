// The component page at /dev/ui: every part of src/ui, in night and then in day.
// Development only. AppRoutes.tsx leaves it out of the production build.
// The amounts are from src/lib/money/fixtures/expected.json (case "sample").
import { useState } from 'react'
import { formatRupees } from '../lib/money/formatRupees'
import { Button } from '../ui/Button'
import { Glass } from '../ui/Glass'
import { Money } from '../ui/Money'
import { Moon } from '../ui/Moon'
import { Scene } from '../ui/Scene'
import { Slider } from '../ui/Slider'
import { TextField } from '../ui/TextField'
import styles from './UiPage.module.css'

const SAFE = 18_000_00
const OWED = 60_000_00

export default function UiPage() {
  return (
    <>
      <Components theme="night" />
      <Components theme="day" />
    </>
  )
}

function Components({ theme }: { theme: 'night' | 'day' }) {
  // The sliders move in whole rupees. formatRupees takes paise.
  const [food, setFood] = useState(5000)
  const [transport, setTransport] = useState(1500)

  return (
    <section className={`lunex ${styles.section}`} data-theme={theme} aria-label={`Components, ${theme}`}>
      <div className={styles.today}>
        <div className={styles.sceneLayer}>
          <Scene name="today" />
        </div>
        <div className={styles.moonSpot}>
          <Moon value={SAFE / (SAFE + OWED)} />
        </div>
        <div className={styles.moonText}>
          <strong>
            <Money paise={SAFE} /> ready
          </strong>
          <Money paise={OWED} /> owed
        </div>
        <h2 className={styles.headline}>
          <span className={styles.headlineLabel}>Left to spend until 9 April</span>
          <Money paise={SAFE} size="hero" />
        </h2>
        <p className={styles.perDay}>
          About <Money paise={1_500_00} /> a day
        </p>
        <Glass className={styles.card}>
          <h3 className={styles.cardTitle}>Northline Labs is 13 days late</h3>
          <p className={styles.cardText}>They usually take 3 days. This is a good time to ask.</p>
          <div className={styles.row}>
            <Button>Draft reminder</Button>
            <Button variant="secondary">They paid</Button>
          </div>
        </Glass>
      </div>

      <div className={styles.block}>
        <h2 className={styles.blockTitle}>Moon</h2>
        <div className={styles.moons}>
          {[0, 0.01, 0.25, 0.5, 0.75, 1].map((value) => (
            <figure key={value}>
              <div className={styles.smallMoon}>
                <Moon value={value} />
              </div>
              <figcaption>{value}</figcaption>
            </figure>
          ))}
        </div>
      </div>

      <div className={styles.block}>
        <h2 className={styles.blockTitle}>Money</h2>
        <Money paise={OWED} size="large" />
        <Money paise={12_34_567_00} size="large" />
        <Money paise={-1_850_00} size="large" />
        <p>
          In a sentence: <Money paise={1_00_000_00} />, <Money paise={-649_50} />
        </p>
      </div>

      <div className={styles.block}>
        <h2 className={styles.blockTitle}>Glass, button, text field and slider</h2>
        <div className={styles.onScene}>
          <div className={styles.sceneLayer}>
            <Scene name="sky" />
          </div>
          <Glass className={`${styles.panel} ${styles.fields}`}>
            <TextField label="Client" placeholder="Client name" error="Enter a client name." />
            <TextField label="Amount, ₹" inputMode="numeric" defaultValue="12000" note="Enter an amount above zero." />
          </Glass>
          <Glass className={styles.panel}>
            <Slider
              label="Food"
              value={food}
              valueText={formatRupees(food * 100)}
              min={0}
              max={8000}
              step={100}
              onChange={setFood}
            />
            <Slider
              label="Transport"
              value={transport}
              valueText={formatRupees(transport * 100)}
              min={0}
              max={8000}
              step={100}
              onChange={setTransport}
            />
          </Glass>
          <Glass className={styles.panel}>
            <div className={styles.row}>
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="text">Text</Button>
            </div>
          </Glass>
          <div className={`${styles.panel} ${styles.row}`}>
            <Button variant="glass">Glass</Button>
          </div>
        </div>
      </div>

      <div className={styles.block}>
        <h2 className={styles.blockTitle}>Scene: today, assistant, sky</h2>
        <div className={styles.scenes}>
          {(['today', 'assistant', 'sky'] as const).map((name) => (
            <div key={name} className={styles.frame}>
              <Scene name={name} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
