const fs = require('fs');
const Papa = require('papaparse');
const sql = require('mssql');
const config = require('./config');

async function testWebImport() {
  try {
    console.log('Testing web import simulation...');

    const csvData = fs.readFileSync('SimCARD.csv', 'utf8');

    const parsed = Papa.parse(csvData, {
      header: true,
      skipEmptyLines: true,
      delimiter: ';',
      transformHeader: (header) => header.trim(),
    });

    console.log('CSV columns found:', Object.keys(parsed.data[0] || {}));
    console.log('First row sample:', parsed.data[0]);
    console.log('Total rows:', parsed.data.length);

    const pool = await sql.connect({...config, database: 'SimCards'});

    let imported = 0;
    let skipped = 0;

    for (let i = 0; i < Math.min(3, parsed.data.length); i++) {
      const row = parsed.data[i];

      const simCardNumber = row['SIMCardNumber'] || row['SIM'] || row['SimCard'] || row['SIMCard'] || row['SIM_NO'];
      console.log('Row', i+1, '- SIM number:', simCardNumber);

      if (!simCardNumber || simCardNumber.trim() === '') {
        console.log('Skipping row - no SIM number');
        skipped++;
        continue;
      }

      // Test the mapping
      const phoneNumber = row['Cell NO'] ? '0' + row['Cell NO'] : '';
      const mappedRow = {
        EmployeeID: row['ACCOUNT_NO'] || null,
        EmployeeName: row['Account Owner'] || '',
        SIMCardNumber: simCardNumber,
        PhoneNumber: phoneNumber,
        NetworkProvider: 'Vodacom',
        Status: 'Active',
        Department: 'Operations',
        CreatedBy: 'Web Import Test'
      };

      console.log('Mapped row:', mappedRow);

      // Test insert
      const columns = Object.keys(mappedRow);
      const values = columns.map(col => {
        const val = mappedRow[col];
        if (val === null || val === undefined || val === '') return 'NULL';
        if (typeof val === 'string') return "'" + val.replace(/'/g, "''") + "'";
        return val;
      });

      const insertSql = `INSERT INTO [SimCards] (${columns.map(col => `[${col}]`).join(', ')}) VALUES (${values.join(', ')})`;
      console.log('SQL:', insertSql.substring(0, 100) + '...');

      await pool.query(insertSql);
      imported++;
      console.log('✅ Row', i+1, 'imported successfully');
    }

    await pool.close();
    console.log('Test completed:', imported, 'imported,', skipped, 'skipped');

  } catch (err) {
    console.error('Test failed:', err);
  }
}

testWebImport();
