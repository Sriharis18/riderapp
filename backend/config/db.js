const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const path = require('path');
const fs = require('fs');

let mongod;

const connectDB = async () => {
  try {
    // Use a fixed storage path so data persists across restarts
    const dataDir = path.join(__dirname, '..', 'data');
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

    mongod = await MongoMemoryServer.create({
      instance: {
        dbPath: dataDir,
        storageEngine: 'wiredTiger',
      },
    });

    const uri = mongod.getUri();
    await mongoose.connect(uri);
    console.log('Connected to MongoDB Successfully!');
  } catch (err) {
    // Fallback: plain in-memory (no persistence) if wiredTiger fails
    console.warn('Persistent DB failed, falling back to in-memory:', err.message);
    try {
      mongod = await MongoMemoryServer.create();
      const uri = mongod.getUri();
      await mongoose.connect(uri);
      console.log('Connected to In-Memory MongoDB (fallback)');
    } catch (e) {
      console.error('Failed to connect to MongoDB:', e);
      process.exit(1);
    }
  }
};

module.exports = connectDB;

