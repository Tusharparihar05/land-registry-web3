// utils/location.js
// 100% FREE geolocation & mapping powered by OpenStreetMap (NO API key needed!)

// 1. Geocode: Converts "Mansarovar, Jaipur" -> { lat, lon, displayName }
export const geocodeAddress = async (query) => {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`
    );
    if (!response.ok) return null;
    const data = await response.json();
    if (data && data.length > 0) {
      return {
        lat: parseFloat(data[0].lat),
        lon: parseFloat(data[0].lon),
        displayName: data[0].display_name,
      };
    }
    return null;
  } catch (error) {
    console.error("Geocoding failed:", error);
    return null;
  }
};

// 2. Reverse Geocode: Converts (lat, lon) -> human-readable address
export const reverseGeocode = async (lat, lon) => {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
    );
    if (!response.ok) return null;
    const data = await response.json();
    return data?.display_name || null;
  } catch {
    return null;
  }
};

// 3. Haversine Formula: Calculates KM distance between two GPS points
export const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// 4. Coordinate Parser: Extracts { lat, lon } from blockchain string "26.9124, 75.7873"
export const parseCoordinates = (str) => {
  if (!str) return null;
  const matches = str.match(/[-+]?([0-9]*\.[0-9]+|[0-9]+)/g);
  if (matches && matches.length >= 2) {
    const lat = parseFloat(matches[0]);
    const lon = parseFloat(matches[1]);
    if (isFinite(lat) && isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { lat, lon };
    }
  }
  return null;
};

// 5. Get user's current GPS location via browser
export const getUserLocation = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported by your browser"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => {
        if (err.code === 1) reject(new Error("Location permission denied"));
        else reject(new Error("Could not get your location"));
      },
      { timeout: 10000 }
    );
  });

// 6. Free OpenStreetMap embed URL (zero API key required!)
export const getMapEmbedUrl = (lat, lon, delta = 0.008) => {
  const minLon = lon - delta;
  const minLat = lat - delta * 0.7;
  const maxLon = lon + delta;
  const maxLat = lat + delta * 0.7;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${minLon}%2C${minLat}%2C${maxLon}%2C${maxLat}&layer=mapnik&marker=${lat}%2C${lon}`;
};

// 7. Direct link to open location on OpenStreetMap
export const getOpenStreetMapUrl = (lat, lon, zoom = 16) =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=${zoom}/${lat}/${lon}`;
