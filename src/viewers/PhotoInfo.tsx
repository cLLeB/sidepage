import { useEffect, useRef, useState } from 'react'
import { MapPin, ShieldCheck } from 'lucide-react'
import { Aside } from './Aside'
import { readPhotoInfo, photoWithoutDetails, type PhotoInfo } from '../lib/photoInfo'
import { openOutside, saveFileAs } from '../lib/platform'
import { addonProblem } from '../lib/addons'

// A photo's Info, as a photo app shows it beside the picture: when, with what, how, and where on a small map; and
// a copy without any of it, to share.
export function PhotoInfoAside({ file, open, onClose }: { file: File; open: boolean; onClose(): void }) {
  const [info, setInfo] = useState<PhotoInfo | null>(null)
  const [problem, setProblem] = useState('')
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (!open) return
    let gone = false
    setInfo(null); setProblem('')
    readPhotoInfo(file).then(found => { if (!gone) setInfo(found) }, error => { if (!gone) setProblem(`The photo's details could not be read. ${addonProblem(error)}`) })
    return () => { gone = true }
  }, [file, open])

  const host = useRef<HTMLDivElement>(null)
  const place = info?.place
  useEffect(() => {
    const el = host.current
    if (!el || !place) return
    let map: import('leaflet').Map | undefined, gone = false
    void Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([L]) => {
      if (gone) return
      map = L.map(el, { zoomControl: false, attributionControl: true, scrollWheelZoom: false }).setView([place.lat, place.lon], 13)
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map)
      L.circleMarker([place.lat, place.lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#2f6fed', fillOpacity: 1 }).addTo(map)
    })
    return () => { gone = true; map?.remove() }
  }, [place])

  const shareSafe = async () => {
    try {
      const { name, bytes } = await photoWithoutDetails(file, info?.orientation ?? 1)
      await saveFileAs(name, bytes)
      setSaid('Saved a copy with no location, camera, dates or names in it.')
    } catch (error) { setSaid(String((error as Error)?.message ?? error)) }
  }

  return (
    <Aside id="photo-info" title="Info" open={open} onClose={onClose}>
      {problem ? <p className="aside-note">{problem}</p> : !info ? <p className="aside-note">Reading the photo's details…</p> : <>
        {info.facts.length ? <dl className="facts-list">{info.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          : <p className="aside-note">This picture carries no details of its own: no camera, date or place.</p>}
        {place && <>
          <div ref={host} className="photo-map" />
          <button className="link-button photo-map-link" onClick={() => void openOutside(`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lon}#map=16/${place.lat}/${place.lon}`)}><MapPin size={14} />Open in OpenStreetMap</button>
        </>}
        <div className="facts-actions">
          <button className={info.place ? 'primary' : ''} disabled={!info.telling} onClick={() => void shareSafe()}><ShieldCheck size={16} />Save a copy without details</button>
        </div>
        <p className="aside-note">{said || (info.place ? 'This photo says where it was taken. The copy leaves that out, with the camera, the dates and any names, and keeps every pixel.' : 'The copy leaves out the camera, the dates and any names, and keeps every pixel.')}</p>
      </>}
    </Aside>
  )
}
