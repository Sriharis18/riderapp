/* ================================================================
   RideNow — javascript.js
   NO API KEY REQUIRED — 100% Free Services:
   ▸ Map     : Leaflet.js + OpenStreetMap (CartoDB Dark tiles)
   ▸ Routing : OSRM  (open-source routing, exact road distance)
   ▸ Search  : Nominatim (OpenStreetMap geocoder + autocomplete)
   ▸ GPS     : navigator.geolocation (browser native)
   ================================================================ */

'use strict';

/* ─────────────────────────────────────────────
   CONSTANTS
───────────────────────────────────────────── */
const TILE_URL  = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const TILE_ATTR = '© <a href="https://openstreetmap.org">OpenStreetMap</a> © <a href="https://carto.com">CARTO</a>';
const NOMINATIM = 'https://nominatim.openstreetmap.org';
const OSRM      = 'https://router.project-osrm.org/route/v1/driving';

/* ─────────────────────────────────────────────
   UTILITY FUNCTIONS
───────────────────────────────────────────── */

/** Format decimal minutes → "Xh Ym" or "Y min" */
function fmtMin(min) {
    min = Math.round(min);
    if (min <= 0) return '< 1 min';
    const h = Math.floor(min / 60), m = min % 60;
    return h > 0 ? `${h}h ${m}m` : `${m} min`;
}

/** Haversine straight-line km (fallback when OSRM fails) */
function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371, r = Math.PI / 180;
    const dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
    const a = Math.sin(dLat/2)**2 +
              Math.cos(lat1*r)*Math.cos(lat2*r)*Math.sin(dLon/2)**2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

/** Leaflet custom circle marker icon */
function circleIcon(color) {
    return L.divIcon({
        html: `<div style="
            width:16px;height:16px;
            background:${color};
            border:3px solid #fff;
            border-radius:50%;
            box-shadow:0 0 10px ${color};
        "></div>`,
        className: '',
        iconSize: [16,16], iconAnchor: [8,8], popupAnchor: [0,-12]
    });
}

/** Pulsing animated GPS dot for tracking page */
function pulseIcon() {
    return L.divIcon({
        html: `
        <div style="position:relative;width:32px;height:32px;">
            <div style="position:absolute;inset:0;
                background:rgba(25,196,99,0.4);border-radius:50%;
                animation:pulse 1.5s ease-out infinite;"></div>
            <div style="position:absolute;inset:8px;
                background:#19c463;border:3px solid #fff;
                border-radius:50%;box-shadow:0 0 12px #19c463;"></div>
        </div>`,
        className: '',
        iconSize: [32,32], iconAnchor: [16,16]
    });
}

/** Inject pulse keyframes once */
(function injectCSS() {
    if (document.getElementById('rn-styles')) return;
    const s = document.createElement('style');
    s.id = 'rn-styles';
    s.textContent = `
        @keyframes pulse {
            0%   { transform:scale(1);   opacity:0.85; }
            100% { transform:scale(3.5); opacity:0;    }
        }
        @keyframes spin { to { transform:rotate(360deg); } }
        .spinning { animation:spin 0.7s linear infinite; display:inline-block; }
    `;
    document.head.appendChild(s);
})();

/* ─────────────────────────────────────────────
   FREE API WRAPPERS
───────────────────────────────────────────── */

/** Nominatim geocode: address string → {lat, lng} or null */
async function geocode(address) {
    try {
        const r = await fetch(
            `${NOMINATIM}/search?format=json&q=${encodeURIComponent(address)}&limit=1`,
            { headers: { 'Accept-Language': 'en' } }
        );
        const d = await r.json();
        if (d && d.length > 0)
            return { lat: parseFloat(d[0].lat), lng: parseFloat(d[0].lon) };
    } catch(e) { console.warn('Geocode:', e); }
    return null;
}

/** Nominatim reverse: {lat,lng} → address string */
async function reverseGeocode(lat, lng) {
    try {
        const r = await fetch(
            `${NOMINATIM}/reverse?format=json&lat=${lat}&lon=${lng}`,
            { headers: { 'Accept-Language': 'en' } }
        );
        const d = await r.json();
        if (d && d.display_name) return d.display_name;
    } catch(e) { console.warn('Reverse geocode:', e); }
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

/** Nominatim search suggestions for autocomplete */
async function suggest(query) {
    try {
        const r = await fetch(
            `${NOMINATIM}/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=0`,
            { headers: { 'Accept-Language': 'en' } }
        );
        return await r.json();
    } catch(e) { return []; }
}

/** OSRM: route between two lat/lng pairs → {distKm, durationMin, geojson} or null */
async function getRoute(lat1, lng1, lat2, lng2) {
    try {
        const r = await fetch(
            `${OSRM}/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson`
        );
        const d = await r.json();
        if (d.code === 'Ok' && d.routes?.length) {
            return {
                distKm:      d.routes[0].distance / 1000,
                durationMin: d.routes[0].duration  / 60,
                geojson:     d.routes[0].geometry
            };
        }
    } catch(e) { console.warn('OSRM:', e); }
    return null;
}

/* ─────────────────────────────────────────────
   BOOKING PAGE
───────────────────────────────────────────── */
function initBookingPage() {
    const mapEl = document.getElementById('map');
    if (!mapEl) return;

    /* 1. Create Leaflet map */
    const map = L.map('map', {
        center: [20.5937, 78.9629],
        zoom: 5,
        zoomControl: false
    });

    L.tileLayer(TILE_URL, { attribution: TILE_ATTR, subdomains: 'abcd', maxZoom: 19 }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);

    /* CRITICAL: fix blank map after CSS finishes loading */
    setTimeout(() => map.invalidateSize(), 100);
    window.addEventListener('resize', () => map.invalidateSize());

    /* Map layers */
    let pickupMarker = null, destMarker = null, routeLine = null;

    /* 2. Draw route + update UI */
    async function drawRoute(pLat, pLng, dLat, dLng) {
        /* Markers */
        if (pickupMarker) map.removeLayer(pickupMarker);
        if (destMarker)   map.removeLayer(destMarker);
        pickupMarker = L.marker([pLat, pLng], { icon: circleIcon('#19c463') })
            .bindTooltip('📍 Pickup').addTo(map);
        destMarker = L.marker([dLat, dLng], { icon: circleIcon('#0099ff') })
            .bindTooltip('🏁 Destination').addTo(map);

        map.fitBounds([[pLat,pLng],[dLat,dLng]], { padding:[70,70] });

        /* OSRM route */
        if (routeLine) map.removeLayer(routeLine);
        const route = await getRoute(pLat, pLng, dLat, dLng);

        let distKm, durationMin;
        if (route) {
            distKm      = route.distKm;
            durationMin = route.durationMin;
            routeLine = L.geoJSON(route.geojson, {
                style: { color:'#19c463', weight:5, opacity:0.9, lineCap:'round', lineJoin:'round' }
            }).addTo(map);
        } else {
            /* Fallback: straight dashed line */
            distKm      = haversine(pLat, pLng, dLat, dLng);
            durationMin = (distKm / 40) * 60;
            routeLine = L.polyline([[pLat,pLng],[dLat,dLng]], {
                color:'#19c463', weight:3, opacity:0.6, dashArray:'8 8'
            }).addTo(map);
        }

        /* Save for tracking + completed pages */
        sessionStorage.setItem('pickup_lat', pLat);
        sessionStorage.setItem('pickup_lng', pLng);
        sessionStorage.setItem('dest_lat',   dLat);
        sessionStorage.setItem('dest_lng',   dLng);
        sessionStorage.setItem('ride_dist',  `${distKm.toFixed(1)} km`);

        /* Show distance bar */
        const bar = document.getElementById('distanceDisplay');
        if (bar) {
            bar.style.display = 'block';
            bar.innerHTML = `
                <i class="ri-road-map-line"></i>
                <strong>${distKm.toFixed(1)} km</strong>
                &nbsp;|&nbsp;
                <i class="ri-time-line"></i>
                ETA <strong>${fmtMin(durationMin)}</strong>
            `;
        }

        /* Prices */
        updatePrices(distKm);
    }

    /* 3. Try to calculate route from both input values */
    let routeTimer = null;
    async function tryRoute() {
        const pVal = document.getElementById('pickupInput')?.value?.trim();
        const dVal = document.getElementById('destInput')?.value?.trim();
        if (!pVal || pVal.length < 3 || !dVal || dVal.length < 3) return;

        const [pC, dC] = await Promise.all([geocode(pVal), geocode(dVal)]);
        if (pC && dC) drawRoute(pC.lat, pC.lng, dC.lat, dC.lng);
    }

    function debounceRoute() {
        clearTimeout(routeTimer);
        routeTimer = setTimeout(tryRoute, 900);
    }

    /* 4. Autocomplete */
    function setupAC(inputId, acBoxId, sessionKey) {
        const input  = document.getElementById(inputId);
        const acBox  = document.getElementById(acBoxId);
        if (!input || !acBox) return;

        let acTimer = null;
        input.addEventListener('input', () => {
            clearTimeout(acTimer);
            const q = input.value.trim();
            if (q.length < 3) { acBox.style.display = 'none'; return; }

            acTimer = setTimeout(async () => {
                const items = await suggest(q);
                if (!items.length) { acBox.style.display = 'none'; return; }
                acBox.innerHTML = items.map(it =>
                    `<div class="ac-item" data-name="${it.display_name}">
                        ${it.display_name}
                     </div>`
                ).join('');
                acBox.style.display = 'block';

                acBox.querySelectorAll('.ac-item').forEach(el => {
                    el.addEventListener('mousedown', e => {
                        e.preventDefault();
                        input.value = el.dataset.name;
                        acBox.style.display = 'none';
                        sessionStorage.setItem(sessionKey, el.dataset.name);
                        debounceRoute();
                    });
                });
            }, 350);

            debounceRoute();
        });

        input.addEventListener('blur', () =>
            setTimeout(() => acBox.style.display = 'none', 200)
        );
    }

    setupAC('pickupInput', 'pickupAC', 'ride_pickup');
    setupAC('destInput',   'destAC',   'ride_dest');

    /* Also recalc on manual change/enter */
    ['pickupInput','destInput'].forEach(id => {
        document.getElementById(id)?.addEventListener('change', debounceRoute);
    });

    /* 5. GPS button */
    document.getElementById('gpsBtn')?.addEventListener('click', () => {
        const icon  = document.getElementById('gpsBtnIcon');
        const input = document.getElementById('pickupInput');
        if (!navigator.geolocation) {
            alert('Geolocation not supported in this browser.'); return;
        }
        if (icon) icon.className = 'ri-loader-4-line spinning';

        navigator.geolocation.getCurrentPosition(
            async pos => {
                const { latitude: lat, longitude: lng } = pos.coords;
                map.setView([lat, lng], 15);
                const addr = await reverseGeocode(lat, lng);
                if (input) {
                    input.value = addr;
                    sessionStorage.setItem('ride_pickup', addr);
                }
                sessionStorage.setItem('pickup_lat', lat);
                sessionStorage.setItem('pickup_lng', lng);
                if (icon) icon.className = 'ri-focus-3-line';
                debounceRoute();
            },
            err => {
                if (icon) icon.className = 'ri-focus-3-line';
                alert('⚠️ GPS denied or unavailable.\nPlease type your pickup address manually.');
                console.warn('GPS error:', err.message);
            },
            { enableHighAccuracy: true, timeout: 12000 }
        );
    });

    /* 6. Restore session & auto-locate */
    const savedPickup = sessionStorage.getItem('ride_pickup');
    const savedDest   = sessionStorage.getItem('ride_dest');
    const pInput = document.getElementById('pickupInput');
    const dInput = document.getElementById('destInput');
    if (pInput && savedPickup) pInput.value = savedPickup;
    if (dInput && savedDest)   dInput.value = savedDest;

    if (savedPickup && savedDest) {
        setTimeout(tryRoute, 400);
    } else if (!savedPickup && navigator.geolocation) {
        /* Silent auto-GPS on first visit */
        navigator.geolocation.getCurrentPosition(
            async pos => {
                const { latitude: lat, longitude: lng } = pos.coords;
                map.setView([lat, lng], 14);
                const addr = await reverseGeocode(lat, lng);
                if (pInput && !pInput.value) {
                    pInput.value = addr;
                    sessionStorage.setItem('ride_pickup', addr);
                    sessionStorage.setItem('pickup_lat', lat);
                    sessionStorage.setItem('pickup_lng', lng);
                    if (savedDest) debounceRoute();
                }
            },
            () => {},   // silent fail – user can type manually
            { enableHighAccuracy: true, timeout: 10000 }
        );
    }

    /* 7. Ride card selection */
    document.querySelectorAll('.ride-option-card').forEach(card => {
        card.addEventListener('click', () => {
            document.querySelectorAll('.ride-option-card').forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            const type  = card.querySelector('h4').textContent;
            const price = card.querySelector('p').textContent;
            const btn   = document.getElementById('confirmBtn');
            if (btn) btn.textContent = `Confirm ${type} • ${price}`;
            sessionStorage.setItem('selected_ride_type', type);
            sessionStorage.setItem('selected_price', price);
        });
    });
}

/* ─────────────────────────────────────────────
   PRICE UPDATER
───────────────────────────────────────────── */
function updatePrices(distKm) {
    const eco  = Math.round(50  + distKm * 12);
    const prem = Math.round(100 + distKm * 20);
    const pool = Math.round(30  + distKm * 8 );

    const set = (id, val) => { const el = document.getElementById(id); if(el) el.textContent = val; };
    set('priceEconomy', `₹${eco}`);
    set('pricePremium', `₹${prem}`);
    set('priceCarpool', `₹${pool}`);

    sessionStorage.setItem('ride_fare', `₹${eco}`);

    const active = document.querySelector('.ride-option-card.active');
    const btn    = document.getElementById('confirmBtn');
    if (active && btn) {
        btn.textContent = `Confirm ${active.querySelector('h4').textContent} • ${active.querySelector('p').textContent}`;
    }
}

/* ─────────────────────────────────────────────
   TRACKING PAGE
───────────────────────────────────────────── */
function initTrackingPage() {
    const mapEl = document.getElementById('trackingMap');
    if (!mapEl) return;

    /* Restore destination */
    const savedDest = sessionStorage.getItem('ride_dest');
    const destEl    = document.getElementById('trackingDest');
    if (destEl && savedDest) destEl.textContent = savedDest;

    const destLat = parseFloat(sessionStorage.getItem('dest_lat'));
    const destLng = parseFloat(sessionStorage.getItem('dest_lng'));

    /* 1. Create map */
    const initCenter = (!isNaN(destLat) && !isNaN(destLng))
        ? [destLat, destLng]
        : [20.5937, 78.9629];

    const map = L.map('trackingMap', {
        center: initCenter, zoom: 14,
        zoomControl: false
    });
    L.tileLayer(TILE_URL, { attribution: TILE_ATTR, subdomains: 'abcd', maxZoom: 19 }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    setTimeout(() => map.invalidateSize(), 100);
    window.addEventListener('resize', () => map.invalidateSize());

    /* 2. Destination marker */
    let destMarker = null;
    if (!isNaN(destLat) && !isNaN(destLng)) {
        destMarker = L.marker([destLat, destLng], { icon: circleIcon('#0099ff') })
            .bindTooltip(`🏁 ${savedDest || 'Destination'}`)
            .addTo(map);
    }

    /* 3. Share button */
    document.getElementById('shareBtn')?.addEventListener('click', () => {
        const text = `I'm on a RideNow trip heading to ${savedDest || 'my destination'}!`;
        if (navigator.share) {
            navigator.share({ title: 'RideNow Trip', text, url: location.href }).catch(()=>{});
        } else {
            navigator.clipboard?.writeText(text)
                .then(() => alert('✅ Copied!\n\n' + text))
                .catch(() => alert(text));
        }
    });

    /* 4. Live GPS tracking */
    let userMarker = null, routeLine = null;
    const statusEl = document.getElementById('gpsStatus');
    const etaEl    = document.getElementById('trackingETA');
    const distEl   = document.getElementById('trackingDist');

    async function onPosition(lat, lng) {
        if (statusEl) statusEl.style.display = 'none';

        /* Move / create user marker */
        if (userMarker) {
            userMarker.setLatLng([lat, lng]);
        } else {
            userMarker = L.marker([lat, lng], { icon: pulseIcon() }).addTo(map);
        }

        map.panTo([lat, lng]);

        /* Route to destination */
        if (!isNaN(destLat) && !isNaN(destLng)) {
            /* Show haversine estimate instantly */
            const straight = haversine(lat, lng, destLat, destLng);
            if (etaEl)  etaEl.textContent  = fmtMin((straight / 40) * 60);
            if (distEl) distEl.textContent = `${straight.toFixed(1)} km remaining`;

            /* Then get OSRM road distance */
            const route = await getRoute(lat, lng, destLat, destLng);
            if (routeLine) map.removeLayer(routeLine);

            if (route) {
                routeLine = L.geoJSON(route.geojson, {
                    style: { color:'#19c463', weight:5, opacity:0.9, lineCap:'round', lineJoin:'round' }
                }).addTo(map);
                if (etaEl)  etaEl.textContent  = fmtMin(route.durationMin);
                if (distEl) distEl.textContent = `${route.distKm.toFixed(1)} km remaining`;
            } else {
                routeLine = L.polyline([[lat,lng],[destLat,destLng]], {
                    color:'#19c463', weight:3, opacity:0.6, dashArray:'8 8'
                }).addTo(map);
            }

            map.fitBounds([[lat,lng],[destLat,destLng]], { padding:[60,60] });
        }
    }

    function onGPSError(err) {
        console.warn('Tracking GPS:', err.message);
        const pLat = parseFloat(sessionStorage.getItem('pickup_lat'));
        const pLng = parseFloat(sessionStorage.getItem('pickup_lng'));
        if (!isNaN(pLat) && !isNaN(pLng)) {
            onPosition(pLat, pLng);
            if (statusEl) statusEl.textContent = '⚠️ GPS unavailable — using last known position';
        } else {
            if (statusEl) statusEl.textContent = '⚠️ GPS unavailable — enable location in browser settings';
        }
    }

    let watchId = null;
    if (navigator.geolocation) {
        watchId = navigator.geolocation.watchPosition(
            pos => onPosition(pos.coords.latitude, pos.coords.longitude),
            onGPSError,
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 3000 }
        );
    } else {
        if (statusEl) statusEl.textContent = '⚠️ Geolocation not supported in this browser';
    }

    window.addEventListener('beforeunload', () => {
        if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    });
}

/* ─────────────────────────────────────────────
   COMMON PAGES (driver, completed, etc.)
───────────────────────────────────────────── */
function initCommon() {
    /* Driver page */
    if (document.getElementById('driverName')) {
        const dStr = sessionStorage.getItem('assigned_driver');
        if (dStr) {
            const d = JSON.parse(dStr);
            const set = (id, v) => { const el = document.getElementById(id); if(el) el.textContent = v; };
            set('driverName',   d.name);
            set('driverCar',    'Assigned Vehicle');
            set('driverPlate',  d.vehicleNumber || 'Unknown');
            set('driverRating', '5.0');
            set('driverTrips',  `New Driver`);
            const av = document.getElementById('driverAvatar');
            if (av) av.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(d.name)}&background=19c463&color=fff&size=128`;
        } else {
            const drivers = [
                { name:'Arjun Sharma',  car:'Honda City',     plate:'KA-01-AB-1234', rating:'4.8', trips:'1.2k' },
                { name:'Priya Patel',   car:'Toyota Etios',   plate:'MH-02-CD-5678', rating:'4.9', trips:'2.4k' },
                { name:'Rahul Verma',   car:'Maruti Swift',   plate:'DL-03-EF-9012', rating:'4.7', trips:'876'  },
                { name:'Sneha Iyer',    car:'Hyundai Verna',  plate:'TN-04-GH-3456', rating:'5.0', trips:'3.1k' },
                { name:'Vikram Nair',   car:'Tata Nexon',     plate:'KL-05-IJ-7890', rating:'4.6', trips:'540'  },
                { name:'Ananya Reddy',  car:'Mahindra XUV',   plate:'TS-06-KL-2345', rating:'4.9', trips:'1.8k' }
            ];
            const d = drivers[Math.floor(Math.random() * drivers.length)];
            const set = (id, v) => { const el = document.getElementById(id); if(el) el.textContent = v; };
            set('driverName',   d.name);
            set('driverCar',    d.car);
            set('driverPlate',  d.plate);
            set('driverRating', d.rating);
            set('driverTrips',  `${d.trips} trips`);
            const av = document.getElementById('driverAvatar');
            if (av) av.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(d.name)}&background=19c463&color=fff&size=128`;
        }
    }

    /* Completed page */
    const set = (id, v) => { const el = document.getElementById(id); if(el) el.textContent = v; };
    set('finalFare', sessionStorage.getItem('ride_fare') || '₹--');
    set('finalDist', sessionStorage.getItem('ride_dist') || '--');
    set('finalRide', sessionStorage.getItem('selected_ride_type') || 'Economy');

    /* Tracking dest label (already handled in initTrackingPage but safe here too) */
    const tdEl = document.getElementById('trackingDest');
    const sd   = sessionStorage.getItem('ride_dest');
    if (tdEl && sd) tdEl.textContent = sd;
}

/* ─────────────────────────────────────────────
   ENTRY POINT
   Uses window.onload so Leaflet CSS is fully
   applied and map div is properly sized
───────────────────────────────────────────── */
window.addEventListener('load', () => {
    initCommon();
    if (document.getElementById('map'))         initBookingPage();
    if (document.getElementById('trackingMap')) initTrackingPage();
});

/* ─────────────────────────────────────────────
   GLOBAL: save ride data before form submit
───────────────────────────────────────────── */
function saveRideData() {
    const active = document.querySelector('.ride-option-card.active');
    if (active) {
        sessionStorage.setItem('selected_ride_type', active.querySelector('h4').textContent);
        sessionStorage.setItem('selected_price',     active.querySelector('p').textContent);
    }
    const pv = document.getElementById('pickupInput')?.value;
    const dv = document.getElementById('destInput')?.value;
    if (pv) sessionStorage.setItem('ride_pickup', pv);
    if (dv) sessionStorage.setItem('ride_dest',   dv);
}

/* ================================================================
   BACKEND INTEGRATION (Auth & Booking)
   ================================================================ */
const API_URL = 'https://ridenow-backend-oe36.onrender.com/api';

document.addEventListener('DOMContentLoaded', () => {
    // 1. Signup Logic
    const signupForm = document.getElementById('signupForm');
    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = document.getElementById('signupName').value;
            const email = document.getElementById('signupEmail').value;
            const password = document.getElementById('signupPassword').value;
            
            try {
                const res = await fetch(`${API_URL}/auth/signup`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name, email, password })
                });
                const data = await res.json();
                if (res.ok) {
                    localStorage.setItem('token', data.token);
                    window.location.href = 'booking.html';
                } else {
                    alert(data.message || 'Signup failed');
                }
            } catch (err) {
                console.error(err);
                alert('Error connecting to server');
            }
        });
    }

    // 2. Login Logic
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('loginEmail').value;
            const password = document.getElementById('loginPassword').value;
            
            try {
                const res = await fetch(`${API_URL}/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                const data = await res.json();
                if (res.ok) {
                    localStorage.setItem('token', data.token);
                    window.location.href = 'booking.html';
                } else {
                    alert(data.message || 'Login failed');
                }
            } catch (err) {
                console.error(err);
                alert('Error connecting to server');
            }
        });
    }

    // 3. Booking Logic
    const bookingForm = document.getElementById('bookingForm');
    if (bookingForm) {
        bookingForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            saveRideData(); // Save to session storage first

            const token = localStorage.getItem('token');
            if (!token) {
                alert('Please login first to book a ride.');
                window.location.href = 'login.html';
                return;
            }

            const pickup = sessionStorage.getItem('ride_pickup');
            const destination = sessionStorage.getItem('ride_dest');
            const fare = sessionStorage.getItem('selected_price');

            if (!pickup || !destination) {
                alert('Please enter pickup and destination.');
                return;
            }

            try {
                const res = await fetch(`${API_URL}/rides`, {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'x-auth-token': token
                    },
                    body: JSON.stringify({ pickup, destination, fare })
                });
                
                const data = await res.json();
                if (res.ok) {
                    sessionStorage.setItem('current_ride_id', data._id);
                    window.location.href = 'searching.html';
                } else {
                    alert('Booking failed: ' + data.message);
                }
            } catch (err) {
                console.error(err);
                alert('Error connecting to server');
            }
        });
    }
    // 4. Passenger Searching Polling
    if (window.location.pathname.endsWith('searching.html')) {
        const rideId = sessionStorage.getItem('current_ride_id');
        const token = localStorage.getItem('token');
        if (rideId && token) {
            const checkRideStatus = async () => {
                try {
                    const res = await fetch(`${API_URL}/rides/${rideId}`, {
                        headers: { 'x-auth-token': token }
                    });
                    if (res.ok) {
                        const ride = await res.json();
                        if (ride.status === 'accepted' && ride.driver) {
                            sessionStorage.setItem('assigned_driver', JSON.stringify(ride.driver));
                            window.location.href = 'driver.html';
                        }
                    }
                } catch (e) {
                    console.error('Polling error:', e);
                }
            };
            setInterval(checkRideStatus, 2000);
        }
    }

    // 5. Passenger Driver-Arriving Polling (Wait for start)
    if (window.location.pathname.endsWith('driver.html')) {
        const rideId = sessionStorage.getItem('current_ride_id');
        const token = localStorage.getItem('token');
        if (rideId && token) {
            const checkDriverStatus = async () => {
                try {
                    const res = await fetch(`${API_URL}/rides/${rideId}`, {
                        headers: { 'x-auth-token': token }
                    });
                    if (res.ok) {
                        const ride = await res.json();
                        if (ride.status === 'in-transit') {
                            window.location.href = 'tracking.html';
                        }
                    }
                } catch (e) {
                    console.error('Polling error:', e);
                }
            };
            setInterval(checkDriverStatus, 2000);
        }
    }

    // 6. Passenger On-Trip Polling (Wait for completion)
    if (window.location.pathname.endsWith('tracking.html')) {
        const rideId = sessionStorage.getItem('current_ride_id');
        const token = localStorage.getItem('token');
        if (rideId && token) {
            const checkTripStatus = async () => {
                try {
                    const res = await fetch(`${API_URL}/rides/${rideId}`, {
                        headers: { 'x-auth-token': token }
                    });
                    if (res.ok) {
                        const ride = await res.json();
                        if (ride.status === 'completed') {
                            window.location.href = 'completed.html';
                        }
                    }
                } catch (e) {
                    console.error('Polling error:', e);
                }
            };
            setInterval(checkTripStatus, 2000);
        }
    }
});
