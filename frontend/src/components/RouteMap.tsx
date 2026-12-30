import { useEffect, useRef } from 'react'
import L from 'leaflet'

export interface MapStopPoint {
  sequence_no: number
  terminal_name: string
  city: string
  latitude: number | null
  longitude: number | null
  offset_minutes?: number
}

interface RouteMapProps {
  stops: MapStopPoint[]
  heightClass?: string
}

export function RouteMap({ stops, heightClass = 'h-[420px] lg:h-[620px]' }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [23.78, 90.35],
      zoom: 7,
      zoomControl: false,
    })

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 18,
    }).addTo(map)

    L.control.zoom({ position: 'bottomright' }).addTo(map)

    const layer = L.layerGroup().addTo(map)
    mapRef.current = map
    layerRef.current = layer

    return () => {
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const layer = layerRef.current
    if (!map || !layer) return

    layer.clearLayers()
    const validStops = stops.filter(
      (s): s is MapStopPoint & { latitude: number; longitude: number } =>
        typeof s.latitude === 'number' && typeof s.longitude === 'number',
    )

    if (validStops.length === 0) {
      map.setView([23.78, 90.35], 7)
      return
    }

    const latlngs: L.LatLngExpression[] = validStops.map((s) => [s.latitude, s.longitude])

    // Brand teal highway route polyline
    if (latlngs.length >= 2) {
      L.polyline(latlngs, {
        color: '#0f766e',
        weight: 5,
        opacity: 0.9,
        lineJoin: 'round',
      }).addTo(layer)
    }

    validStops.forEach((s, idx) => {
      const isOrigin = idx === 0
      const marker = L.circleMarker([s.latitude, s.longitude], {
        radius: isOrigin ? 10 : 7,
        color: '#ffffff',
        weight: 3,
        fillColor: isOrigin ? '#0f766e' : '#0c1219',
        fillOpacity: 1,
      }).addTo(layer)

      if (isOrigin) {
        L.circleMarker([s.latitude, s.longitude], {
          radius: 18,
          color: '#0f766e',
          weight: 1.5,
          fillColor: '#0f766e',
          fillOpacity: 0.18,
        }).addTo(layer)
      }

      marker.bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;">
          <strong>${s.sequence_no}. ${s.city}</strong><br/>
          <span>${s.terminal_name}</span>
        </div>`,
      )
    })

    if (latlngs.length >= 2) {
      map.fitBounds(L.latLngBounds(latlngs), { padding: [50, 50] })
    } else {
      map.setView(latlngs[0], 11)
    }
  }, [stops])

  return <div ref={containerRef} className={`w-full ${heightClass} rounded-2xl z-0 bg-stone-100`} />
}
