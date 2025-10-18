const sql = require('mssql');
const config = require('./config');

async function checkSimCardsDB() {
  try {
    const pool = await sql.connect(config);

    console.log('Checking SimCards database...');

    // Check if database exists
    const dbResult = await pool.request().query(`
      SELECT name FROM sys.databases WHERE name = 'SimCards'
    `);

    if (dbResult.recordset.length > 0) {
      console.log('✅ SimCards database exists');
    } else {
      console.log('❌ SimCards database not found');
      return;
    }

    // Switch to SimCards database
    await pool.query('USE [SimCards];');

    // Check table structure
    const tableResult = await pool.request().query(`
      SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_NAME = 'SimCards'
      ORDER BY ORDINAL_POSITION
    `);

    console.log('\n📋 SimCards table columns:');
    tableResult.recordset.forEach(col => {
      console.log(`  ${col.COLUMN_NAME} (${col.DATA_TYPE}) ${col.IS_NULLABLE === 'YES' ? 'NULL' : 'NOT NULL'}`);
    });

    // Check indexes
    const indexResult = await pool.request().query(`
      SELECT name AS IndexName, type_desc AS IndexType
      FROM sys.indexes
      WHERE object_id = OBJECT_ID('SimCards')
      AND name IS NOT NULL
    `);

    console.log('\n🔍 Indexes:');
    indexResult.recordset.forEach(idx => {
      console.log(`  ${idx.IndexName} (${idx.IndexType})`);
    });

    // Count records
    const countResult = await pool.request().query('SELECT COUNT(*) as total FROM SimCards');
    console.log(`\n📊 Total records: ${countResult.recordset[0].total}`);

    await pool.close();

    console.log('\n✅ SimCards database setup complete and ready for data import!');

  } catch (err) {
    console.error('Database check failed:', err);
  }
}

checkSimCardsDB();
