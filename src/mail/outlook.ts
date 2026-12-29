import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge'

broadcastResponseToMainFrame().catch(()=>{
  document.getElementById('status')!.textContent='Vuelve a Movimientos en Nido y conecta Outlook de nuevo.'
})
