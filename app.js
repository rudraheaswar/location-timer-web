// UI Elements
const tabs = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');
const gpsStatusDot = document.getElementById('gps-status-dot');
const gpsStatusText = document.getElementById('gps-status-text');

// Destination Tab Elements
const distToTargetEl = document.getElementById('dist-to-target');
const startDestBtn = document.getElementById('start-dest-btn');
const centerBtn = document.getElementById('center-btn');

// Range Tab Elements
const rangeInput = document.getElementById('range-input');
const phoneInput = document.getElementById('phone-input');
const startRangeBtn = document.getElementById('start-range-btn');
const distFromAnchorEl = document.getElementById('dist-from-anchor');

// Modal Elements
const alarmModal = document.getElementById('alarm-modal');
const modalTitle = document.getElementById('modal-title');
const modalMsg = document.getElementById('modal-msg');
const stopAlarmBtn = document.getElementById('stop-alarm-btn');
const sendSmsBtn = document.getElementById('send-sms-btn');
const alarmAudio = document.getElementById('alarm-audio');

// State
let currentLocation = null; // { lat, lng }
let watchId = null;
let currentMode = null; // 'DESTINATION' or 'RANGE'
let map, userMarker, targetMarker, rangeCircle;
let initialZoomDone = false; // Track if we've auto-zoomed to user

// Destination Mode State
let targetLocation = null;
let destTimerActive = false;
const DEST_TRIGGER_RADIUS = 50; // meters

// Range Mode State
let anchorLocation = null;
let rangeTimerActive = false;

// Initialize Map (Centered on Tamil Nadu initially)
function initMap() {
    map = L.map('map').setView([11.1271, 78.6569], 7); // Tamil Nadu coords

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    // Custom Icons
    const userIcon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div style="background-color:#3b82f6; width:16px; height:16px; border-radius:50%; border:3px solid white; box-shadow:0 0 10px rgba(0,0,0,0.5);"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8]
    });

    const targetIcon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div style="background-color:#ef4444; width:20px; height:20px; border-radius:50%; border:3px solid white; box-shadow:0 0 10px rgba(0,0,0,0.5);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });

    userMarker = L.marker([0, 0], { icon: userIcon }).addTo(map);
    
    // Map Click to Set Target (Only in Destination Mode context, but since map is shared, it will work)
    map.on('click', function(e) {
        if (destTimerActive) return; // Can't change target while active

        targetLocation = { lat: e.latlng.lat, lng: e.latlng.lng };
        
        if (!targetMarker) {
            targetMarker = L.marker(targetLocation, { icon: targetIcon }).addTo(map);
        } else {
            targetMarker.setLatLng(targetLocation);
        }

        startDestBtn.disabled = false;
        updateDestinationUI();
    });

    centerBtn.addEventListener('click', () => {
        if (currentLocation) {
            map.setView([currentLocation.lat, currentLocation.lng], 17);
        }
    });
}

// Haversine Distance (in meters)
function calculateDistance(loc1, loc2) {
    if (!loc1 || !loc2) return 0;
    const R = 6371e3; // metres
    const φ1 = loc1.lat * Math.PI/180;
    const φ2 = loc2.lat * Math.PI/180;
    const Δφ = (loc2.lat-loc1.lat) * Math.PI/180;
    const Δλ = (loc2.lng-loc1.lng) * Math.PI/180;

    const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ/2) * Math.sin(Δλ/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

    return R * c;
}

// Start GPS Tracking
function startTracking() {
    if ("geolocation" in navigator) {
        watchId = navigator.geolocation.watchPosition(
            (position) => {
                currentLocation = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };

                // Update UI
                gpsStatusText.innerText = "GPS Locked (Accuracy: " + Math.round(position.coords.accuracy) + "m)";
                gpsStatusDot.classList.add('active');

                // Update Map
                userMarker.setLatLng(currentLocation);
                if (!map.hasLayer(userMarker)) map.addLayer(userMarker);

                // Auto-zoom to user's location closely upon first lock
                if (!initialZoomDone) {
                    map.setView([currentLocation.lat, currentLocation.lng], 17);
                    initialZoomDone = true;
                }

                // Process Logic based on mode
                if (destTimerActive) {
                    checkDestinationLogic();
                } else if (rangeTimerActive) {
                    checkRangeLogic();
                } else {
                    updateDestinationUI();
                }
            },
            (error) => {
                console.error("GPS Error:", error);
                gpsStatusText.innerText = "GPS Error. Please enable Location.";
                gpsStatusDot.classList.remove('active');
            },
            {
                enableHighAccuracy: true,
                maximumAge: 0,
                timeout: 5000
            }
        );
    } else {
        alert("Geolocation is not supported by your browser.");
    }
}

function updateDestinationUI() {
    if (currentLocation && targetLocation) {
        const dist = Math.round(calculateDistance(currentLocation, targetLocation));
        distToTargetEl.innerText = dist > 1000 ? (dist/1000).toFixed(1) + " km" : dist + " m";
    }
}

// --- Destination Logic ---
function checkDestinationLogic() {
    if (!currentLocation || !targetLocation) return;
    const dist = Math.round(calculateDistance(currentLocation, targetLocation));
    distToTargetEl.innerText = dist > 1000 ? (dist/1000).toFixed(1) + " km" : dist + " m";

    if (dist <= DEST_TRIGGER_RADIUS) {
        triggerAlarm("Destination Reached!", `You are within ${DEST_TRIGGER_RADIUS} meters of your target.`);
        stopDestinationTimer();
    }
}

startDestBtn.addEventListener('click', () => {
    if (!destTimerActive) {
        destTimerActive = true;
        currentMode = 'DESTINATION';
        startDestBtn.innerText = "Stop Timer";
        startDestBtn.classList.add('danger');
        
        // Initial check immediately
        checkDestinationLogic();
    } else {
        stopDestinationTimer();
    }
});

function stopDestinationTimer() {
    destTimerActive = false;
    currentMode = null;
    startDestBtn.innerText = "Set Timer";
    startDestBtn.classList.remove('danger');
}


// --- Range Logic ---
function checkRangeLogic() {
    if (!currentLocation || !anchorLocation) return;
    
    const dist = Math.round(calculateDistance(currentLocation, anchorLocation));
    distFromAnchorEl.innerText = dist + " m";
    
    const maxRadius = parseInt(rangeInput.value, 10) || 100;

    if (dist > maxRadius) {
        const phone = phoneInput.value.trim();
        triggerAlarm("Geofence Breached!", `You have moved ${dist}m from your anchor point. (Limit: ${maxRadius}m)`, phone);
        stopRangeTimer();
    }
}

startRangeBtn.addEventListener('click', () => {
    if (!rangeTimerActive) {
        if (!currentLocation) {
            alert("Waiting for GPS lock. Please wait a moment.");
            return;
        }
        
        const maxRadius = parseInt(rangeInput.value, 10);
        if (!maxRadius || maxRadius < 10) {
            alert("Please enter a valid radius (min 10m).");
            return;
        }

        anchorLocation = { ...currentLocation };
        rangeTimerActive = true;
        currentMode = 'RANGE';
        
        startRangeBtn.innerText = "Stop Range Alarm";
        startRangeBtn.classList.remove('highlight');
        startRangeBtn.classList.add('danger');
        
        distFromAnchorEl.innerText = "0 m";

        // Draw Circle on map (if user switches tabs, it's there)
        if (rangeCircle) map.removeLayer(rangeCircle);
        rangeCircle = L.circle([anchorLocation.lat, anchorLocation.lng], {
            color: '#ef4444',
            fillColor: '#ef4444',
            fillOpacity: 0.2,
            radius: maxRadius
        }).addTo(map);

        // Zoom map to show the geofence circle clearly
        map.setView([anchorLocation.lat, anchorLocation.lng], 17);

    } else {
        stopRangeTimer();
    }
});

function stopRangeTimer() {
    rangeTimerActive = false;
    currentMode = null;
    startRangeBtn.innerText = "Set Anchor & Start";
    startRangeBtn.classList.remove('danger');
    startRangeBtn.classList.add('highlight');
    distFromAnchorEl.innerText = "--";
    if (rangeCircle) map.removeLayer(rangeCircle);
}


// --- Alarm Logic ---
function triggerAlarm(title, message, phoneNumber = null) {
    modalTitle.innerText = title;
    modalMsg.innerText = message;
    
    if (phoneNumber) {
        sendSmsBtn.classList.remove('hidden');
        sendSmsBtn.onclick = () => {
            const smsBody = encodeURIComponent(`Emergency: I have moved outside the safety perimeter. Last known location: https://maps.google.com/?q=${currentLocation.lat},${currentLocation.lng}`);
            window.location.href = `sms:${phoneNumber}?body=${smsBody}`;
        };
        setTimeout(() => sendSmsBtn.click(), 1000);
    } else {
        sendSmsBtn.classList.add('hidden');
    }

    alarmModal.classList.remove('hidden');
    
    alarmAudio.play().catch(e => console.log("Audio play blocked by browser", e));
    
    if (navigator.vibrate) {
        navigator.vibrate([500, 200, 500, 200, 1000]);
    }
}

stopAlarmBtn.addEventListener('click', () => {
    alarmModal.classList.add('hidden');
    alarmAudio.pause();
    alarmAudio.currentTime = 0;
    if (navigator.vibrate) navigator.vibrate(0);
});


// --- Tab Switching Logic ---
tabs.forEach(tab => {
    tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));

        tab.classList.add('active');
        document.getElementById(tab.dataset.target).classList.add('active');
    });
});

// Init
window.onload = () => {
    initMap();
    startTracking();
};
