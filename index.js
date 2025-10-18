const sql = require('mssql');
const config = require('./config');

async function testConnection() {
  try {
    console.log('Connecting to SQL Server...');
    await sql.connect(config);
    console.log('Connected successfully!');

    // Example query
    const result = await sql.query`SELECT @@VERSION AS version`;
    console.log('SQL Server version:', result.recordset[0].version);

    // Close the connection
    await sql.close();
    console.log('Connection closed.');
  } catch (err) {
    console.error('Connection failed:', err.message);
  }
}

testConnection();
