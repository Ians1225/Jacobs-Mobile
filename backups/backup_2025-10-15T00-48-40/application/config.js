const sql = require('mssql');

const config = {
  server: 'JTDEV\\DEVSQL',
  port: 4800,
  user: 'sa',
  password: 'Pass@word10',
  database: 'EMPLIST',
  options: {
    encrypt: false, // Set to true if using Azure SQL Database
    trustServerCertificate: true, // Set to true for local development
  },
};

module.exports = config;
