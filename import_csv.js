const fs = require('fs');
const Papa = require('papaparse');
const sql = require('mssql');
const config = require('./config');

function formatPhoneNumber(phone) {
  if (!phone || phone.trim() === '') return null;
  // Remove any non-digit characters and ensure it starts with 0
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
  // Handle formats like 2020/01/20 00:00 or 2020/01/20
  const parts = dateStr.split(' ');
  const datePart = parts[0];
  if (!datePart) return null;
  const [year, month, day] = datePart.split('/');
  if (year && month && day) {
    const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    if (parts[1]) {
      const timePart = parts[1];
      const [hour, minute] = timePart.split(':');
      date.setHours(parseInt(hour), parseInt(minute));
    }
    return date;
  }
  return null;
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  let i = 0;

  while (i < line.length) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 2;
      } else {
        inQuotes = !inQuotes;
        i++;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
      i++;
    } else {
      current += char;
      i++;
    }
  }
  result.push(current);
  console.log(`Result: ${JSON.stringify(result.slice(0, 5))}`);
  return result;
}

async function importCSV() {
  try {
    console.log('Connecting to SQL Server...');
    await sql.connect(config);

    // Create database if not exists
    const createDbSql = `
      IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'EMPLIST')
      CREATE DATABASE [EMPLIST];
    `;
    await sql.query(createDbSql);
    console.log('Database EMPLIST created or already exists');

    // Switch to EMPLIST database
    await sql.query('USE [EMPLIST];');

    // Create table if not exists
    const createTableSql = `
      IF OBJECT_ID('EMPLIST', 'U') IS NULL
      CREATE TABLE [dbo].[EMPLIST] (
        [Name] NVARCHAR(255),
        [Second Name] NVARCHAR(255),
        [Preferred Name] NVARCHAR(255),
        [Surname] NVARCHAR(255),
        [Name Surname] NVARCHAR(255),
        [Employee Code] NVARCHAR(50),
        [Pay Period] NVARCHAR(50),
        [Business Unit] NVARCHAR(255),
        [BU code] NVARCHAR(50),
        [Department] NVARCHAR(255),
        [Job Description] NVARCHAR(255),
        [Start Date] DATETIME,
        [End Date] DATETIME,
        [Employment status] NVARCHAR(50),
        [IDNumber] NVARCHAR(20),
        [Race] NVARCHAR(10),
        [Gender] NVARCHAR(10),
        [Company] NVARCHAR(50),
        [Access Control Number] NVARCHAR(50),
        [Office Privite Cell No] NVARCHAR(20),
        [Cell Phone] NVARCHAR(20),
        [Tablet NO] NVARCHAR(50),
        [Photo] NVARCHAR(MAX),
        [Profile info] NVARCHAR(MAX),
        [EPM Info Link] NVARCHAR(MAX),
        [HR Folder link] NVARCHAR(MAX),
        [ISS Folder Link] NVARCHAR(MAX),
        [Controller Text] NVARCHAR(255),
        [controller] NVARCHAR(255),
        [Manager Profile] NVARCHAR(255),
        [Manager/Controller] NVARCHAR(255),
        [Manager/Controller: Full Names] NVARCHAR(255),
        [Manager/Controller: Preferred Name] NVARCHAR(255),
        [Tms login profile] NVARCHAR(MAX),
        [Attachments] NVARCHAR(MAX),
        [TNAStatus] NVARCHAR(50),
        [TNA TIme IN ] NVARCHAR(50),
        [TNA Time Out] NVARCHAR(50),
        [Time Count] INT,
        [Compliance Asset Id] NVARCHAR(50),
        [Department2] NVARCHAR(255),
        [Fleet Code] NVARCHAR(50),
        [Fleet Code: Registration] NVARCHAR(50),
        [Fleet Code: Current Location: Country/Region] NVARCHAR(255),
        [Trailer 1] NVARCHAR(50),
        [Trailer 1: Registration] NVARCHAR(50),
        [Trailer 2] NVARCHAR(50),
        [Trailer 2: Registration] NVARCHAR(50),
        [Manager/Controller: Job Description] NVARCHAR(255),
        [ID] INT PRIMARY KEY,
        [Modified] DATETIME,
        [Created] DATETIME,
        [Created By] NVARCHAR(255),
        [Modified By] NVARCHAR(255),
        [Item Child Count] INT,
        [Folder Child Count] INT,
        [Label setting] NVARCHAR(255),
        [Retention label] NVARCHAR(255),
        [Retention label Applied] NVARCHAR(255),
        [Label applied by] NVARCHAR(255),
        [Item is a Record] NVARCHAR(10)
      );
    `;
    await sql.query(createTableSql);
    console.log('Table EMPLIST created or already exists');

    // Hardcoded columns from analysis
    const columns = [
      'Name', 'Second Name', 'Preferred Name', 'Surname', 'Name Surname', 'Employee Code', 'Pay Period',
      'Business Unit', 'BU code', 'Department', 'Job Description', 'Start Date', 'End Date', 'Employment status',
      'IDNumber', 'Race', 'Gender', 'Company', 'Access Control Number', 'Office Privite Cell No', 'Cell Phone',
      'Tablet NO', 'Photo', 'Profile info', 'EPM Info Link', 'HR Folder link', 'ISS Folder Link', 'Controller Text',
      'controller', 'Manager Profile', 'Manager/Controller', 'Manager/Controller: Full Names',
      'Manager/Controller: Preferred Name', 'Tms login profile', 'Attachments', 'TNAStatus', 'TNA TIme IN ',
      'TNA Time Out', 'Time Count', 'Compliance Asset Id', 'Department2', 'Fleet Code',
      'Fleet Code: Registration', 'Fleet Code: Current Location: Country/Region', 'Trailer 1',
      'Trailer 1: Registration', 'Trailer 2', 'Trailer 2: Registration', 'Manager/Controller: Job Description',
      'ID', 'Modified', 'Created', 'Created By', 'Modified By', 'Item Child Count', 'Folder Child Count',
      'Label setting', 'Retention label', 'Retention label Applied', 'Label applied by', 'Item is a Record'
    ];

    // Read and parse CSV manually
    const csvData = fs.readFileSync('StaffALL.csv', 'utf8');
    const lines = csvData.split('\n').filter(line => line.trim() !== '');
    const dataLines = lines.slice(1); // Skip header

    console.log(`Parsed ${dataLines.length} rows`);

    for (const line of dataLines) {
      let parseLine = line;
      if (parseLine.startsWith('"') && parseLine.endsWith('"')) {
        parseLine = parseLine.slice(1, -1);
      }
      console.log(`Parse line length: ${parseLine.length}`);
      console.log(`Parse line start: "${parseLine.substring(0, 50)}"`);
      console.log(`Contains comma: ${parseLine.includes(',')}`);
      let cells = parseCSVLine(parseLine);
      console.log(`Cells count: ${cells.length}`);
      if (cells.length === 1) {
        // The row is one big quoted field, parse its content
        cells = parseCSVLine(cells[0]);
        console.log(`Reparsed cells count: ${cells.length}`);
      }
      const row = {};
      columns.forEach((col, index) => {
        row[col] = cells[index] || '';
      });
      // Format phone numbers
      row['Office Privite Cell No'] = formatPhoneNumber(row['Office Privite Cell No']);
      row['Cell Phone'] = formatPhoneNumber(row['Cell Phone']);
      row['Tablet NO'] = formatPhoneNumber(row['Tablet NO']);

      // Parse dates
      row['Start Date'] = parseDate(row['Start Date']);
      row['End Date'] = parseDate(row['End Date']);

      // Skip rows without valid ID
      if (!row['ID'] || row['ID'] === '' || isNaN(row['ID'])) {
        console.log(`Skipping row with invalid ID: ${row['ID']}`);
        continue;
      }

      // Prepare MERGE statement
      const colNames = Object.keys(row);
      const values = colNames.map(col => {
        const val = row[col];
        if (val === null || val === undefined || val === '') return 'NULL';
        if (typeof val === 'string') return `'${val.replace(/'/g, "''")}'`;
        if (val instanceof Date) return `'${val.toISOString()}'`;
        return val;
      });

      const mergeSql = `
        MERGE INTO [EMPLIST] AS target
        USING (SELECT ${colNames.map((col, i) => `${values[i]} AS [${col}]`).join(', ')}) AS source
        ON target.[ID] = source.[ID]
        WHEN MATCHED THEN
          UPDATE SET ${colNames.filter(col => col !== 'ID').map(col => `target.[${col}] = source.[${col}]`).join(', ')}
        WHEN NOT MATCHED THEN
          INSERT (${colNames.map(col => `[${col}]`).join(', ')})
          VALUES (${colNames.map(col => `source.[${col}]`).join(', ')});
      `;

      await sql.query(mergeSql);
    }

    console.log('Import completed successfully');
  } catch (err) {
    console.error('Import failed:', err);
  } finally {
    await sql.close();
  }
}

importCSV();
