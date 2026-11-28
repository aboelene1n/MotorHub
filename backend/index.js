process.env.NODE_ENV ||= 'production';
const express = require('express');
const app = require('./app');
const { validateEnv } = require('./config/env');
const connect = require('./config/db');
const mongoose = require('mongoose');
let connection;
const hosted = express();
hosted.use(async (req, res, next) => {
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
});
hosted.use(app);
module.exports = hosted;
