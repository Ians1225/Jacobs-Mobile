const sql = require('mssql');
const fs = require('fs');
const path = require('path');
const config = require('./config');

const FUEL_PHOTOS_DIR = path.join(__dirname, 'FUELPHOTOS');

async function restoreFuelData() {
    try {
        console.log('Connecting to database...');
        const pool = await sql.connect(config);

        console.log('Reading fuel photos directory...');
        const files = fs.readdirSync(FUEL_PHOTOS_DIR)
            .filter(file => file.endsWith('.jpg') || file.endsWith('.jpeg') || file.endsWith('.png'))
            .sort(); // Sort to process pump photos first

        console.log(`Found ${files.length} photo files to process...`);

        // Process each file individually and extract data from filename
        const fuelRecords = [];
        const processedFiles = new Set();

        for (const file of files) {
            try {
                // Skip if already processed (in case of duplicates)
                if (processedFiles.has(file)) continue;

                // Filename format: timestamp_user_lat_lng_duplicate_user_cellno_datetime_server_datetime_photo_type.ext
                // Example: 1760476203222_Ian_Strydom_-26_1193586_28_1620203_Ian_Strydom_0639132316_2025-10-14T21-10-03_2025-10-14T21-10-03_PUMP.jpg
                const parts = file.split('_');

                if (parts.length < 8) {
                    console.log(`⚠️ Skipping file ${file} - insufficient parts`);
                    continue;
                }

                // Extract components
                const timestamp = parts[0];
                let regUser = parts[1];
                let lat = null, lng = null;

                // Find latitude and longitude
                let latLngIndex = -1;
                for (let i = 0; i < parts.length; i++) {
                    if (parts[i] === '-26' && i + 1 < parts.length) {
                        latLngIndex = i;
                        lat = parts[i] + '.' + parts[i + 1];
                        if (i + 2 < parts.length && parts[i + 2] === '28') {
                            lng = parts[i + 2] + '.' + parts[i + 3];
                        }
                        break;
                    }
                }

                // Find cell number - usually before time_created
                let cellNo = null;
                for (let i = parts.length - 1; i >= 0; i--) {
                    // Look for cell number pattern (starts with digit, 10+ characters)
                    if (/^\d{10,}/.test(parts[i])) {
                        cellNo = parts[i];
                        break;
                    }
                }

                // Determine photo type
                const lastPart = parts[parts.length - 1];
                const photoType = lastPart.includes('PUMP') ? 'PUMP' : (lastPart.includes('REG') ? 'REG' : null);

                if (!cellNo || !photoType) {
                    console.log(`⚠️ Skipping file ${file} - missing cellNo or photoType`);
                    continue;
                }

                // Clean up user name (replace __ with space)
                regUser = regUser.replace(/__/g, ' ');

                // Check if we already have a record for this cellNo + user + timestamp combination
                let existingRecord = fuelRecords.find(r =>
                    r.cellNo === cellNo && r.regUser === regUser && Math.abs(r.timestamp - parseInt(timestamp)) < 30000 // 30 seconds tolerance
                );

                if (!existingRecord) {
                    existingRecord = {
                        timestamp: parseInt(timestamp),
                        regUser,
                        cellNo,
                        lat,
                        lng,
                        pumpPhoto: null,
                        regPhoto: null,
                        dateTime: new Date(parseInt(timestamp))
                    };
                    fuelRecords.push(existingRecord);
                }

                // Add the photo to the record
                const photoPath = path.join('FUELPHOTOS', file);
                if (photoType === 'PUMP') {
                    existingRecord.pumpPhoto = photoPath;
                } else if (photoType === 'REG') {
                    existingRecord.regPhoto = photoPath;
                }

                processedFiles.add(file);

            } catch (error) {
                console.error(`❌ Error parsing file ${file}:`, error.message);
            }
        }

        console.log(`Processed ${processedFiles.size} files into ${fuelRecords.length} potential fuel records`);

        // Process each fuel record
        let recordsProcessed = 0;
        let alreadyExists = 0;
        let errors = 0;

        for (const record of fuelRecords) {
            try {
                // Create location string for the record
                let location = null;
                if (record.lat && record.lng) {
                    location = `${record.lat},${record.lng}`;
                }

                // Insert new record
                const insertQuery = `
                    INSERT INTO MobilTNA.dbo.MobliFuel (
                        FleetNo, CellNo, RegUser, Location, PumpPhoto, RegPhoto, Time, Date
                    )
                    VALUES (
                        @fleetNo,
                        @cellNo,
                        @regUser,
                        @location,
                        @pumpPhoto,
                        @regPhoto,
                        @time,
                        @date
                    )`;

                await pool.request()
                    .input('fleetNo', sql.NVarChar, null)
                    .input('cellNo', sql.NVarChar, record.cellNo)
                    .input('regUser', sql.NVarChar, record.regUser)
                    .input('location', sql.NVarChar, location)
                    .input('pumpPhoto', sql.NVarChar, record.pumpPhoto)
                    .input('regPhoto', sql.NVarChar, record.regPhoto)
                    .input('time', sql.DateTime, record.dateTime)
                    .input('date', sql.Date, record.dateTime)
                    .query(insertQuery);

                recordsProcessed++;
                console.log(`✓ Restored record for ${record.cellNo} (${record.regUser}) - ${record.regPhoto ? 'with reg photo' : 'pump only'}`);

            } catch (error) {
                console.error(`❌ Error processing record for ${record.cellNo} (${record.regUser}):`, error.message);
                errors++;
            }
        }

        await pool.close();

        console.log('\n=== RESTORATION SUMMARY ===');
        console.log(`Total photo files: ${files.length}`);
        console.log(`Records processed: ${recordsProcessed}`);
        console.log(`Already existed: ${alreadyExists}`);
        console.log(`Errors: ${errors}`);

    } catch (error) {
        console.error('Error in restore process:', error);
    }
}

// Run if called directly
if (require.main === module) {
    restoreFuelData()
        .then(() => {
            console.log('Restore process completed');
            process.exit(0);
        })
        .catch((error) => {
            console.error('Restore failed:', error);
            process.exit(1);
        });
}

module.exports = restoreFuelData;
