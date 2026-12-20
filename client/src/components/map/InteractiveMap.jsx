import { useEffect, useRef } from 'react';
import L from 'leaflet';

function createCircleIcon(color, label, pulse = false) {
  return L.divIcon({
    className: 'custom-br-marker',
    html: `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;width:30px;height:30px;">
        ${pulse ? `<span style="position:absolute;inset:0;border-radius:9999px;background:${color};opacity:0.4;animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>` : ''}
        <div style="position:relative;width:24px;height:24px;border-radius:9999px;background:${color};border:2.5px solid #060B16;box-shadow:0 0 14px ${color}99;display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:800;">
          ${label}
        </div>
      </div>
    `,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14]
  });
}

export function InteractiveMap({ data, layers, selectedRouteId, height = '540px' }) {
  const mapRef = useRef(null);
  const instanceRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!mapRef.current || instanceRef.current) return;

    const map = L.map(mapRef.current, {
      center: [12.9616, 77.6146],
      zoom: 12,
      zoomControl: true
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 19
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    instanceRef.current = map;

    return () => {
      map.remove();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    const map = instanceRef.current;
    if (!group || !map || !data) return;

    group.clearLayers();
    const bounds = [];

    // Active Routes
    if (layers.routes) {
      for (const r of data.active_routes || []) {
        const isSelected = selectedRouteId === r.id;
        const color = r.status === 'in_transit' ? '#F97316' : '#38BDF8';
        L.polyline(
          [[r.cp_lat, r.cp_lng], [r.shelter_lat, r.shelter_lng]],
          {
            color,
            weight: isSelected ? 5 : 3,
            opacity: isSelected ? 0.95 : 0.7,
            dashArray: r.status === 'in_transit' ? null : '8 6'
          }
        )
          .bindPopup(`
            <div style="min-width:180px;">
              <div style="font-weight:700;color:${color};font-size:12px;">${r.task_code} · ${r.status.replace('_', ' ').toUpperCase()}</div>
              <div style="font-size:12px;margin-top:4px;color:#fff;">${r.cp_name} → ${r.shelter_name}</div>
              <div style="font-size:11px;margin-top:4px;color:#94a3b8;">Volunteer: ${r.volunteer_name}</div>
              <div style="font-size:11px;color:#5eead4;">${r.blankets_planned} blankets · ${r.jackets_planned} jackets (~${r.estimated_minutes} min)</div>
            </div>
          `)
          .addTo(group);
      }
    }

    // Suggested Critical Routes
    if (layers.suggested) {
      for (const sr of data.suggested_routes || []) {
        L.polyline(
          [[sr.cp_lat, sr.cp_lng], [sr.shelter_lat, sr.shelter_lng]],
          { color: '#EF4444', weight: 2, opacity: 0.45, dashArray: '4 8' }
        )
          .bindPopup(`
            <div>
              <div style="font-weight:700;color:#fca5a5;font-size:11px;">SUGGESTED DISPATCH · ${sr.task_code}</div>
              <div style="font-size:12px;color:#fff;margin-top:2px;">${sr.cp_name} → ${sr.shelter_name}</div>
              <div style="font-size:11px;color:#94a3b8;">${sr.blankets_qty}B · ${sr.jackets_qty}J (Available)</div>
            </div>
          `)
          .addTo(group);
      }
    }

    // Collection Points
    if (layers.collectionPoints) {
      for (const cp of data.collection_points || []) {
        bounds.push([cp.latitude, cp.longitude]);
        L.marker([cp.latitude, cp.longitude], { icon: createCircleIcon('#3B82F6', 'C') })
          .bindPopup(`
            <div style="min-width:190px;">
              <div style="font-size:10px;color:#38bdf8;font-weight:700;letter-spacing:0.08em;">COLLECTION POINT · ${cp.code}</div>
              <div style="font-size:13px;font-weight:700;color:#fff;margin-top:2px;">${cp.name}</div>
              <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${cp.address}</div>
              <div style="margin-top:8px;display:flex;gap:12px;font-size:11px;">
                <span style="color:#7dd3fc;"><strong>${cp.available_blankets}</strong> blankets</span>
                <span style="color:#5eead4;"><strong>${cp.available_jackets}</strong> jackets</span>
              </div>
              <div style="font-size:10px;color:#94a3b8;margin-top:4px;">${cp.available_bundles} open pickup bundles</div>
            </div>
          `)
          .addTo(group);
      }
    }

    // Shelters
    if (layers.shelters) {
      for (const s of data.shelters || []) {
        bounds.push([s.latitude, s.longitude]);
        const color = s.priority_level === 'critical' ? '#EF4444' : s.priority_level === 'medium' ? '#F97316' : '#10B981';
        L.marker([s.latitude, s.longitude], { icon: createCircleIcon(color, 'S', s.priority_level === 'critical') })
          .bindPopup(`
            <div style="min-width:200px;">
              <div style="font-size:10px;color:${color};font-weight:700;letter-spacing:0.08em;">SHELTER · ${s.priority_level.toUpperCase()}</div>
              <div style="font-size:13px;font-weight:700;color:#fff;margin-top:2px;">${s.name}</div>
              <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${s.address}</div>
              <div style="margin-top:8px;font-size:11px;color:#e2e8f0;">
                Shortage: <strong style="color:${color};">${s.shortage_blankets} blankets, ${s.shortage_jackets} jackets</strong>
              </div>
              <div style="font-size:10px;color:#94a3b8;margin-top:3px;">Fulfillment: ${s.fulfillment_percent}%</div>
            </div>
          `)
          .addTo(group);
      }
    }

    // Volunteers (only opt-in location shared)
    if (layers.volunteers) {
      for (const v of data.volunteers || []) {
        bounds.push([v.current_lat, v.current_lng]);
        L.marker([v.current_lat, v.current_lng], { icon: createCircleIcon('#14B8A6', 'V', true) })
          .bindPopup(`
            <div>
              <div style="font-size:10px;color:#2dd4bf;font-weight:700;">VOLUNTEER (OPT-IN GPS)</div>
              <div style="font-size:13px;font-weight:700;color:#fff;margin-top:2px;">${v.full_name}</div>
              <div style="font-size:11px;color:#94a3b8;">Completed runs: ${v.completed_deliveries_count}</div>
            </div>
          `)
          .addTo(group);
      }
    }

    if (bounds.length > 0 && !selectedRouteId) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
    }
  }, [data, layers, selectedRouteId]);

  return (
    <div style={{ height }} className="relative w-full overflow-hidden rounded-2xl border border-slate-700/50">
      <div ref={mapRef} className="h-full w-full z-0" />
    </div>
  );
}
