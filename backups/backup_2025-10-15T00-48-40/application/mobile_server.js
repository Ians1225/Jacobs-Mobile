const express = require('express');
const sql = require('mssql');
const config = require('./config');
const https = require('https');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const app = express();
const PORT = 5888;

// Create FUELPHOTOS directory if it doesn't exist
const fuelPhotosDir = path.join(__dirname, 'FUELPHOTOS');
if (!fs.existsSync(fuelPhotosDir)) {
    fs.mkdirSync(fuelPhotosDir, { recursive: true });
}

// Initialize database tables
async function initializeTables() {
    try {
        console.log('Initializing database tables...');
        const pool = await sql.connect(config);

        // Create MobilTNA database if it doesn't exist
        await pool.request().query(`
            IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = 'MobilTNA')
            BEGIN
                CREATE DATABASE [MobilTNA];
                PRINT 'MobilTNA database created successfully';
            END
        `);

        // Create EXTTNA table if it doesn't exist
        await pool.request().query(`
            IF OBJECT_ID('MobilTNA.dbo.EXTTNA', 'U') IS NULL
            BEGIN
                CREATE TABLE MobilTNA.dbo.EXTTNA (
                    ID INT IDENTITY(1,1) PRIMARY KEY,
                    CellNo NVARCHAR(20) NOT NULL,
                    RegUser NVARCHAR(100) NOT NULL,
                    Action NVARCHAR(10) NOT NULL CHECK (Action IN ('in', 'out')),
                    Latitude DECIMAL(10,8) NULL,
                    Longitude DECIMAL(11,8) NULL,
                    Timestamp DATETIME NOT NULL DEFAULT GETDATE(),
                    FleetNo NVARCHAR(50),
                    TabletNo NVARCHAR(50),
                    EmpNo NVARCHAR(50),
                    AccessControlNo NVARCHAR(50),
                    CreatedAt DATETIME DEFAULT GETDATE()
                );
                CREATE INDEX IX_EXTTNA_CellNo ON MobilTNA.dbo.EXTTNA(CellNo);
                CREATE INDEX IX_EXTTNA_Timestamp ON MobilTNA.dbo.EXTTNA(Timestamp);
                PRINT 'EXTTNA table created successfully';
            END
        `);

        // Add missing columns to existing EXTTNA table
        await pool.request().query(`
            IF OBJECT_ID('MobilTNA.dbo.EXTTNA', 'U') IS NOT NULL
            BEGIN
                PRINT 'EXTTNA table columns already up to date';
            END
        `);

        // Create LastSeen table if it doesn't exist
        await pool.request().query(`
            IF OBJECT_ID('MobilTNA.dbo.LastSeen', 'U') IS NULL
            BEGIN
                CREATE TABLE MobilTNA.dbo.LastSeen (
                    ID INT IDENTITY(1,1) PRIMARY KEY,
                    CellNo NVARCHAR(20) NOT NULL,
                    UserName NVARCHAR(100) NOT NULL,
                    Latitude DECIMAL(10,8) NULL,
                    Longitude DECIMAL(11,8) NULL,
                    Timestamp DATETIME NOT NULL DEFAULT GETDATE()
                );
                CREATE INDEX IX_LastSeen_CellNo ON MobilTNA.dbo.LastSeen(CellNo);
                CREATE INDEX IX_LastSeen_Timestamp ON MobilTNA.dbo.LastSeen(Timestamp);
                PRINT 'LastSeen table created successfully';
            END
        `);

        // Create MobliFuel table if it doesn't exist - in MobilTNA database
        await pool.request().query(`
            IF OBJECT_ID('MobilTNA.dbo.MobliFuel', 'U') IS NULL
            BEGIN
                CREATE TABLE MobilTNA.dbo.MobliFuel (
                    ID INT IDENTITY(1,1) PRIMARY KEY,
                    FleetNo NVARCHAR(50),
                    CellNo NVARCHAR(20) NOT NULL,
                    RegUser NVARCHAR(100) NOT NULL,
                    EmployeeSurname NVARCHAR(100),
                    EmployeeCode NVARCHAR(50),
                    Time DATETIME NOT NULL DEFAULT GETDATE(),
                    Date DATE NOT NULL DEFAULT CAST(GETDATE() AS DATE),
                    Location NVARCHAR(255),
                    PumpPhoto NVARCHAR(500),
                    RegPhoto NVARCHAR(500),
                    CreatedAt DATETIME DEFAULT GETDATE(),
                    UpdatedAt DATETIME DEFAULT GETDATE()
                );
                CREATE INDEX IX_MobliFuel_CellNo ON MobilTNA.dbo.MobliFuel(CellNo);
                CREATE INDEX IX_MobliFuel_Date ON MobilTNA.dbo.MobliFuel(Date);
                CREATE INDEX IX_MobliFuel_Time ON MobilTNA.dbo.MobliFuel(Time);
                PRINT 'MobliFuel table created successfully in MobilTNA database';
            END
            ELSE
            BEGIN
                -- Add EmployeeSurname column if it doesn't exist
                IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('MobilTNA.dbo.MobliFuel') AND name = 'EmployeeSurname')
                BEGIN
                    ALTER TABLE MobilTNA.dbo.MobliFuel ADD EmployeeSurname NVARCHAR(100);
                    PRINT 'Added EmployeeSurname column to MobliFuel table';
                END

                -- Add EmployeeCode column if it doesn't exist
                IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('MobilTNA.dbo.MobliFuel') AND name = 'EmployeeCode')
                BEGIN
                    ALTER TABLE MobilTNA.dbo.MobliFuel ADD EmployeeCode NVARCHAR(50);
                    PRINT 'Added EmployeeCode column to MobliFuel table';
                END

                PRINT 'MobliFuel table already exists - columns updated as needed';
            END
        `);

        // Create FuelRegPhotos table if it doesn't exist (for registration photos) - in MobilTNA database
        await pool.request().query(`
            IF OBJECT_ID('MobilTNA.dbo.FuelRegPhotos', 'U') IS NULL
            BEGIN
                CREATE TABLE MobilTNA.dbo.FuelRegPhotos (
                    ID INT IDENTITY(1,1) PRIMARY KEY,
                    CellNo NVARCHAR(20) NOT NULL,
                    RegUser NVARCHAR(100) NOT NULL,
                    Time DATETIME NOT NULL DEFAULT GETDATE(),
                    Location NVARCHAR(255),
                    RegPhoto NVARCHAR(500) NOT NULL,
                    AssociatedFuelID INT NULL,
                    CreatedAt DATETIME DEFAULT GETDATE()
                );
                CREATE INDEX IX_FuelRegPhotos_CellNo ON MobilTNA.dbo.FuelRegPhotos(CellNo);
                CREATE INDEX IX_FuelRegPhotos_Time ON MobilTNA.dbo.FuelRegPhotos(Time);
                PRINT 'FuelRegPhotos table created successfully in MobilTNA database';
            END
        `);

        await pool.close();
        console.log('Database tables initialized successfully');
    } catch (error) {
        console.error('Error initializing database tables:', error);
    }
}

// Configure multer for fuel photo uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, fuelPhotosDir);
    },
    filename: function (req, file, cb) {
        // Generate filename: SQL_ID_Name_Location_User_cell_timeDate_created_on_server.extension
        const sqlId = Date.now(); // Use timestamp as ID for now
        const cellNo = req.body.cellNo || 'unknown';
        const regUser = (req.body.regUser || 'unknown').replace(/[^a-zA-Z0-9]/g, '_');
        const location = req.body.latitude && req.body.longitude ?
            `${req.body.latitude}_${req.body.longitude}`.replace(/[.,]/g, '_') : 'unknown';
        const timeDate = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
        const createdOnServer = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
        const extension = path.extname(file.originalname) || '.jpg';

        // Determine photo type from fieldname (regPhoto or pumpPhoto)
        const photoType = file.fieldname === 'regPhoto' ? 'REG' : 'PUMP';

        const filename = `${sqlId}_${regUser}_${location}_${regUser}_${cellNo}_${timeDate}_${createdOnServer}_${photoType}${extension}`;
        cb(null, filename);
    }
});

const upload = multer({ storage: storage });

// Middleware
app.use(express.static('public'));
app.set('view engine', 'ejs');

// Security middleware
app.use((req, res, next) => {
  // Remove any potential XSS in query parameters
  for (const key in req.query) {
    if (typeof req.query[key] === 'string') {
      req.query[key] = req.query[key].replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
    }
  }
  next();
});

// Input validation middleware
const validateInput = (req, res, next) => {
  // Basic input sanitization
  const sanitizeString = (str) => {
    if (typeof str !== 'string') return str;
    return str.trim().replace(/[<>'"&]/g, '').substring(0, 255); // Limit length and remove dangerous chars
  };

  // Sanitize body fields
  if (req.body) {
    for (const key in req.body) {
      if (typeof req.body[key] === 'string') {
        req.body[key] = sanitizeString(req.body[key]);
      }
    }
  }

  next();
};

// Mobile registration page
app.get('/mobile', (req, res) => {
  res.render('mobile', {
    title: 'Mobile SIM Registration'
  });
});

// Also serve on root for backward compatibility
app.get('/', (req, res) => {
  res.redirect('/mobile');
});

// API endpoint for mobile SIM registration lookup
app.post('/api/mobile/lookup', express.json(), validateInput, async (req, res) => {
  try {
    const { phoneNumber, latitude, longitude } = req.body;
    console.log(`🔍 Mobile lookup request: ${phoneNumber}, lat: ${latitude}, lng: ${longitude}`);

    if (!phoneNumber || phoneNumber.trim().length < 1) {
      console.log('❌ Phone number missing');
      return res.status(400).json({ found: false, message: 'Phone number is required' });
    }

    const pool = await sql.connect(config);

    // Only check if phone is already assigned as tablet - NO auto-assignment
    const tabletCheck = await pool.request()
      .input('phoneNumber', sql.NVarChar, phoneNumber.trim())
      .query(`
        SELECT ID, [Name], [Surname], [Employee Code], [Department]
        FROM EMPLIST.dbo.EMPLIST
        WHERE [Tablet NO] = @phoneNumber
      `);

    if (tabletCheck.recordset.length > 0) {
      // Phone is already assigned as tablet - update last seen and proceed
      const employee = tabletCheck.recordset[0];

      // Insert last seen record
      await pool.request()
        .input('cellNo', sql.NVarChar, phoneNumber.trim())
        .input('userName', sql.NVarChar, employee.Name + ' ' + (employee.Surname || ''))
        .input('latitude', sql.Decimal(10, 8), latitude || null)
        .input('longitude', sql.Decimal(11, 8), longitude || null)
        .query('INSERT INTO MobilTNA.dbo.LastSeen (CellNo, UserName, Latitude, Longitude) VALUES (@cellNo, @userName, @latitude, @longitude)');

      await pool.close();

      res.json({
        found: true,
        employee: {
          id: employee.ID,
          name: employee.Name,
          surname: employee.Surname,
          code: employee['Employee Code'],
          fullName: `${employee.Name} ${employee.Surname || ''}`.trim(),
          department: employee.Department
        },
        message: 'Employee found with this tablet number'
      });
      return;
    }

    // Phone not found anywhere
    await pool.close();

    res.json({
      found: false,
      message: 'Phone not recognized. Please contact admin for registration.'
    });

  } catch (err) {
    console.error('Mobile lookup error:', err);
    res.status(500).json({ found: false, message: 'Lookup failed: ' + err.message });
  }
});

// TNA (Time & Attendance) page
app.get('/mobile/tna', (req, res) => {
  res.render('tna', {
    title: 'Time & Attendance'
  });
});

// Also support /tna for backward compatibility
app.get('/tna', (req, res) => {
  res.redirect('/mobile/tna');
});

// Fuel photo capture page
app.get('/mobile/fuel', (req, res) => {
  res.render('fuel', {
    title: 'Fuel Photo Capture'
  });
});

// Also support /fuel for backward compatibility
app.get('/fuel', (req, res) => {
  res.redirect('/mobile/fuel');
});

// API endpoint for TNA (Time & Attendance)
app.post('/api/mobile/tna', express.json(), validateInput, async (req, res) => {
  try {
    const { cellNo, regUser, action, latitude, longitude, timestamp } = req.body;

    if (!cellNo || !regUser || !action) {
      return res.status(400).json({ error: 'Cell number, registered user, and action are required' });
    }

    if (!['in', 'out'].includes(action.toLowerCase())) {
      return res.status(400).json({ error: 'Action must be "in" or "out"' });
    }

    const pool = await sql.connect(config);

    // Get employee data from EMPLIST
    const empResult = await pool.request()
      .input('cellNo', sql.NVarChar, cellNo)
      .query('SELECT [Fleet Code], [Employee Code], [Access Control Number] FROM EMPLIST.dbo.EMPLIST WHERE [Tablet NO] = @cellNo');

    const fleetNo = empResult.recordset.length > 0 ? empResult.recordset[0]['Fleet Code'] : null;
    const empNo = empResult.recordset.length > 0 ? empResult.recordset[0]['Employee Code'] : null;
    const accessControlNo = empResult.recordset.length > 0 ? empResult.recordset[0]['Access Control Number'] : null;

    // Insert TNA record
    const result = await pool.request()
      .input('cellNo', sql.NVarChar, cellNo)
      .input('regUser', sql.NVarChar, regUser)
      .input('action', sql.NVarChar, action.toLowerCase())
      .input('latitude', sql.Decimal(10, 8), latitude || null)
      .input('longitude', sql.Decimal(11, 8), longitude || null)
      .input('fleetNo', sql.NVarChar, fleetNo)
      .input('tabletNo', sql.NVarChar, cellNo)
      .input('empNo', sql.NVarChar, empNo)
      .input('accessControlNo', sql.NVarChar, accessControlNo)
      .query(`
        INSERT INTO MobilTNA.dbo.EXTTNA (CellNo, RegUser, Action, Latitude, Longitude, Timestamp, FleetNo, TabletNo, EmpNo, AccessControlNo)
        VALUES (@cellNo, @regUser, @action, @latitude, @longitude, DATEADD(hour, 2, GETDATE()), @fleetNo, @tabletNo, @empNo, @accessControlNo)
      `);

    await pool.close();

    res.json({
      success: true,
      message: `Clock ${action.toUpperCase()} recorded successfully`
    });

  } catch (err) {
    console.error('TNA error:', err);
    res.status(500).json({ error: 'TNA recording failed: ' + err.message });
  }
});

// API endpoint for fuel photo capture
app.post('/api/mobile/fuel', upload.fields([{ name: 'regPhoto', maxCount: 1 }, { name: 'pumpPhoto', maxCount: 1 }]), validateInput, async (req, res) => {
  try {
    const { cellNo, regUser, fleetNo, latitude, longitude } = req.body;
    const regPhotoPath = req.files && req.files.regPhoto ? req.files.regPhoto[0].path : null;
    const pumpPhotoPath = req.files && req.files.pumpPhoto ? req.files.pumpPhoto[0].path : null;

    if (!cellNo || !regUser) {
      return res.status(400).json({ error: 'Cell number and registered user are required' });
    }

    // Get employee surname and employee code from EMPLIST based on cellNo (tablet number)
    let employeeSurname = null;
    let employeeCode = null;

    try {
      // Lookup employee details from EMPLIST table using tablet number (CellNo matches Tablet NO)
      const empResult = await sql.connect(config).request()
        .input('cellNo', sql.NVarChar, cellNo)
        .query('SELECT [Surname], [Employee Code] FROM EMPLIST.dbo.EMPLIST WHERE [Tablet NO] = @cellNo');

      if (empResult.recordset.length > 0) {
        employeeSurname = empResult.recordset[0]['Surname'];
        employeeCode = empResult.recordset[0]['Employee Code'];
      }
    } catch (empError) {
      console.log('Warning: Could not fetch employee details, continuing without:', empError.message);
    }

    const pool = await sql.connect(config);

    if (pumpPhotoPath) {
      // Save pump photo to MobliFuel table in MobilTNA database
      const result = await pool.request()
        .input('fleetNo', sql.NVarChar, fleetNo || null)
        .input('cellNo', sql.NVarChar, cellNo)
        .input('regUser', sql.NVarChar, regUser)
        .input('employeeSurname', sql.NVarChar, employeeSurname || null)
        .input('employeeCode', sql.NVarChar, employeeCode || null)
        .input('latitude', sql.Decimal(10, 8), latitude || null)
        .input('longitude', sql.Decimal(11, 8), longitude || null)
        .input('pumpPhoto', sql.NVarChar, path.relative(__dirname, pumpPhotoPath))
        .query(`
          INSERT INTO MobilTNA.dbo.MobliFuel (FleetNo, CellNo, RegUser, EmployeeSurname, EmployeeCode, Location, PumpPhoto)
          VALUES (@fleetNo, @cellNo, @regUser, @employeeSurname, @employeeCode,
                  CASE WHEN @latitude IS NOT NULL AND @longitude IS NOT NULL
                       THEN CAST(@latitude AS NVARCHAR) + ',' + CAST(@longitude AS NVARCHAR)
                       ELSE NULL END,
                  @pumpPhoto)
        `);

      const insertedResult = await pool.request()
        .input('cellNo', sql.NVarChar, cellNo)
        .input('regUser', sql.NVarChar, regUser)
        .query('SELECT TOP 1 ID FROM MobilTNA.dbo.MobliFuel WHERE CellNo = @cellNo AND RegUser = @regUser ORDER BY ID DESC');

      const fuelRecordId = insertedResult.recordset[0].ID;

      await pool.close();

      res.json({
        success: true,
        message: 'Pump photo saved successfully',
        pumpPhotoPath: path.relative(__dirname, pumpPhotoPath),
        fuelRecordId: fuelRecordId
      });

    } else if (regPhotoPath) {
      // Find the most recent incomplete fuel record (has pump photo but no reg photo) within 10 minutes
      const recentFuelRecord = await pool.request()
        .input('cellNo', sql.NVarChar, cellNo)
        .input('regUser', sql.NVarChar, regUser)
        .query(`
          SELECT TOP 1 ID
          FROM MobilTNA.dbo.MobliFuel
          WHERE CellNo = @cellNo AND RegUser = @regUser
          AND PumpPhoto IS NOT NULL AND RegPhoto IS NULL
          AND Time >= DATEADD(MINUTE, -10, GETDATE())
          ORDER BY Time DESC
        `);

      if (recentFuelRecord.recordset.length > 0) {
        // Update existing record with reg photo
        const fuelRecordId = recentFuelRecord.recordset[0].ID;

        await pool.request()
          .input('fuelRecordId', sql.Int, fuelRecordId)
          .input('regPhoto', sql.NVarChar, path.relative(__dirname, regPhotoPath))
          .query(`
            UPDATE MobilTNA.dbo.MobliFuel
            SET RegPhoto = @regPhoto, UpdatedAt = GETDATE()
            WHERE ID = @fuelRecordId
          `);

        await pool.close();

        res.json({
          success: true,
          message: 'Registration photo saved and paired with pump photo',
          regPhotoPath: path.relative(__dirname, regPhotoPath),
          pairedWithPump: true,
          fuelRecordId: fuelRecordId
        });
      } else {
        // No recent pump photo found - create new record with just reg photo
        const result = await pool.request()
          .input('cellNo', sql.NVarChar, cellNo)
          .input('regUser', sql.NVarChar, regUser)
          .input('employeeSurname', sql.NVarChar, employeeSurname || null)
          .input('employeeCode', sql.NVarChar, employeeCode || null)
          .input('latitude', sql.Decimal(10, 8), latitude || null)
          .input('longitude', sql.Decimal(11, 8), longitude || null)
          .input('regPhoto', sql.NVarChar, path.relative(__dirname, regPhotoPath))
          .query(`
            INSERT INTO MobilTNA.dbo.MobliFuel (CellNo, RegUser, EmployeeSurname, EmployeeCode, Location, RegPhoto)
            VALUES (@cellNo, @regUser, @employeeSurname, @employeeCode,
                    CASE WHEN @latitude IS NOT NULL AND @longitude IS NOT NULL
                         THEN CAST(@latitude AS NVARCHAR) + ',' + CAST(@longitude AS NVARCHAR)
                         ELSE NULL END,
                    @regPhoto)
          `);

        const insertedResult = await pool.request()
          .input('cellNo', sql.NVarChar, cellNo)
          .input('regUser', sql.NVarChar, regUser)
          .query('SELECT TOP 1 ID FROM MobilTNA.dbo.MobliFuel WHERE CellNo = @cellNo AND RegUser = @regUser ORDER BY ID DESC');

        const fuelRecordId = insertedResult.recordset[0].ID;

        await pool.close();

        res.json({
          success: true,
          message: 'Registration photo saved (no recent pump photo found)',
          regPhotoPath: path.relative(__dirname, regPhotoPath),
          pairedWithPump: false,
          fuelRecordId: fuelRecordId
        });
      }

    } else {
      await pool.close();
      return res.status(400).json({ error: 'Either pump photo or registration photo is required' });
    }

  } catch (err) {
    console.error('Fuel save error:', err);
    // Clean up uploaded files if database insert failed
    if (req.files) {
      if (req.files.regPhoto && fs.existsSync(req.files.regPhoto[0].path)) {
        fs.unlinkSync(req.files.regPhoto[0].path);
      }
      if (req.files.pumpPhoto && fs.existsSync(req.files.pumpPhoto[0].path)) {
        fs.unlinkSync(req.files.pumpPhoto[0].path);
      }
    }
    res.status(500).json({ error: 'Fuel record save failed: ' + err.message });
  }
});

// Import endpoint for FuelRegPhotos (registration photos without match)
app.post('/api/mobile/import-fuelregphotos', upload.single('photo'), validateInput, async (req, res) => {
  try {
    const { cellNo, regUser, fleetNo, latitude, longitude } = req.body;
    const regPhotoPath = req.file.path;

    if (!cellNo || !regUser || !regPhotoPath) {
      return res.status(400).json({ error: 'Cell number, registered user, and photo are required' });
    }

    const pool = await sql.connect(config);

    await pool.request()
      .input('cellNo', sql.NVarChar, cellNo)
      .input('regUser', sql.NVarChar, regUser)
      .input('fleetNo', sql.NVarChar, fleetNo || null)
      .input('latitude', sql.Decimal(10, 8), latitude || null)
      .input('longitude', sql.Decimal(11, 8), longitude || null)
      .input('regPhoto', sql.NVarChar, path.relative(__dirname, regPhotoPath))
      .query(`
        INSERT INTO MobilTNA.dbo.FuelRegPhotos (CellNo, RegUser, FleetNo, Location, RegPhoto)
        VALUES (@cellNo, @regUser, @fleetNo,
                CASE WHEN @latitude IS NOT NULL AND @longitude IS NOT NULL
                     THEN CAST(@latitude AS NVARCHAR) + ',' + CAST(@longitude AS NVARCHAR)
                     ELSE NULL END,
                @regPhoto)
      `);

    const insertedResult = await pool.request()
      .input('cellNo', sql.NVarChar, cellNo)
      .input('regUser', sql.NVarChar, regUser)
      .query('SELECT TOP 1 ID FROM MobilTNA.dbo.FuelRegPhotos WHERE CellNo = @cellNo AND RegUser = @regUser ORDER BY ID DESC');

    const fuelRegId = insertedResult.recordset[0].ID;

    await pool.close();

    res.json({
      success: true,
      message: 'Registration photo saved in FuelRegPhotos table',
      regPhotoPath: path.relative(__dirname, regPhotoPath),
      fuelRegId: fuelRegId
    });

  } catch (err) {
    console.error('FuelRegPhotos save error:', err);
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: 'FuelRegPhotos record save failed: ' + err.message });
  }
});

// Initialize tables and start server
async function startServer() {
  await initializeTables();

  // Use HTTPS with valid SSL certificate
  const useHTTP = false;

  if (useHTTP) {
    console.log('Running in development mode - using HTTP for localhost');
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`MOBILE REGISTRATION SERVER running on http://0.0.0.0:${PORT}`);
      console.log(`Local access: http://localhost:${PORT}`);
      console.log(`Network access: http://[YOUR_IP]:${PORT}`);
      console.log('⚠️  Development mode: PWA features limited on HTTP');
      console.log('For full PWA support, deploy with HTTPS and valid certificate');
      console.log('Press Ctrl+C to stop the server');
    });
  } else {
    // Production mode - use valid SSL certificate
    try {
      const pfxPath = path.join(__dirname, 'SSL CERT', 'transuite.jacobstransport.co.za.pfx');
      const pfxPassword = 'TraCrtPwd4456!@#8897';

      console.log('=== SSL CERTIFICATE LOADING ===');
      console.log('Looking for PFX certificate at:', pfxPath);
      console.log('Certificate directory exists:', fs.existsSync(path.join(__dirname, 'SSL CERT')));
      console.log('PFX file exists:', fs.existsSync(pfxPath));

      if (fs.existsSync(pfxPath)) {
        console.log('Loading PFX certificate...');
        const pfxBuffer = fs.readFileSync(pfxPath);
        console.log('PFX file size:', pfxBuffer.length, 'bytes');

        const httpsOptions = {
          pfx: pfxBuffer,
          passphrase: pfxPassword
        };

        console.log('Creating HTTPS server...');
        const server = https.createServer(httpsOptions, app);

        server.listen(PORT, '0.0.0.0', (err) => {
          if (err) {
            console.error('Server listen error:', err);
            throw err;
          }
          console.log(`MOBILE REGISTRATION SERVER running on https://0.0.0.0:${PORT}`);
          console.log(`Network accessible at: https://transuite.jacobstransport.co.za:${PORT}`);
          console.log('✅ Using valid SSL certificate - PWA install should work properly');
          console.log('Press Ctrl+C to stop the server');
        });

        server.on('error', (err) => {
          console.error('HTTPS Server error:', err);
          throw err;
        });

      } else {
        console.error('PFX certificate file not found at:', pfxPath);
        console.log('Available files in SSL CERT directory:', fs.readdirSync(path.join(__dirname, 'SSL CERT')));
        throw new Error('PFX certificate not found');
      }
    } catch (error) {
      console.log('Valid SSL certificate not available, trying self-signed certificates...');
      try {
        const httpsOptions = {
          key: fs.readFileSync(path.join(__dirname, 'key.pem')),
          cert: fs.readFileSync(path.join(__dirname, 'cert.pem'))
        };

        https.createServer(httpsOptions, app).listen(PORT, '0.0.0.0', () => {
          console.log(`MOBILE REGISTRATION SERVER running on https://0.0.0.0:${PORT}`);
          console.log(`Network accessible at: https://[YOUR_IP]:${PORT}`);
          console.log('⚠️  WARNING: Using self-signed certificate - browsers will show security warning');
          console.log('For PWA install to work, you may need to access via HTTP or accept the certificate');
          console.log('Press Ctrl+C to stop the server');
        });
      } catch (error2) {
        console.log('HTTPS certificates not found, starting HTTP server instead...');
        app.listen(PORT, '0.0.0.0', () => {
          console.log(`MOBILE REGISTRATION SERVER running on http://0.0.0.0:${PORT}`);
          console.log(`Network accessible at: http://[YOUR_IP]:${PORT}`);
          console.log('⚠️  WARNING: Running on HTTP - PWA features may be limited');
          console.log('Press Ctrl+C to stop the server');
        });
      }
    }
  }
}

startServer().catch(console.error);
