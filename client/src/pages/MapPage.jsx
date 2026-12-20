import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Navigation, Route } from 'lucide-react';
import { AppLayout } from '../components/AppLayout.jsx';
import { InteractiveMap } from '../components/map/InteractiveMap.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import { LoadingState } from '../components/ui/LoadingState.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function MapPage() {
  const { user, refreshMe } = useAuth();
  const { tick } = useRealtime();
  const { pushToast } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [sharing, setSharing] = useState(Boolean(user?.location_sharing_enabled));
  const [layers, setLayers] = useState({
    collectionPoints: true,
    shelters: true,
    volunteers: true,
    routes: true,
    suggested: true
  });

  const loadMap = useCallback(async () => {
    try {
      const res = await api.get('/map/overview');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMap();
  }, [loadMap, tick.pickup, tick.shelter, tick.inventory]);

  const toggleLocationSharing = async () => {
    if (sharing) {
      await api.patch('/auth/location', { enabled: false });
      setSharing(false);
      await refreshMe();
      pushToast({ type: 'info', title: 'Location Sharing Disabled', message: 'Your coordinates are no longer displayed on the live map.' });
      loadMap();
      return;
    }

    if (!navigator.geolocation) {
      // Fallback demo coordinate with clear message
      await api.patch('/auth/location', { enabled: true, lat: 12.968 + (Math.random() - 0.5) * 0.02, lng: 77.612 + (Math.random() - 0.5) * 0.02 });
      setSharing(true);
      await refreshMe();
      pushToast({ type: 'success', title: 'Live Sharing Enabled (Demo Coords)', message: 'Your opt-in marker is now visible.' });
      loadMap();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await api.patch('/auth/location', { enabled: true, lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSharing(true);
        await refreshMe();
        pushToast({ type: 'success', title: 'GPS Location Shared', message: 'Volunteers and admins can now see your live opt-in marker.' });
        loadMap();
      },
      async () => {
        await api.patch('/auth/location', { enabled: true, lat: 12.971 + (Math.random() - 0.5) * 0.02, lng: 77.605 + (Math.random() - 0.5) * 0.02 });
        setSharing(true);
        await refreshMe();
        pushToast({ type: 'info', title: 'Permission Declined — Using Sample Pin', message: 'Using an approximate Bengaluru coordinate for demo preview.' });
        loadMap();
      }
    );
  };

  if (loading || !data) {
    return (
      <AppLayout title="Interactive Map & Route Console" subtitle="Leaflet + OpenStreetMap live relief network">
        <LoadingState />
      </AppLayout>
    );
  }

  const toggleLayer = (key) => setLayers((l) => ({ ...l, [key]: !l[key] }));

  return (
    <AppLayout
      title="Interactive Map & Route Console"
      subtitle="Collection points, shelter priority pins, active routes & opt-in volunteer locations"
    >
      {/* Controls Bar */}
      <div className="glass-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'collectionPoints', label: `Collection Points (${data.collection_points.length})`, dot: 'bg-blue-500' },
            { key: 'shelters', label: `Shelters (${data.shelters.length})`, dot: 'bg-red-500' },
            { key: 'volunteers', label: `Opt-In Volunteers (${data.volunteers.length})`, dot: 'bg-teal-400' },
            { key: 'routes', label: `Active Routes (${data.active_routes.length})`, dot: 'bg-orange-400' },
            { key: 'suggested', label: `Suggested (${data.suggested_routes.length})`, dot: 'bg-rose-400' }
          ].map((item) => (
            <button
              key={item.key}
              onClick={() => toggleLayer(item.key)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                layers[item.key]
                  ? 'border-slate-600 bg-slate-800/90 text-white'
                  : 'border-slate-800 bg-slate-900/40 text-slate-500'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${layers[item.key] ? item.dot : 'bg-slate-600'}`} />
              {item.label}
              {layers[item.key] ? <Eye className="h-3 w-3 text-slate-400" /> : <EyeOff className="h-3 w-3 text-slate-600" />}
            </button>
          ))}
        </div>

        <button
          onClick={toggleLocationSharing}
          className={sharing ? 'btn-orange py-2 px-3.5 text-xs' : 'btn-secondary py-2 px-3.5 text-xs'}
        >
          <Navigation className="h-3.5 w-3.5" />
          {sharing ? 'Stop Sharing My Location' : 'Share My Location (Opt-In)'}
        </button>
      </div>

      {/* Map + Side Route Inspector */}
      <div className="grid xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 glass-card p-3">
          <InteractiveMap data={data} layers={layers} selectedRouteId={selectedRouteId} height="560px" />
          <div className="mt-3 flex flex-wrap items-center gap-5 px-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Collection Point (C)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Critical Shelter (S)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> Medium Shelter (S)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Normal Shelter (S)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-teal-400" /> Opt-In Volunteer (V)</span>
          </div>
        </div>

        <div className="xl:col-span-4 glass-card p-5 space-y-4 max-h-[620px] overflow-y-auto">
          <div className="flex items-center gap-2">
            <Route className="h-5 w-5 text-orange-400" />
            <h3 className="font-display text-base font-bold text-white">Active Delivery Routes</h3>
          </div>
          {data.active_routes.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No active routes right now.</p>
          ) : (
            <div className="space-y-3">
              {data.active_routes.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelectedRouteId(selectedRouteId === r.id ? null : r.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-all ${
                    selectedRouteId === r.id
                      ? 'border-orange-500/60 bg-orange-500/10'
                      : 'border-slate-700/50 bg-slate-900/65 hover:border-blue-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-sky-400">{r.task_code}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-white">
                    {r.cp_name} <span className="text-orange-400">→</span> {r.shelter_name}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{r.volunteer_name}</span>
                    <span className="font-mono text-teal-300">{r.distance_km} km · ~{r.estimated_minutes}m</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
