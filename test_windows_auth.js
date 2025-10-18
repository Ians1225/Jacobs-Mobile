const sql = require('mssql');
const config = require('./config_windows_auth.js');

async function testWindowsAuthConnection() {
    try {
        console.log('Attempting to connect to SQL Server using Windows Authentication...');
        console.log('Configuration:');
        console.log(`Server: ${config.server}`);
        console.log(`Port: ${config.port}`);
        console.log(`Database: ${config.database}`);
        console.log(`Integrated Security: ${config.options.integratedSecurity}`);
        console.log('---');

        // Connect to the database
        await sql.connect(config);

        console.log('✅ Connection successful with Windows Authentication!');

        // Test database access
        const result = await sql.query('SELECT DB_NAME() as CurrentDatabase');
        console.log(`Connected to database: ${result.recordset[0].CurrentDatabase}`);

        // Test cross-database access
        try {
            const emplistResult = await sql.query('SELECT TOP 1 ID, [Name], [Surname] FROM EMPLIST.dbo.EMPLIST');
            console.log(`✅ Access to EMPLIST.dbo.EMPLIST successful! First record: ${emplistResult.recordset.length} rows`);
        } catch (err) {
            console.error('❌ EMPLIST access failed:', err.message);
        }

        try {
            const simResult = await sql.query('SELECT TOP 1 ID, SIMCardNumber FROM SimCards.dbo.SimCards');
            console.log(`✅ Access to SimCards.dbo.SimCards successful! First record: ${simResult.recordset.length} rows`);
        } catch (err) {
            console.error('❌ SimCards access failed:', err.message);
        }

        // Close the connection
        await sql.close();
        console.log('✅ Connection closed.');
        console.log('✅ Windows Authentication test completed successfully!');

    } catch (error) {
        console.error('❌ Windows Authentication test failed:', error.message);
        process.exit(1);
    }
}

testWindowsAuthConnection();
