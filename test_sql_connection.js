const sql = require('mssql');
const config = require('./config.js');

async function testConnection() {
    try {
        console.log('Attempting to connect to SQL Server...');

        // Connect to the database
        await sql.connect(config);

        console.log('✅ Connection successful!');

        // Close the connection
        await sql.close();
        console.log('✅ Connection closed.');

    } catch (error) {
        console.error('❌ Connection failed:', error.message);
        process.exit(1);
    }
}

testConnection();
