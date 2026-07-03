const express = require('express');
const Ride = require('../models/Ride');
const auth = require('../middleware/auth');

const router = express.Router();

// Create a new ride
router.post('/', auth, async (req, res) => {
  const { pickup, destination, vehicle, fare, distance, payment } = req.body;
  try {
    const newRide = new Ride({
      user: req.user.id,
      pickup,
      destination,
      vehicle,
      fare,
      distance,
      payment,
      status: 'pending'
    });

    const ride = await newRide.save();
    res.json(ride);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// Get ride status by id
router.get('/:id', auth, async (req, res) => {
  try {
    const ride = await Ride.findById(req.params.id).populate('driver', 'name vehicleNumber phone');
    if (!ride) {
      return res.status(404).json({ message: 'Ride not found' });
    }
    // Only allow the user who created it
    if (ride.user.toString() !== req.user.id) {
      return res.status(401).json({ message: 'User not authorized' });
    }
    res.json(ride);
  } catch (err) {
    console.error(err.message);
    if (err.kind === 'ObjectId') {
      return res.status(404).json({ message: 'Ride not found' });
    }
    res.status(500).send('Server error');
  }
});

// Update ride status
router.put('/:id/status', auth, async (req, res) => {
  const { status } = req.body;
  try {
    const ride = await Ride.findById(req.params.id);
    if (!ride) {
      return res.status(404).json({ message: 'Ride not found' });
    }
    
    // In a real app, an admin/driver might update this.
    // For this prototype, we'll let the user update it (e.g. simulating driver accepted)
    if (ride.user.toString() !== req.user.id) {
      return res.status(401).json({ message: 'User not authorized' });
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
