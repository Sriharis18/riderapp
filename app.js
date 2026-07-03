// Constants and State
const VEHICLE_RATES = {
  bike: 10,
  auto: 15,
  mini: 20,
  sedan: 25,
  suv: 35
};
const MOCK_DISTANCE = 8.5;
const API_URL = 'https://ridenow-backend-oe36.onrender.com/api';

// Utility: Show Error Message
function showError(inputId, message) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const parent = input.parentElement;
  
  const existingError = parent.querySelector('.error-msg');
  if (existingError) existingError.remove();
  
  input.style.borderColor = 'var(--error-color)';
  
  const errorEl = document.createElement('p');
  errorEl.className = 'error-msg';
  errorEl.style.color = 'var(--error-color)';
  errorEl.style.fontSize = '0.8rem';
  errorEl.style.marginTop = '0.3rem';
  errorEl.textContent = message;
  
  parent.appendChild(errorEl);
}

// Utility: Clear Error
function clearError(inputId) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const parent = input.parentElement;
  input.style.borderColor = 'var(--border-color)';
  const existingError = parent.querySelector('.error-msg');
  if (existingError) existingError.remove();
}

// Global Auth Check
function getToken() {
  return localStorage.getItem('token');
}

// Auth: Login Form Handling
const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    let isValid = true;
    
    if (!email.includes('@')) {
      showError('email', 'Please enter a valid email address.');
      isValid = false;
    } else { clearError('email'); }
    
    if (password.length < 6) {
      showError('password', 'Password must be at least 6 characters.');
      isValid = false;
    } else { clearError('password'); }
    
    if (isValid) {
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
        alert('Server error, please make sure the backend is running.');
      }
    }
  });
}

// Auth: Signup Form Handling
const signupForm = document.getElementById('signupForm');
if (signupForm) {
  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('name').value;
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    let isValid = true;
    
    if (name.trim().length < 2) {
      showError('name', 'Name is required.');
      isValid = false;
    } else { clearError('name'); }
    
    if (!email.includes('@')) {
      showError('email', 'Please enter a valid email address.');
      isValid = false;
    } else { clearError('email'); }
    
    if (password.length < 6) {
      showError('password', 'Password must be at least 6 characters.');
      isValid = false;
    } else { clearError('password'); }
    
    if (isValid) {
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
        alert('Server error, please make sure the backend is running.');
      }
    }
  });
}

// Booking Page Logic
const bookingForm = document.getElementById('bookingForm');
const vehicleCards = document.querySelectorAll('.vehicle-card');
const fareAmountDisplay = document.getElementById('fareAmount');
let selectedVehicle = null;

if (vehicleCards.length > 0) {
  vehicleCards.forEach(card => {
    card.addEventListener('click', () => {
      vehicleCards.forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      selectedVehicle = card.dataset.vehicle;
      const rate = VEHICLE_RATES[selectedVehicle];
      const estimatedFare = Math.round(rate * MOCK_DISTANCE);
      if (fareAmountDisplay) fareAmountDisplay.textContent = `$${estimatedFare}`;
    });
  });
}

if (bookingForm) {
  // Check if authenticated
  if (!getToken()) {
    window.location.href = 'login.html';
  }

  bookingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pickup = document.getElementById('pickup').value;
    const destination = document.getElementById('destination').value;
    const payment = document.getElementById('payment').value;
    
    let isValid = true;
    if (!pickup.trim()) { showError('pickup', 'Please enter a pickup location.'); isValid = false; } else { clearError('pickup'); }
    if (!destination.trim()) { showError('destination', 'Please enter a destination.'); isValid = false; } else { clearError('destination'); }
    if (!selectedVehicle) { alert('Please select a vehicle type.'); isValid = false; }
    
    if (isValid) {
      const rate = VEHICLE_RATES[selectedVehicle];
      const estimatedFare = Math.round(rate * MOCK_DISTANCE);
      
      const btn = bookingForm.querySelector('button[type="submit"]');
      btn.textContent = 'Searching...';
      btn.disabled = true;

      try {
        const res = await fetch(`${API_URL}/rides`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${getToken()}`
          },
          body: JSON.stringify({
            pickup, destination, vehicle: selectedVehicle, 
            fare: estimatedFare, distance: MOCK_DISTANCE, payment
          })
        });
        const data = await res.json();
        
        if (res.ok) {
          localStorage.setItem('currentRideId', data._id);
          setTimeout(() => { window.location.href = 'driver.html'; }, 1500);
        } else {
          alert(data.message || 'Failed to book ride');
          btn.textContent = 'Confirm Booking';
          btn.disabled = false;
        }
      } catch (err) {
        console.error(err);
        alert('Server error');
        btn.textContent = 'Confirm Booking';
        btn.disabled = false;
      }
    }
  });
}

// Driver Page Logic
const startRideBtn = document.getElementById('startRideBtn');
if (startRideBtn) {
  const rideId = localStorage.getItem('currentRideId');
  if (!rideId || !getToken()) window.location.href = 'booking.html';

  // Fetch ride details from backend
  fetch(`${API_URL}/rides/${rideId}`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  })
  .then(res => res.json())
  .then(data => {
    if (data.message) {
      alert(data.message);
      return;
    }
    const pickupEl = document.getElementById('driverPickup');
    const destEl = document.getElementById('driverDest');
    const fareEl = document.getElementById('driverFare');
    
    if(pickupEl) pickupEl.textContent = data.pickup;
    if(destEl) destEl.textContent = data.destination;
    if(fareEl) fareEl.textContent = `$${data.fare}`;
  })
  .catch(err => console.error(err));
  
  startRideBtn.addEventListener('click', async () => {
    startRideBtn.textContent = 'In Transit...';
    startRideBtn.disabled = true;
    
    try {
      await fetch(`${API_URL}/rides/${rideId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${getToken()}`
        },
        body: JSON.stringify({ status: 'completed' })
      });
      setTimeout(() => { window.location.href = 'completed.html'; }, 2000);
    } catch (err) {
      console.error(err);
      startRideBtn.textContent = 'Start Mock Ride';
      startRideBtn.disabled = false;
    }
  });
}

// Completed Page Logic
const rideSummary = document.getElementById('rideSummary');
if (rideSummary) {
  const rideId = localStorage.getItem('currentRideId');
  if (!rideId || !getToken()) window.location.href = 'index.html';
  
  fetch(`${API_URL}/rides/${rideId}`, {
    headers: { 'Authorization': `Bearer ${getToken()}` }
  })
  .then(res => res.json())
  .then(data => {
    document.getElementById('finalPickup').textContent = data.pickup;
    document.getElementById('finalDest').textContent = data.destination;
    document.getElementById('finalFare').textContent = `$${data.fare}`;
    document.getElementById('finalPayment').textContent = (data.payment || 'Card').toUpperCase();
  })
  .catch(err => console.error(err));
  
  const feedbackForm = document.getElementById('feedbackForm');
  if (feedbackForm) {
    feedbackForm.addEventListener('submit', (e) => {
      e.preventDefault();
      alert('Thank you for your feedback!');
      localStorage.removeItem('currentRideId');
      window.location.href = 'index.html';
    });
  }
}
