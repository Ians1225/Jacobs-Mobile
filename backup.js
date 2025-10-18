const sql = require('mssql');
const config = require('./config');
const fs = require('fs');
const path = require('path');
const Papa = require('papaparse');

async function createFullBackup() {
  try {
    console.log('🚀 Starting Mobli App Full Backup...');

    // Create timestamped backup folder
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const backupFolder = path.join('backups', `backup_${timestamp}`);
    const appBackupFolder = path.join(backupFolder, 'application');
    const dataBackupFolder = path.join(backupFolder, 'data');

    // Create backup directories
    fs.mkdirSync(backupFolder, { recursive: true });
    fs.mkdirSync(appBackupFolder, { recursive: true });
    fs.mkdirSync(dataBackupFolder, { recursive: true });

    console.log(`📁 Created backup folder: ${backupFolder}`);

    // 1. Backup Entire Application Folder
    console.log('📄 Backing up entire application folder...');

    // Get all files and directories in current folder (excluding backups folder)
    const itemsToBackup = fs.readdirSync('.').filter(item =>
      item !== 'backups' && item !== 'node_modules' && !item.startsWith('.')
    );

    let appFilesBackedUp = 0;
    for (const item of itemsToBackup) {
      const sourcePath = path.join('.', item);
      const destPath = path.join(appBackupFolder, item);

      try {
        if (fs.statSync(sourcePath).isDirectory()) {
          copyDirectory(sourcePath, destPath);
          console.log(`  ✓ ${item}/ (directory)`);
        } else {
          // Ensure destination directory exists
          const destDir = path.dirname(destPath);
          if (!fs.existsSync(destDir)) {
            fs.mkdirSync(destDir, { recursive: true });
          }
          fs.copyFileSync(sourcePath, destPath);
          console.log(`  ✓ ${item}`);
        }
        appFilesBackedUp++;
      } catch (error) {
        console.log(`  ⚠ ${item} (error: ${error.message})`);
      }
    }

    // 2. Backup Database Data
    console.log('🗄️ Backing up database data...');
    const pool = await sql.connect(config);

    // Backup EMPLIST database
    console.log('  📊 Exporting EMPLIST database...');
    const emplistResult = await pool.request().query('SELECT * FROM EMPLIST.dbo.EMPLIST ORDER BY ID');
    const emplistCsv = Papa.unparse(emplistResult.recordset);
    fs.writeFileSync(path.join(dataBackupFolder, 'emplist_data.csv'), emplistCsv);
    console.log(`    ✓ EMPLIST: ${emplistResult.recordset.length} records`);

    // Backup SimCards database
    console.log('  📱 Exporting SimCards database...');
    const simcardsResult = await pool.request().query('SELECT * FROM SimCards.dbo.SimCards ORDER BY ID');
    const simcardsCsv = Papa.unparse(simcardsResult.recordset);
    fs.writeFileSync(path.join(dataBackupFolder, 'simcards_data.csv'), simcardsCsv);
    console.log(`    ✓ SimCards: ${simcardsResult.recordset.length} records`);

    await pool.close();

    // 3. Create Backup Manifest
    console.log('📋 Creating backup manifest...');
    const manifest = {
      backup_timestamp: new Date().toISOString(),
      backup_type: 'full_backup',
      application_version: '1.0.0',
      files_backed_up: appFilesBackedUp,
      database_records: {
        emplist: emplistResult.recordset.length,
        simcards: simcardsResult.recordset.length
      },
      backup_location: backupFolder,
      contents: {
        application: [
          'web_server.js',
          'backup.js',
          'package.json',
          'config',
          'views/',
          'public/'
        ],
        data: [
          'emplist_data.csv',
          'simcards_data.csv'
        ]
      },
      restore_instructions: [
        '1. Stop the web server',
        '2. Copy application files from application/ folder',
        '3. Import CSV files to respective databases using the web interface',
        '4. Restart the web server'
      ]
    };

    fs.writeFileSync(
      path.join(backupFolder, 'backup_manifest.json'),
      JSON.stringify(manifest, null, 2)
    );

    // 4. Create Restore Script
    console.log('🔧 Creating restore script...');
    const restoreScript = `#!/bin/bash
# Mobli App Restore Script
# Generated: ${new Date().toISOString()}

echo "🔄 Starting Mobli App Restore..."
echo "Backup Location: ${backupFolder}"

# Check if web server is running and stop it
echo "🛑 Stopping web server..."
pkill -f "node web_server.js" || echo "No web server running"

# Restore application files
echo "📄 Restoring application files..."
cp -r application/* ../

# Restore data (manual step required)
echo "🗄️ Database data needs to be imported manually:"
echo "  1. Start the web server: node web_server.js"
echo "  2. Go to http://localhost:5889/"
echo "  3. Use the Import Employees feature with: data/emplist_data.csv"
echo "  4. Go to http://localhost:5889/simcards"
echo "  5. Use the Import SIM Cards feature with: data/simcards_data.csv"

echo "✅ Restore preparation complete!"
echo "Please follow the manual steps above to complete the restore."
`;

    fs.writeFileSync(path.join(backupFolder, 'restore.sh'), restoreScript);
    fs.chmodSync(path.join(backupFolder, 'restore.sh'), '755');

    // 5. Create Backup Summary
    const summary = `
Mobli App Full Backup Summary
=============================

Backup Created: ${new Date().toLocaleString()}
Backup Location: ${backupFolder}

📊 Database Records:
   • EMPLIST: ${emplistResult.recordset.length} employees
   • SimCards: ${simcardsResult.recordset.length} SIM cards

📁 Files Backed Up: ${appFilesBackedUp}

🔄 To Restore:
   1. Run: ./restore.sh
   2. Follow the manual database import steps

⚠️  Important: Database data must be imported manually through the web interface
   to ensure proper data validation and relationships.
`;

    fs.writeFileSync(path.join(backupFolder, 'BACKUP_README.txt'), summary);

    console.log('\n' + '='.repeat(60));
    console.log('✅ FULL BACKUP COMPLETED SUCCESSFULLY!');
    console.log('='.repeat(60));
    console.log(`📁 Backup Location: ${backupFolder}`);
    console.log(`📊 Database Records: EMPLIST(${emplistResult.recordset.length}) + SimCards(${simcardsResult.recordset.length})`);
    console.log(`📄 Application Files: ${appFilesBackedUp} backed up`);
    console.log('\n🔄 To restore, run: ./backups/' + path.basename(backupFolder) + '/restore.sh');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('❌ BACKUP FAILED:', error.message);
    process.exit(1);
  }
}

function copyDirectory(source, destination) {
  if (!fs.existsSync(destination)) {
    fs.mkdirSync(destination, { recursive: true });
  }

  const files = fs.readdirSync(source);

  for (const file of files) {
    const sourcePath = path.join(source, file);
    const destPath = path.join(destination, file);

    if (fs.statSync(sourcePath).isDirectory()) {
      copyDirectory(sourcePath, destPath);
    } else {
      fs.copyFileSync(sourcePath, destPath);
    }
  }
}

// Run backup if called directly
if (require.main === module) {
  createFullBackup();
}

module.exports = { createFullBackup };
