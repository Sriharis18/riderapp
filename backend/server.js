const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const rideRoutes = require('./routes/rideRoutes');

// Load env variables from backend directory
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();

// Absolute path to the RideNow frontend folder
const frontendPath = path.resolve(__dirname, '..');

// Middleware
app.use(cors());
app.use(express.json());

// Serve all static files (HTML, CSS, JS, images) from RideNow root
app.use(express.static(frontendPath));

// Explicit root route → index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/rides', rideRoutes);
app.use('/api/driver', require('./routes/driverRoutes'));

// Fallback for any other unknown routes → index.html
app.use((req, res) => {
  const filePath = path.join(frontendPath, req.path);
  const fs = require('fs');
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    res.sendFile(filePath);
  } else {
    res.sendFile(path.join(frontendPath, 'index.html'));
  }
});

const PORT = process.env.PORT || 5000;
const DRIVER_PORT = 5001;

// --- Driver App Server ---
const driverApp = express();
const driverPath = path.join(frontendPath, 'driver-app');

driverApp.use(cors());
driverApp.use(express.static(driverPath));

driverApp.get('/', (req, res) => {
  res.sendFile(path.join(driverPath, 'index.html'));
});

driverApp.use((req, res) => {
  const filePath = path.join(driverPath, req.path);
  const fs = require('fs');
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    res.sendFile(filePath);
  } else {
    res.sendFile(path.join(driverPath, 'index.html'));
  }
});

async function startServer() {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`\n✅ Passenger Server running at http://localhost:${PORT}`);
    console.log(`🌐 Passenger App: http://localhost:${PORT}`);
  });

  driverApp.listen(DRIVER_PORT, () => {
    console.log(`✅ Driver Server running at http://localhost:${DRIVER_PORT}`);
    console.log(`🚗 Driver App: http://localhost:${DRIVER_PORT}\n`);
  });
}

startServer();
