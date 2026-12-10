import { Shell } from './components/Shell'
import { LabProvider } from './state/LabContext'

export default function App() {
  return (
    <LabProvider>
      <Shell />
    </LabProvider>
  )
}
