const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Driver = require('../models/Driver');
const Ride = require('../models/Ride');
const auth = require('../middleware/auth'); // We might need a separate driverAuth if we wanted to be strict, but for prototype we can just reuse auth if it decodes the ID.
// Wait, the auth middleware decodes `req.user.id`. Since Driver and User have different models, standard auth middleware might just decode the token. Let's see what `middleware/auth.js` does.
// Assuming auth.js just verifies token and sets `req.user = decoded.user`. We will set `req.driver = decoded.driver` for drivers.

const router = express.Router();

// ── Driver SIGNUP ────────────────────────────────────────────────────
router.post('/signup', async (req, res) => {
  const { name, phone, vehicleNumber, vehicleModel, password } = req.body;
  try {
    // Check if phone already registered
    const existing = await Driver.findOne({ phone });
    if (existing) {
      return res.status(400).json({ message: 'Phone number already registered. Please login.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const driver = new Driver({ name, phone, vehicleNumber, vehicleModel, password: hashedPassword });
    await driver.save();

    const payload = { driver: { id: driver.id } };
    jwt.sign(payload, process.env.JWT_SECRET || 'secretkey123', { expiresIn: 360000 }, (err, token) => {
      if (err) throw err;
      res.json({ token, driver: { id: driver.id, name: driver.name, phone: driver.phone, vehicleNumber: driver.vehicleNumber, vehicleModel: driver.vehicleModel, isOnline: driver.isOnline } });
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// ── Driver LOGIN ─────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  const { phone, password } = req.body;
  try {
    const driver = await Driver.findOne({ phone });
    if (!driver) {
      return res.status(400).json({ message: 'No account found with this phone number. Please sign up.' });
    }

    const isMatch = await bcrypt.compare(password, driver.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Incorrect password.' });
    }

    const payload = { driver: { id: driver.id } };
    jwt.sign(payload, process.env.JWT_SECRET || 'secretkey123', { expiresIn: 360000 }, (err, token) => {
      if (err) throw err;
      res.json({ token, driver: { id: driver.id, name: driver.name, phone: driver.phone, vehicleNumber: driver.vehicleNumber, vehicleModel: driver.vehicleModel, isOnline: driver.isOnline } });
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// ── Legacy /auth (kept for backward compatibility) ───────────────────
router.post('/auth', async (req, res) => {
  const { name, phone, vehicleNumber, password } = req.body;
  try {
    let driver = await Driver.findOne({ phone });
    if (!driver) {
      driver = new Driver({ name, phone, vehicleNumber, password });
      const salt = await bcrypt.genSalt(10);
      driver.password = await bcrypt.hash(password, salt);
      await driver.save();
    } else {
      const isMatch = await bcrypt.compare(password, driver.password);
      if (!isMatch) return res.status(400).json({ message: 'Invalid Credentials' });
    }
    const payload = { driver: { id: driver.id } };
    jwt.sign(payload, process.env.JWT_SECRET || 'secretkey123', { expiresIn: 360000 }, (err, token) => {
      if (err) throw err;
      res.json({ token, driver: { id: driver.id, name: driver.name, phone: driver.phone, vehicleNumber: driver.vehicleNumber, isOnline: driver.isOnline } });
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// Middleware for driver
const driverAuth = (req, res, next) => {
  const token = req.header('x-auth-token');
  if (!token) return res.status(401).json({ message: 'No token, authorization denied' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secretkey123');
    if (!decoded.driver) return res.status(401).json({ message: 'Not authorized as driver' });
    req.driver = decoded.driver;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Token is not valid' });
  }
};

// Toggle Online Status
router.put('/status', driverAuth, async (req, res) => {
  const { isOnline } = req.body;
  try {
    const driver = await Driver.findById(req.driver.id);
    if (!driver) return res.status(404).json({ message: 'Driver not found' });
    
    driver.isOnline = isOnline;
    await driver.save();
    res.json({ isOnline: driver.isOnline });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// Get Pending Rides
router.get('/pending-rides', driverAuth, async (req, res) => {
  try {
    const driver = await Driver.findById(req.driver.id);
    if (!driver || !driver.isOnline) {
      return res.json([]); // Not online, no rides
    }
    // Find rides that are pending
    const rides = await Ride.find({ status: 'pending' }).populate('user', 'name');
    res.json(rides);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// Accept a Ride
router.post('/accept-ride/:id', driverAuth, async (req, res) => {
  try {
    const ride = await Ride.findById(req.params.id);
    if (!ride) return res.status(404).json({ message: 'Ride not found' });
    if (ride.status !== 'pending') return res.status(400).json({ message: 'Ride is no longer available' });

    ride.status = 'accepted';
    ride.driver = req.driver.id;
    await ride.save();

    res.json(ride);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// Update Ride Status (Start / Complete)
router.post('/update-ride-status/:id', driverAuth, async (req, res) => {
  const { status } = req.body;
  try {
    const ride = await Ride.findById(req.params.id);
    if (!ride) return res.status(404).json({ message: 'Ride not found' });
    
    if (ride.driver.toString() !== req.driver.id) {
      return res.status(401).json({ message: 'Not authorized to update this ride' });
    }

    if (!['in-transit', 'completed'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    ride.status = status;
    await ride.save();

    res.json(ride);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

module.exports = router;
