const http = require('http');

async function testFlow() {
  console.log('--- Testing Flow ---');
  
  try {
    // 1. Passenger Signup
    let res = await fetch('http://localhost:5000/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Pass1', email: 'p1@mail.com', password: 'password123' })
    });
    let data = await res.json();
    const userToken = data.token;
    console.log('Passenger token:', userToken ? 'OK' : 'FAIL');

    // 2. Driver Signup
    res = await fetch('http://localhost:5000/api/driver/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Driver1', phone: '1234567890', vehicleNumber: 'V123', password: 'password123' })
    });
    data = await res.json();
    const driverToken = data.token;
    console.log('Driver token:', driverToken ? 'OK' : 'FAIL');

    // 3. Driver goes online
    res = await fetch('http://localhost:5000/api/driver/status', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-auth-token': driverToken },
      body: JSON.stringify({ isOnline: true })
    });
    console.log('Driver Online:', res.status === 200 ? 'OK' : 'FAIL');

    // 4. Passenger books ride
    res = await fetch('http://localhost:5000/api/rides', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-auth-token': userToken },
      body: JSON.stringify({ pickup: 'A', destination: 'B', fare: '10' })
    });
    data = await res.json();
    const rideId = data._id;
    console.log('Ride created:', rideId ? 'OK' : 'FAIL');

    // 5. Driver checks pending rides
    res = await fetch('http://localhost:5000/api/driver/pending-rides', {
      headers: { 'x-auth-token': driverToken }
    });
    data = await res.json();
    console.log('Pending rides found:', data.length);

    // 6. Driver accepts ride
    res = await fetch(`http://localhost:5000/api/driver/accept-ride/${rideId}`, {
      method: 'POST',
      headers: { 'x-auth-token': driverToken }
    });
    console.log('Ride accepted:', res.status === 200 ? 'OK' : 'FAIL');

    // 7. Passenger checks ride status
    res = await fetch(`http://localhost:5000/api/rides/${rideId}`, {
      headers: { 'x-auth-token': userToken }
    });
    data = await res.json();
    console.log('Ride status after accept:', data.status, 'Driver:', data.driver ? data.driver.name : 'None');

  } catch (err) {
    console.error('Test failed:', err);
  }
}

testFlow();
