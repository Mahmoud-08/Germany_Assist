import { useEffect, useState } from 'react'
import { getHealth } from './api/client'

function App() {
  const [status, setStatus] = useState<string>('loading...')

  useEffect(() => {
    getHealth()
      .then((data) => setStatus(data.status))
      .catch((error) => setStatus(String(error)))
  }, [])

  return <p>API status: {status}</p>
}

export default App