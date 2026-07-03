const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const path = require('path');
const fs = require('fs');

let mongod;

const connectDB = async () => {
  try {
    // If MONGODB_URI is provided in environment variables, use it directly.
    // This connects to MongoDB Atlas or any real MongoDB server.
    if (process.env.MONGODB_URI) {
      console.log('Connecting to MongoDB Atlas / Remote Server...');
      await mongoose.connect(process.env.MONGODB_URI);
      console.log('Connected to MongoDB Successfully!');
      return;
    }

    // Fallback for local development if MONGODB_URI is not set:
    console.log('No MONGODB_URI found. Starting local memory server...');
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
    console.log('Connected to Local Memory MongoDB Successfully!');
  } catch (err) {
    console.error('Failed to connect to MongoDB:', err);
    process.exit(1);
  }
};

module.exports = connectDB;

