process.env.NODE_ENV ||= 'production';
process.env.MOTORHUB_HOSTED = '1';
module.exports = require('./app');
