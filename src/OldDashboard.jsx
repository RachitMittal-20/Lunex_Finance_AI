// The old dashboard together with its stylesheet. src/main.jsx loads this file only on /old,
// because styles.css has rules for body, button and input that would change the new screens.
import App from './App'
import './styles.css'

export default App
