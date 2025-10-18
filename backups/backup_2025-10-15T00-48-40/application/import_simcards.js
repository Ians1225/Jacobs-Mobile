const fs = require('fs');
const Papa = require('papaparse');
const sql = require('mssql');
const config = require('./config');

function formatPhoneNumber(phone) {
  if (!phone || phone.trim() === '') return null;
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('27')) {
    return '0' + cleaned.substring(2);
  }
  if (cleaned.startsWith('0')) {
    return cleaned;
  }
  return '0' + cleaned;
}

function parseDate(dateStr) {
  if (!dateStr || dateStr.trim() === '') return null;
  // Handle various date formats
  const parts = dateStr.split(' ');
  const datePart = parts[0];
  if (!datePart) return null;

  // Try different date formats
  const formats = [
    { regex: /^(\d{4})\/(\d{2})\/(\d{2})$/, order: ['year', 'month', 'day'] },
    { regex: /^(\d{2})\/(\d{2})\/(\d{4})$/, order: ['day', 'month', 'year'] },
    { regex: /^(\d{4})-(\d{2})-(\d{2})$/, order: ['year', 'month', 'day'] }
  ];

  for (const format of formats) {
    const match = datePart.match(format.regex);
    if (match) {
      const values = {};
      format.order.forEach((key, index) => {
        values[key] = parseInt(match[index + 1]);
      });
      const date = new Date(values.year, values.month - 1, values.day);
      if (parts[1]) {
        const timePart = parts[1];
        const [hour, minute] = timePart.split(':');
        date.setHours(parseInt(hour), parseInt(minute));
      }
      return date;
    }
  }
  return null;
}

async function importSimCards(csvFilePath) {
  try {
    console.log('Connecting to SQL Server...');
    await sql.connect(config);

    // Switch to SimCards database
    await sql.query('USE [SimCards];');

    // Read and parse CSV
    const csvData = fs.readFileSync(csvFilePath, 'utf8');
    const parsed = Papa.parse(csvData, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
    });

    console.log(`Importing ${parsed.data.length} SIM card records...`);

    let imported = 0;
    let skipped = 0;

    for (const row of parsed.data) {
      // Skip rows without SIM card number
      const simCardNumber = row['SIMCardNumber'] || row['SIM'] || row['SimCard'] || row['SIMCard'] || row['SIM_NO'];
      if (!simCardNumber || simCardNumber.trim() === '') {
        skipped++;
        continue;
      }

      // Format phone number - map from CSV column names
      const phoneNumber = formatPhoneNumber(row['PhoneNumber'] || row['CellPhone'] || row['Mobile'] || row['Cell NO']);

      // Parse dates
      const activationDate = parseDate(row['ActivationDate'] || row['StartDate'] || row['IssueDate']);
      const expiryDate = parseDate(row['ExpiryDate'] || row['EndDate'] || row['Expiry']);

      // Map column names from CSV to database fields
      // CSV columns: ACCOUNT_NO, Cell NO, SIM_NO, Account Owner
      const mappedRow = {
        EmployeeID: row['EmployeeID'] || row['EmpID'] || row['Employee ID'] || row['ACCOUNT_NO'] || null,
        EmployeeName: row['EmployeeName'] || row['Employee'] || row['Name'] || row['FirstName'] || row['Account Owner'] || '',
        EmployeeSurname: row['EmployeeSurname'] || row['Surname'] || row['LastName'] || '',
        EmployeeCode: row['EmployeeCode'] || row['EmpCode'] || row['Code'] || '',
        SIMCardNumber: simCardNumber,
        PhoneNumber: phoneNumber || '',
        NetworkProvider: row['NetworkProvider'] || row['Provider'] || row['Network'] || 'Vodacom', // Default provider
        PlanType: row['PlanType'] || row['Plan'] || row['Type'] || 'Standard',
        ActivationDate: activationDate || null,
        ExpiryDate: expiryDate || null,
        Status: row['Status'] || 'Active',
        IMEI: row['IMEI'] || '',
        DeviceModel: row['DeviceModel'] || row['Device'] || row['Model'] || '',
        Department: row['Department'] || 'Operations', // Default department
        CostCenter: row['CostCenter'] || row['Cost Centre'] || '',
        MonthlyCost: row['MonthlyCost'] || row['Cost'] || 0,
        DataLimit: row['DataLimit'] || row['Data'] || 'Unlimited',
        Notes: row['Notes'] || row['Comments'] || row['ACCOUNT_NO'] || '',
        CreatedBy: 'System Import',
        ModifiedBy: 'System Import'
      };

      // Prepare INSERT statement
      const columns = Object.keys(mappedRow);
      const values = columns.map(col => {
        const val = mappedRow[col];
        if (val === null || val === undefined || val === '') return 'NULL';
        if (typeof val === 'string') return `'${val.replace(/'/g, "''")}'`;
        if (val instanceof Date) return `'${val.toISOString()}'`;
        return val;
      });

      const insertSql = `
        INSERT INTO [SimCards] (${columns.map(col => `[${col}]`).join(', ')})
        VALUES (${values.join(', ')});
      `;

      try {
        await sql.query(insertSql);
        imported++;
      } catch (err) {
        console.log(`Error importing row: ${err.message}`);
        console.log(`Row data: ${JSON.stringify(mappedRow).substring(0, 200)}...`);
        skipped++;
      }
    }

    await sql.close();

    console.log(`Import completed!`);
    console.log(`Imported: ${imported}`);
    console.log(`Skipped: ${skipped}`);
    console.log(`Total: ${parsed.data.length}`);

  } catch (err) {
    console.error('Import failed:', err);
  }
}

// Usage: node import_simcards.js <csv_file_path>
// Example: node import_simcards.js SimCARD.csv
const csvFile = process.argv[2] || 'SimCARD.csv';
console.log(`Importing SIM cards from: ${csvFile}`);
importSimCards(csvFile);
