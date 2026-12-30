import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

// pickup / drop / me = { lat, lng } (null ya undefined ho toh marker nahi dikhega)
export default function LiveMap({ pickup, drop, me }) {
    const boxRef = useRef(null);
    const mapRef = useRef(null);
    const layerRef = useRef(null);

    useEffect(() => {
        const map = L.map(boxRef.current).setView([20.5937, 78.9629], 5);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: "&copy; OpenStreetMap contributors",
        }).addTo(map);
        layerRef.current = L.layerGroup().addTo(map);
        mapRef.current = map;
        return () => map.remove();
    }, []);

    useEffect(() => {
        const map = mapRef.current;
        const layer = layerRef.current;
        if (!map || !layer) return;
        layer.clearLayers();

        const pts = [];
        if (pickup?.lat != null) {
            L.circleMarker([pickup.lat, pickup.lng], { radius: 9, color: "#14232b", fillColor: "#14232b", fillOpacity: 1 })
                .addTo(layer)
                .bindTooltip("Pickup", { permanent: true });
            pts.push([pickup.lat, pickup.lng]);
        }
        if (drop?.lat != null) {
            L.circleMarker([drop.lat, drop.lng], { radius: 9, color: "#14232b", fillColor: "#fff", fillOpacity: 1, weight: 4 })
                .addTo(layer)
                .bindTooltip("Drop", { permanent: true });
            pts.push([drop.lat, drop.lng]);
        }
        if (me?.lat != null) {
            L.circleMarker([me.lat, me.lng], { radius: 10, color: "#e91e63", fillColor: "#e91e63", fillOpacity: 1 })
                .addTo(layer)
                .bindTooltip("You", { permanent: true });
            pts.push([me.lat, me.lng]);
        }
        if (pts.length >= 2) map.fitBounds(pts, { padding: [50, 50] });
        else if (pts.length === 1) map.setView(pts[0], 15);
    }, [pickup?.lat, pickup?.lng, drop?.lat, drop?.lng, me?.lat, me?.lng]);

    return <div ref={boxRef} style={{ height: 280, width: "100%", borderRadius: 12, margin: "12px 0" }} />;
}