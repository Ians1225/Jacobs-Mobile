const sql = require('mssql');
const config = require('./config');

async function checkData() {
  try {
    const pool = await sql.connect({
      ...config,
      database: 'EMPLIST'
    });

    console.log('Checking EMPLIST table data...');

    // Check table structure
    const schemaResult = await pool.request().query(`
      SELECT TOP 1 * FROM EMPLIST
    `);

    if (schemaResult.recordset.length > 0) {
      console.log('Columns in table:', Object.keys(schemaResult.recordset[0]));
    }

    // Check specific data
    const dataResult = await pool.request().query(`
      SELECT TOP 5 ID, [Name], [Surname], [Employee Code], IDNumber, [Employment status]
      FROM EMPLIST
      WHERE IDNumber IS NOT NULL AND IDNumber != ''
    `);

    console.log('Sample data with ID Numbers:');
    dataResult.recordset.forEach(row => {
      console.log(`ID: ${row.ID}, Name: ${row.Name}, IDNumber: ${row.IDNumber}`);
    });

    // Count total records
    const countResult = await pool.request().query('SELECT COUNT(*) as total FROM EMPLIST');
    console.log(`Total records in table: ${countResult.recordset[0].total}`);

    await pool.close();
  } catch (err) {
    console.error('Database error:', err);
  }
}

checkData();
