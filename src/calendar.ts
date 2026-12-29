type Reminder = { title:string, year:number, month:number, day:number, time:string, includeTitle:boolean }

const stamp = (date:Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')

/** Una sola ocurrencia, a la hora local del dispositivo. No necesita permisos de escritura. */
export function calendarEvent({ title, year, month, day, time, includeTitle }: Reminder) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null
  const [hour, minute] = time.split(':').map(Number)
  const start = new Date(year, month-1, day, hour, minute)
  // Evita que una fecha inválida o el cambio de horario muevan el evento sin avisar.
  if (start.getFullYear() !== year || start.getMonth() !== month-1 || start.getDate() !== day ||
      start.getHours() !== hour || start.getMinutes() !== minute) return null
  const end = new Date(start.getTime() + 15*60_000)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const url = new URL('https://calendar.google.com/calendar/r/eventedit')
  url.search = new URLSearchParams({
    action:'TEMPLATE', text:includeTitle ? title : 'Pago programado · Nido',
    dates:stamp(start) + '/' + stamp(end), stz:zone, etz:zone,
  }).toString()
  return { url:url.href, start, zone }
}
