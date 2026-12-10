/// <reference types="vite/client" />

interface CapacitorBridge {
  isNativePlatform?: () => boolean
}

interface Window {
  Capacitor?: CapacitorBridge
}
