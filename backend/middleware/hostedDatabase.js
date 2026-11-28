const mongoose = require('mongoose');
const connect = require('../config/db');
const { validateEnv } = require('../config/env');
let connection;
module.exports = async (req, res, next) => {
  try {
    if (!connection || mongoose.connection.readyState === 0) {
      validateEnv();
      connection = connect().catch((error) => {
        connection = undefined;
        throw error;
      });
    }
    await connection;
    next();
  } catch (error) {
    console.error('Database initialization failed:', error.name);
    res.status(503).json({ message: 'The service is temporarily unavailable. Please try again.' });
  }
};
