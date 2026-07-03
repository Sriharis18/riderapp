const API_URL = 'https://ridenow-backend-oe36.onrender.com/api';

document.addEventListener('DOMContentLoaded', () => {
    // ── Driver LOGIN form (index.html) ─────────────────────────────────
    const driverAuthForm = document.getElementById('driverAuthForm');
    if (driverAuthForm) {
        const submitBtn = driverAuthForm.querySelector('button[type="submit"]');

        driverAuthForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const phone    = document.getElementById('driverPhone').value.trim();
            const password = document.getElementById('driverPassword').value;

            if (!phone || !password) {
                alert('Please enter your phone number and password.');
                return;
            }

            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="ri-loader-4-line"></i> Logging in...';

            try {
                const res = await fetch(`${API_URL}/driver/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone, password })
                });
                const data = await res.json();

                if (res.ok) {
                    localStorage.setItem('driverToken', data.token);
                    localStorage.setItem('driverInfo', JSON.stringify(data.driver));
                    window.location.href = 'driver-dashboard.html';
                } else {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = '<i class="ri-login-box-line"></i> Login & Go Online';
                    alert(data.message || 'Invalid phone or password.');
                }
            } catch (err) {
                console.error(err);
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="ri-login-box-line"></i> Login & Go Online';
                alert('Error connecting to server. Make sure the backend is running.');
            }
        });
    }

    // Driver Dashboard Logic
    if (document.getElementById('toggleOnlineBtn')) {
        const dToken = localStorage.getItem('driverToken');
        if (!dToken) {
            window.location.href = 'index.html';
            return;
        }

        const dInfoStr = localStorage.getItem('driverInfo');
        let dInfo = dInfoStr ? JSON.parse(dInfoStr) : null;
        let isOnline = false;
        let pollInterval = null;

        if (dInfo) {
            document.getElementById('driverWelcome').textContent = `Welcome, ${dInfo.name}`;
            document.getElementById('driverVehicleDisplay').textContent = `Vehicle: ${dInfo.vehicleNumber}`;
        }

        const toggleBtn = document.getElementById('toggleOnlineBtn');
        const statusText = document.getElementById('onlineStatusText');
        const pendingContainer = document.getElementById('pendingRidesContainer');
        const ridesList = document.getElementById('ridesList');

        const updateOnlineUI = () => {
            if (isOnline) {
                toggleBtn.style.background = '#19c463';
                toggleBtn.textContent = 'GO OFFLINE';
                statusText.textContent = 'You are Online. Waiting for rides...';
                statusText.style.color = '#19c463';
                pendingContainer.style.display = 'block';
                startPollingRides();
            } else {
                toggleBtn.style.background = '#333';
                toggleBtn.textContent = 'GO ONLINE';
                statusText.textContent = 'You are currently Offline';
                statusText.style.color = '#b5b5b5';
                pendingContainer.style.display = 'none';
                stopPollingRides();
            }
        };

        const toggleStatus = async () => {
            try {
                const res = await fetch(`${API_URL}/driver/status`, {
                    method: 'PUT',
                    headers: { 
                        'Content-Type': 'application/json',
                        'x-auth-token': dToken
                    },
                    body: JSON.stringify({ isOnline: !isOnline })
                });
                if (res.ok) {
                    const data = await res.json();
                    isOnline = data.isOnline;
                    updateOnlineUI();
                }
            } catch (err) {
                console.error(err);
            }
        };

        toggleBtn.addEventListener('click', toggleStatus);

        const startPollingRides = () => {
            pollInterval = setInterval(async () => {
                try {
                    const res = await fetch(`${API_URL}/driver/pending-rides`, {
                        headers: { 'x-auth-token': dToken }
                    });
                    if (res.ok) {
                        const rides = await res.json();
                        if (rides.length > 0) {
                            renderRides(rides);
                        } else {
                            ridesList.innerHTML = '<p style="color: #b5b5b5; text-align: center;">Searching for rides...</p>';
                        }
                    }
                } catch (e) {
                    console.error('Polling rides error:', e);
                }
            }, 3000);
        };

        const stopPollingRides = () => {
            if (pollInterval) clearInterval(pollInterval);
        };

        const renderRides = (rides) => {
            ridesList.innerHTML = rides.map(ride => `
                <div style="background: #1a1a1a; padding: 15px; border-radius: 12px; margin-bottom: 15px; border-left: 4px solid #19c463;">
                    <h4 style="margin-bottom: 5px;">New Request from ${ride.user?.name || 'Passenger'}</h4>
                    <p style="color: #b5b5b5; font-size: 14px; margin-bottom: 5px;"><i class="ri-map-pin-line" style="color: #19c463;"></i> ${ride.pickup}</p>
                    <p style="color: #b5b5b5; font-size: 14px; margin-bottom: 15px;"><i class="ri-map-pin-fill" style="color: #0099ff;"></i> ${ride.destination}</p>
                    <button class="main-btn" onclick="acceptRide('${ride._id}')" style="width: 100%; border: none;">Accept Ride</button>
                </div>
            `).join('');
        };

        window.acceptRide = async (rideId) => {
            try {
                const res = await fetch(`${API_URL}/driver/accept-ride/${rideId}`, {
                    method: 'POST',
                    headers: { 'x-auth-token': dToken }
                });
                if (res.ok) {
                    alert('Ride Accepted! Please proceed to pickup location.');
                    
                    ridesList.innerHTML = `
                        <div style="background: #1a1a1a; padding: 15px; border-radius: 12px; margin-bottom: 15px; border-left: 4px solid #19c463;">
                            <h4 style="margin-bottom: 15px; text-align: center; color: #19c463;">Ride In Progress</h4>
                            <button id="startTripBtn" class="main-btn" style="width: 100%; border: none; margin-bottom: 10px;" onclick="updateRideStatus('${rideId}', 'in-transit')">Start Trip</button>
                            <button id="endTripBtn" class="main-btn btn-danger" style="width: 100%; border: none; display: none;" onclick="updateRideStatus('${rideId}', 'completed')">End Trip</button>
                        </div>
                    `;
                    stopPollingRides();
                } else {
                    alert('Failed to accept ride. It may have been taken.');
                }
            } catch (err) {
                console.error(err);
                alert('Error connecting to server');
            }
        };

        window.updateRideStatus = async (rideId, status) => {
            try {
                const res = await fetch(`${API_URL}/driver/update-ride-status/${rideId}`, {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'x-auth-token': dToken 
                    },
                    body: JSON.stringify({ status })
                });

                if (res.ok) {
                    if (status === 'in-transit') {
                        document.getElementById('startTripBtn').style.display = 'none';
                        document.getElementById('endTripBtn').style.display = 'block';
                        alert('Trip started!');
                    } else if (status === 'completed') {
                        ridesList.innerHTML = '<p style="color: #b5b5b5; text-align: center;">Searching for rides...</p>';
                        alert('Trip completed!');
                        startPollingRides();
                    }
                } else {
                    const data = await res.json();
                    alert(data.message || 'Failed to update status');
                }
            } catch (err) {
                console.error(err);
                alert('Error connecting to server');
            }
        };

        document.getElementById('logoutDriverBtn')?.addEventListener('click', () => {
            localStorage.removeItem('driverToken');
            localStorage.removeItem('driverInfo');
            window.location.href = 'index.html';
        });
    }
});
