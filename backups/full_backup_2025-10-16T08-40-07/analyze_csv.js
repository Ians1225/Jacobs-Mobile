const fs = require('fs');
const csv = require('csv-parser');

function analyzeCSV(filePath) {
  const results = [];
  const headers = [];
  let rowCount = 0;

  return new Promise((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(csv({ separator: '\t' }))
      .on('headers', (headerList) => {
        headers.push(...headerList);
      })
      .on('data', (data) => {
        results.push(data);
        rowCount++;
      })
      .on('end', () => {
        console.log(`Number of columns: ${headers.length}`);
        console.log('Column names:');
        headers.forEach((header, index) => {
          console.log(`  ${index + 1}: ${header}`);
        });

        console.log(`\nNumber of data rows: ${rowCount}`);

        // Data type analysis per column
        const columnTypes = {};
        const columnStats = {};

        headers.forEach(header => {
          columnTypes[header] = new Set();
          columnStats[header] = { empty: 0, nonEmpty: 0 };
        });

        results.forEach((row) => {
          headers.forEach(header => {
            const cell = row[header] || '';
            const trimmedCell = cell.trim();
            if (trimmedCell === '') {
              columnStats[header].empty++;
            } else {
              columnStats[header].nonEmpty++;
            }

            // Determine data type
            if (trimmedCell === '') {
              columnTypes[header].add('empty');
            } else if (!isNaN(trimmedCell) && trimmedCell !== '') {
              if (trimmedCell.includes('.')) {
                columnTypes[header].add('number (float)');
              } else {
                columnTypes[header].add('number (integer)');
              }
            } else if (isDate(trimmedCell)) {
              columnTypes[header].add('date');
            } else {
              columnTypes[header].add('string');
            }
          });
        });

        console.log('\nColumn Analysis:');
        headers.forEach(header => {
          const types = Array.from(columnTypes[header]);
          const stats = columnStats[header];
          console.log(`  ${header}:`);
          console.log(`    Types: ${types.join(', ')}`);
          console.log(`    Empty cells: ${stats.empty}`);
          console.log(`    Non-empty cells: ${stats.nonEmpty}`);
        });

        // Sample rows
        console.log('\nSample rows (first 3):');
        results.slice(0, 3).forEach((row, index) => {
          console.log(`Row ${index + 1}:`);
          headers.forEach(header => {
            console.log(`  ${header}: ${row[header] || ''}`);
          });
          console.log('');
        });

        // File size and encoding
        const stats = fs.statSync(filePath);
        console.log(`File size: ${stats.size} bytes`);
        console.log('Encoding: UTF-8 (assumed)');

        resolve();
      })
      .on('error', reject);
  });
}

function isDate(str) {
  // Simple date detection
  const datePatterns = [
    /^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}$/,
    /^\d{4}\/\d{2}\/\d{2}$/,
    /^\d{2}\/\d{2}\/\d{4}$/,
  ];
  return datePatterns.some(pattern => pattern.test(str));
}

// Analyze the Staff.csv file
analyzeCSV('Staff.csv').catch(console.error);
