const sql = require('mssql');

const config = {
  server: 'JTDEV\\DEVSQL',
  port: 4800,
  user: undefined, // Not used with Windows Authentication
  password: undefined, // Not used with Windows Authentication
  database: 'EMPLIST',
  options: {
    encrypt: false, // Set to true if using Azure SQL Database
    trustServerCertificate: true, // Set to true for local development
    integratedSecurity: true, // Use Windows Authentication
  },
};

module.exports = config;
