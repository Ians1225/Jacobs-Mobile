const express = require('express');
const sql = require('mssql');
const config = require('./config');
const multer = require('multer');
const fs = require('fs');
const Papa = require('papaparse');
const session = require('express-session');
const path = require('path');
const WebSocket = require('ws');

const app = express();
const PORT = 5889;

// Session middleware
app.use(session({
  secret: 'tms-mobli-secret-key-2024',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // Set to true in production with HTTPS
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Authentication middleware
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }
  return res.status(403).json({ error: 'Admin access required' });
}

// Middleware
app.use(express.static('public'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.set('view engine', 'ejs');

// Security middleware
app.use((req, res, next) => {
  // Remove any potential XSS in query parameters
  for (const key in req.query) {
    if (typeof req.query[key] === 'string') {
      req.query[key] = req.query[key].replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
    }
  }

  // Set less restrictive CSP for external resources (fonts, styles)
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "script-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'"
  ].join('; '));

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

// File upload configuration
const upload = multer({ dest: 'uploads/' });

// Authentication middleware - now redirects to API-style login
const requireAuth = (req, res, next) => {
  if (!req.session.isAdmin) {
    return res.redirect('/admin/login');
  }
  next();
};

// Admin login page - redirects since we use modal now
app.get('/admin/login', (req, res) => {
  res.redirect('/');
});

// API endpoints for authentication (improved system)
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;

  // Hardcoded admin credentials
  const ADMIN_USERNAME = 'ians';
  const ADMIN_PASSWORD = 'helpme12';

  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    req.session.isAdmin = true;
    req.session.adminUsername = username;
    res.json({ success: true, message: 'Login successful' });
  } else {
    res.status(401).json({ success: false, message: 'Invalid credentials' });
  }
});

app.post('/api/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, message: 'Logout failed' });
    }
    res.json({ success: true, message: 'Logout successful' });
  });
});

app.get('/api/login-status', (req, res) => {
  const isLoggedIn = req.session && req.session.isAdmin;
  res.json({
    isAdmin: isLoggedIn || false,
    adminUsername: isLoggedIn ? req.session.adminUsername : null
  });
});

// Keep legacy admin logout for backward compatibility
app.post('/admin/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) console.error('Session destroy error:', err);
    res.redirect('/');
  });
});

// Route to display employee data
app.get('/', async (req, res) => {
  try {
    const isAdmin = req.session && req.session.admin;

    // Connect to default database
    const pool = await sql.connect(config);

    // Get all employees
    const result = await pool.request().query(`
      SELECT
        ID,
        [Name],
        [Surname],
        [Employee Code],
        [Office Privite Cell No],
        [Cell Phone],
        [Tablet NO],
        [Employment status]
      FROM EMPLIST.dbo.EMPLIST
      ORDER BY [Name]
    `);

    // Get summary statistics
    const statsResult = await pool.request().query(`
      SELECT
        COUNT(*) as total_employees,
        SUM(CASE WHEN [Employment status] = 'Employed' THEN 1 ELSE 0 END) as active_employees,
        COUNT(DISTINCT Department) as departments,
        COUNT(DISTINCT Company) as companies
      FROM EMPLIST.dbo.EMPLIST
    `);

    await pool.close();

    res.render('index', {
      employees: result.recordset,
      stats: statsResult.recordset[0],
      isAdmin: isAdmin
    });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).send('Database connection error: ' + err.message);
  }
});

// SIM cards page
app.get('/simcards', async (req, res) => {
  try {
    console.log('Connecting to database...');
    const pool = await sql.connect(config);
    console.log('Connected to database');

    // Get SIM cards with activation status - each SIM card appears only once
    const result = await pool.request().query(`
      SELECT
        s.ID,
        s.SIMCardNumber,
        s.PhoneNumber,
        s.EmployeeID,
        s.EmployeeName,
        s.EmployeeSurname,
        s.EmployeeCode,
        s.NetworkProvider,
        s.Status,
        s.PlanType,
        s.MonthlyCost,
        s.ActivationDate,
        s.Department,
        s.adminEmail,
        CASE WHEN lastseen.CellNo IS NOT NULL THEN 'Activated' ELSE 'Not Activated' END as ActivationStatus,
        lastseen.LastSeenTimestamp
      FROM SimCards.dbo.SimCards s
      LEFT JOIN (
        SELECT DISTINCT CellNo, MAX(Timestamp) as LastSeenTimestamp
        FROM MobilTNA.dbo.LastSeen
        GROUP BY CellNo
      ) lastseen ON s.PhoneNumber = lastseen.CellNo
      ORDER BY s.ID
    `);
    console.log('Retrieved', result.recordset.length, 'SIM cards');

    // Get summary statistics
    const statsResult = await pool.request().query(`
      SELECT
        COUNT(*) as total_simcards,
        SUM(CASE WHEN Status = 'Active' THEN 1 ELSE 0 END) as active_simcards,
        COUNT(DISTINCT NetworkProvider) as providers,
        COUNT(DISTINCT EmployeeID) as linked_employees
      FROM SimCards.dbo.SimCards
    `);
    console.log('Statistics:', statsResult.recordset[0]);

    await pool.close();

    res.render('simcards', {
      simcards: result.recordset,
      stats: statsResult.recordset[0]
    });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).send('Database connection error: ' + err.message);
  }
});

// TNA logins page
app.get('/tna', async (req, res) => {
  try {
    console.log('Connecting to database for TNA...');
    const pool = await sql.connect(config);
    console.log('Connected to database');

    // Get TNA logins from MobilTNA database
    const result = await pool.request().query(`
      SELECT
        ID,
        CellNo,
        RegUser,
        Action,
        Latitude,
        Longitude,
        Timestamp,
        CreatedAt
      FROM MobilTNA.dbo.EXTTNA
      ORDER BY Timestamp DESC
    `);
    console.log('Retrieved', result.recordset.length, 'TNA records');

    // Get summary statistics
    const statsResult = await pool.request().query(`
      SELECT
        COUNT(*) as total_logins,
        SUM(CASE WHEN Action = 'in' THEN 1 ELSE 0 END) as clock_ins,
        SUM(CASE WHEN Action = 'out' THEN 1 ELSE 0 END) as clock_outs,
        COUNT(DISTINCT CellNo) as unique_users,
        COUNT(DISTINCT CONVERT(date, Timestamp)) as active_days
      FROM MobilTNA.dbo.EXTTNA
    `);
    console.log('TNA Statistics:', statsResult.recordset[0]);

    await pool.close();

    res.render('tna_logins', {
      tna_records: result.recordset,
      stats: statsResult.recordset[0]
    });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).send('Database connection error: ' + err.message);
  }
});

// Fuel photos page
app.get('/fuel', async (req, res) => {
  try {
    console.log('Connecting to database for fuel photos...');
    const pool = await sql.connect(config);
    console.log('Connected to database');

    // Get fuel photos from MobilTNA database with employee lookup
    const result = await pool.request().query(`
      SELECT
        mf.ID,
        mf.CellNo,
        mf.RegUser,
        mf.EmployeeSurname,
        mf.EmployeeCode,
        mf.FleetNo,
        mf.PumpPhoto,
        mf.RegPhoto,
        mf.Location,
        mf.Time,
        mf.CreatedAt,
        COALESCE(mf.EmployeeSurname, empl.[Surname]) as DisplayEmployeeSurname,
        COALESCE(mf.EmployeeCode, empl.[Employee Code]) as DisplayEmployeeCode
      FROM MobilTNA.dbo.MobliFuel mf
      LEFT JOIN EMPLIST.dbo.EMPLIST empl ON mf.CellNo = empl.[Tablet NO]
      ORDER BY mf.Time DESC
    `);
    console.log('Retrieved', result.recordset.length, 'fuel records');

    // Get summary statistics
    const statsResult = await pool.request().query(`
      SELECT
        COUNT(*) as total_photos,
        COUNT(DISTINCT CellNo) as unique_users,
        COUNT(DISTINCT CONVERT(date, Time)) as active_days,
        SUM(CASE WHEN PumpPhoto IS NOT NULL THEN 1 ELSE 0 END) as pump_photos,
        SUM(CASE WHEN RegPhoto IS NOT NULL THEN 1 ELSE 0 END) as reg_photos
      FROM MobilTNA.dbo.MobliFuel
    `);
    console.log('Fuel Statistics:', statsResult.recordset[0]);

    await pool.close();

    // Check if user is admin
    const isAdminLoggedIn = req.session && req.session.isAdmin;

    res.render('fuel_photos', {
      fuel_records: result.recordset,
      stats: statsResult.recordset[0],
      isAdminLoggedIn: isAdminLoggedIn
    });
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).send('Database connection error: ' + err.message);
  }
});

// API endpoint for employee details
app.get('/api/employee/:id', async (req, res) => {
  try {
    const pool = await sql.connect(config);

    const result = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('SELECT * FROM EMPLIST.dbo.EMPLIST WHERE ID = @id');

    await pool.close();

    if (result.recordset.length > 0) {
      res.json(result.recordset[0]);
    } else {
      res.status(404).json({ error: 'Employee not found' });
    }
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// API endpoint for SIM card details
app.get('/api/simcard/:id', async (req, res) => {
  try {
    const pool = await sql.connect(config);

    const result = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('SELECT * FROM SimCards.dbo.SimCards WHERE ID = @id');

    await pool.close();

    if (result.recordset.length > 0) {
      res.json(result.recordset[0]);
    } else {
      res.status(404).json({ error: 'SIM card not found' });
    }
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// API endpoint to get all employees for dropdown
app.get('/api/employees', async (req, res) => {
  try {
    const pool = await sql.connect(config);

    const result = await pool.request().query(`
      SELECT ID, [Name], [Surname], [Employee Code]
      FROM EMPLIST.dbo.EMPLIST
      ORDER BY [Name], [Surname]
    `);

    await pool.close();

    res.json(result.recordset);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// API endpoint to search employees by name (starts with)
app.get('/api/employees/search', async (req, res) => {
  try {
    const { q, limit = 10 } = req.query;

    if (!q || q.trim().length < 1) {
      return res.json([]);
    }

    const pool = await sql.connect(config);

    // Search for employees whose name starts with the query
    const result = await pool.request()
      .input('searchTerm', sql.NVarChar, q.trim() + '%')
      .input('limit', sql.Int, parseInt(limit))
      .query(`
        SELECT TOP (@limit) ID, [Name], [Surname], [Employee Code]
        FROM EMPLIST.dbo.EMPLIST
        WHERE [Name] LIKE @searchTerm OR [Surname] LIKE @searchTerm
        ORDER BY [Name], [Surname]
      `);

    await pool.close();

    res.json(result.recordset);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: err.message });
  }
});

// API endpoint to assign SIM card to employee
app.post('/api/assign-simcard', express.json(), validateInput, async (req, res) => {
  try {
    const { simCardId, employeeId } = req.body;

    if (!simCardId) {
      return res.status(400).json({ error: 'SIM card ID is required' });
    }

    // Connect to default database and use fully qualified names
    const pool = await sql.connect(config);

    // Get SIM card details from SimCards database
    const simResult = await pool.request()
      .input('id', sql.Int, simCardId)
      .query('SELECT PhoneNumber, EmployeeID FROM SimCards.dbo.SimCards WHERE ID = @id');

    if (simResult.recordset.length === 0) {
      await pool.close();
      return res.status(404).json({ error: 'SIM card not found' });
    }

    const simCard = simResult.recordset[0];
    const phoneNumber = simCard.PhoneNumber;
    const oldEmployeeId = simCard.EmployeeID;

    console.log('Assignment debug:', {
      simCardId,
      employeeId,
      oldEmployeeId,
      oldEmployeeIdType: typeof oldEmployeeId,
      isNull: oldEmployeeId === null,
      isUndefined: oldEmployeeId === undefined,
      isEmptyString: oldEmployeeId === '',
      parsed: parseInt(oldEmployeeId),
      isNaN: isNaN(parseInt(oldEmployeeId))
    });

    if (employeeId) {
      // Assign to new employee
      // Get employee details from EMPLIST database
      const empResult = await pool.request()
        .input('id', sql.Int, employeeId)
        .query('SELECT [Name], [Surname], [Employee Code] FROM EMPLIST.dbo.EMPLIST WHERE ID = @id');

      if (empResult.recordset.length === 0) {
        await pool.close();
        return res.status(404).json({ error: 'Employee not found' });
      }

      const employee = empResult.recordset[0];

      // If SIM card was assigned to another employee, remove it
      // Only try to remove if oldEmployeeId is a valid numeric ID
      if (oldEmployeeId && oldEmployeeId !== employeeId) {
        const oldIdParsed = parseInt(oldEmployeeId);
        if (!isNaN(oldIdParsed) && oldIdParsed > 0) {
          // Remove old assignment using parameterized query
          await pool.request()
            .input('oldEmployeeId', sql.Int, oldIdParsed)
            .query('UPDATE EMPLIST.dbo.EMPLIST SET [Tablet NO] = NULL WHERE ID = @oldEmployeeId');
        }
        // If oldEmployeeId is not numeric, we can't remove the old assignment
        // but we can still proceed with the new assignment
      }

      // Update SIM card with new employee in SimCards database using parameterized query
      await pool.request()
        .input('employeeId', sql.Int, employeeId)
        .input('employeeName', sql.NVarChar, employee['Name'])
        .input('employeeSurname', sql.NVarChar, employee['Surname'])
        .input('employeeCode', sql.NVarChar, employee['Employee Code'])
        .input('simCardId', sql.Int, simCardId)
        .query(`
          UPDATE SimCards.dbo.SimCards
          SET EmployeeID = @employeeId,
              EmployeeName = @employeeName,
              EmployeeSurname = @employeeSurname,
              EmployeeCode = @employeeCode,
              ModifiedBy = 'Web Assignment',
              ModifiedDate = GETDATE()
          WHERE ID = @simCardId
        `);

      // Update employee's tablet number in EMPLIST database using parameterized query
      await pool.request()
        .input('phoneNumber', sql.NVarChar, phoneNumber)
        .input('employeeId', sql.Int, employeeId)
        .query('UPDATE EMPLIST.dbo.EMPLIST SET [Tablet NO] = @phoneNumber WHERE ID = @employeeId');

    } else {
      // Unassign from employee - ALWAYS clear tablet number if SIM card was assigned
      console.log('Unassigning SIM card, oldEmployeeId:', oldEmployeeId, 'type:', typeof oldEmployeeId);

      if (oldEmployeeId !== null && oldEmployeeId !== undefined && oldEmployeeId !== '') {
        const oldIdParsed = parseInt(oldEmployeeId);
        console.log('Parsed oldEmployeeId:', oldIdParsed, 'isNaN:', isNaN(oldIdParsed));

        if (!isNaN(oldIdParsed) && oldIdParsed > 0) {
          console.log('Clearing tablet number for employee ID:', oldIdParsed);
          // Remove tablet number from old employee in EMPLIST database using parameterized query
          await pool.request()
            .input('oldEmployeeId', sql.Int, oldIdParsed)
            .query('UPDATE EMPLIST.dbo.EMPLIST SET [Tablet NO] = NULL WHERE ID = @oldEmployeeId');

          console.log('Tablet number cleared for employee ID:', oldIdParsed);
        } else {
          console.log('Invalid oldEmployeeId, cannot clear tablet number');
        }
      } else {
        console.log('No oldEmployeeId to clear');
      }

      // Clear SIM card assignment in SimCards database
      console.log('Clearing SIM card assignment for SIM card ID:', simCardId);
      await pool.request()
        .input('id', sql.Int, simCardId)
        .query(`
          UPDATE SimCards.dbo.SimCards
          SET EmployeeID = NULL,
              EmployeeName = '',
              EmployeeSurname = '',
              EmployeeCode = '',
              ModifiedBy = 'Web Unassignment',
              ModifiedDate = GETDATE()
          WHERE ID = @id
        `);

      console.log('SIM card unassignment completed');
    }

    await pool.close();

    res.json({
      success: true,
      message: employeeId ? 'SIM card assigned successfully' : 'SIM card unassigned successfully'
    });

  } catch (err) {
    console.error('Assignment error:', err);
    res.status(500).json({ error: 'Assignment failed: ' + err.message });
  }
});

// Export endpoint - exports all employee data to CSV
app.get('/export', async (req, res) => {
  try {
    const pool = await sql.connect({
      ...config,
      database: 'EMPLIST'
    });

    const result = await pool.request().query('SELECT * FROM EMPLIST ORDER BY ID');
    await pool.close();

    if (result.recordset.length === 0) {
      return res.status(404).send('No data to export');
    }

    // Convert to CSV
    const csv = Papa.unparse(result.recordset);

    // Set headers for file download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="emplist_export.csv"');

    res.send(csv);
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).send('Export failed: ' + err.message);
  }
});

// Export SIM cards endpoint
app.get('/export-simcards', async (req, res) => {
  try {
    const pool = await sql.connect({
      ...config,
      database: 'SimCards'
    });

    const result = await pool.request().query('SELECT * FROM SimCards ORDER BY ID');
    await pool.close();

    if (result.recordset.length === 0) {
      return res.status(404).send('No SIM card data to export');
    }

    // Convert to CSV
    const csv = Papa.unparse(result.recordset);

    // Set headers for file download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="simcards_export.csv"');

    res.send(csv);
  } catch (err) {
    console.error('SIM cards export error:', err);
    res.status(500).send('Export failed: ' + err.message);
  }
});

// Import SIM cards endpoint
app.post('/import-simcards', upload.single('csvfile'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const csvData = fs.readFileSync(req.file.path, 'utf8');

    // Parse CSV (semicolon-delimited)
    const parsed = Papa.parse(csvData, {
      header: true,
      skipEmptyLines: true,
      delimiter: ';',
      transformHeader: (header) => header.trim(),
    });

    console.log(`Importing ${parsed.data.length} SIM card records...`);

    const pool = await sql.connect({
      ...config,
      database: 'SimCards'
    });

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
        NetworkProvider: row['NetworkProvider'] || row['Provider'] || row['Network'] || 'MTN', // Default provider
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
        CreatedBy: 'Web Import',
        ModifiedBy: 'Web Import'
      };

      // Use parameterized query for security
      const columns = Object.keys(mappedRow);
      const paramNames = columns.map((col, i) => `@param${i}`);
      const paramValues = columns.map(col => mappedRow[col]);

      const insertSql = `
        INSERT INTO [SimCards] (${columns.map(col => `[${col}]`).join(', ')})
        VALUES (${paramNames.join(', ')});
      `;

      try {
        const request = pool.request();
        paramNames.forEach((param, i) => {
          const value = paramValues[i];
          if (value === null || value === undefined) {
            request.input(param, sql.NVarChar, null);
          } else if (typeof value === 'string') {
            request.input(param, sql.NVarChar, value);
          } else if (typeof value === 'number') {
            request.input(param, sql.Decimal(18, 2), value);
          } else if (value instanceof Date) {
            request.input(param, sql.DateTime, value);
          } else {
            request.input(param, sql.NVarChar, String(value));
          }
        });

        await request.query(insertSql);
        imported++;
      } catch (err) {
        console.log(`Error importing SIM card row: ${err.message}`);
        skipped++;
      }
    }

    await pool.close();

    // Clean up uploaded file
    fs.unlinkSync(req.file.path);

    res.json({
      message: `SIM card import completed successfully`,
      imported: imported,
      skipped: skipped,
      total: parsed.data.length
    });

  } catch (err) {
    console.error('SIM card import error:', err);
    // Clean up uploaded file if it exists
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: 'Import failed: ' + err.message });
  }
});

// API endpoint to add a new SIM card
app.post('/api/add-simcard', express.json(), validateInput, async (req, res) => {
  try {
    const {
      simNumber,
      phoneNumber,
      networkProvider,
      status,
      planType,
      monthlyCost,
      activationDate,
      department
    } = req.body;

    if (!simNumber || !phoneNumber) {
      return res.status(400).json({ error: 'SIM Number and Phone Number are required' });
    }

    const pool = await sql.connect(config);

    // Build dynamic query based on provided fields
    let insertFields = ['SIMCardNumber', 'PhoneNumber', 'NetworkProvider', 'Status', 'PlanType', 'Department', 'CreatedBy', 'ModifiedBy'];
    let insertValues = ['@simNumber', '@phoneNumber', '@networkProvider', '@status', '@planType', '@department', '@createdBy', '@modifiedBy'];

    // Add optional fields if provided
    if (monthlyCost !== null && monthlyCost !== undefined && monthlyCost !== '') {
      insertFields.push('MonthlyCost');
      insertValues.push('@monthlyCost');
    }

    if (activationDate) {
      insertFields.push('ActivationDate');
      insertValues.push('@activationDate');
    }

    const insertSql = `
      INSERT INTO SimCards.dbo.SimCards
      (${insertFields.map(f => `[${f}]`).join(', ')})
      VALUES (${insertValues.join(', ')})
    `;

    const request = pool.request()
      .input('simNumber', sql.NVarChar, simNumber)
      .input('phoneNumber', sql.NVarChar, phoneNumber)
      .input('networkProvider', sql.NVarChar, networkProvider || 'MTN')
      .input('status', sql.NVarChar, status || 'Active')
      .input('planType', sql.NVarChar, planType || 'Standard')
      .input('department', sql.NVarChar, department || '')
      .input('createdBy', sql.NVarChar, 'Web Interface')
      .input('modifiedBy', sql.NVarChar, 'Web Interface');

    // Add optional parameters
    if (monthlyCost !== null && monthlyCost !== undefined && monthlyCost !== '') {
      request.input('monthlyCost', sql.Decimal(10, 2), parseFloat(monthlyCost));
    }

    if (activationDate) {
      request.input('activationDate', sql.Date, new Date(activationDate));
    }

    await request.query(insertSql);

    await pool.close();

    res.json({
      success: true,
      message: 'SIM card added successfully'
    });

  } catch (err) {
    console.error('Add SIM card error:', err);
    res.status(500).json({ error: 'Failed to add SIM card: ' + err.message });
  }
});

// API endpoint to update a SIM card
app.post('/api/update-simcard', express.json(), validateInput, async (req, res) => {
  try {
    const {
      id,
      simNumber,
      phoneNumber,
      networkProvider,
      status,
      planType,
      monthlyCost,
      activationDate,
      department
    } = req.body;

    if (!id || !simNumber || !phoneNumber) {
      return res.status(400).json({ error: 'ID, SIM Number and Phone Number are required' });
    }

    const pool = await sql.connect(config);

    // Update SIM card with all fields
    const result = await pool.request()
      .input('id', sql.Int, id)
      .input('simNumber', sql.NVarChar, simNumber)
      .input('phoneNumber', sql.NVarChar, phoneNumber)
      .input('networkProvider', sql.NVarChar, networkProvider || 'MTN')
      .input('status', sql.NVarChar, status || 'Active')
      .input('planType', sql.NVarChar, planType || '')
      .input('monthlyCost', sql.Decimal(10, 2), monthlyCost || null)
      .input('activationDate', sql.Date, activationDate || null)
      .input('department', sql.NVarChar, department || '')
      .query(`
        UPDATE SimCards.dbo.SimCards
        SET SIMCardNumber = @simNumber,
            PhoneNumber = @phoneNumber,
            NetworkProvider = @networkProvider,
            Status = @status,
            PlanType = @planType,
            MonthlyCost = @monthlyCost,
            ActivationDate = @activationDate,
            Department = @department,
            ModifiedBy = 'Web Interface',
            ModifiedDate = GETDATE()
        WHERE ID = @id
      `);

    await pool.close();

    res.json({
      success: true,
      message: 'SIM card updated successfully'
    });

  } catch (err) {
    console.error('Update SIM card error:', err);
    res.status(500).json({ error: 'Failed to update SIM card: ' + err.message });
  }
});

// API endpoint to remove a SIM card
app.post('/api/remove-simcard', express.json(), validateInput, async (req, res) => {
  try {
    const { id } = req.body;

    if (!id) {
      return res.status(400).json({ error: 'SIM card ID is required' });
    }

    const pool = await sql.connect(config);

    // Check if SIM card is assigned to an employee
    const checkResult = await pool.request()
      .input('id', sql.Int, id)
      .query('SELECT EmployeeID FROM SimCards.dbo.SimCards WHERE ID = @id');

    if (checkResult.recordset.length === 0) {
      await pool.close();
      return res.status(404).json({ error: 'SIM card not found' });
    }

    const simCard = checkResult.recordset[0];

    // If SIM card is assigned, unassign it first
    if (simCard.EmployeeID) {
      await pool.request()
        .input('employeeId', sql.Int, simCard.EmployeeID)
        .query('UPDATE EMPLIST.dbo.EMPLIST SET [Tablet NO] = NULL WHERE ID = @employeeId');
    }

    // Delete the SIM card
    await pool.request()
      .input('id', sql.Int, id)
      .query('DELETE FROM SimCards.dbo.SimCards WHERE ID = @id');

    await pool.close();

    res.json({
      success: true,
      message: 'SIM card removed successfully'
    });

  } catch (err) {
    console.error('Remove SIM card error:', err);
    res.status(500).json({ error: 'Failed to remove SIM card: ' + err.message });
  }
});

// API endpoint to add a new employee
app.post('/api/add-employee', express.json(), async (req, res) => {
  try {
    const {
      name,
      surname,
      employeeCode,
      officePhone,
      cellPhone,
      tablet,
      employmentStatus
    } = req.body;

    if (!name || !surname || !employeeCode) {
      return res.status(400).json({ error: 'Name, Surname, and Employee Code are required' });
    }

    const pool = await sql.connect(config);

    // Insert new employee
    const result = await pool.request()
      .input('name', sql.NVarChar, name)
      .input('surname', sql.NVarChar, surname)
      .input('employeeCode', sql.NVarChar, employeeCode)
      .input('officePhone', sql.NVarChar, officePhone || '')
      .input('cellPhone', sql.NVarChar, cellPhone || '')
      .input('tablet', sql.NVarChar, tablet || '')
      .input('employmentStatus', sql.NVarChar, employmentStatus || 'Employed')
      .query(`
        INSERT INTO EMPLIST.dbo.EMPLIST
        ([Name], [Surname], [Employee Code], [Office Privite Cell No], [Cell Phone], [Tablet NO], [Employment status])
        VALUES (@name, @surname, @employeeCode, @officePhone, @cellPhone, @tablet, @employmentStatus)
      `);

    await pool.close();

    res.json({
      success: true,
      message: 'Employee added successfully'
    });

  } catch (err) {
    console.error('Add employee error:', err);
    res.status(500).json({ error: 'Failed to add employee: ' + err.message });
  }
});

// API endpoint to update an employee
app.post('/api/update-employee', express.json(), async (req, res) => {
  try {
    const {
      id,
      name,
      surname,
      employeeCode,
      officePhone,
      cellPhone,
      tablet,
      employmentStatus
    } = req.body;

    if (!id || !name || !surname || !employeeCode) {
      return res.status(400).json({ error: 'ID, Name, Surname, and Employee Code are required' });
    }

    const pool = await sql.connect(config);

    // Update employee
    const result = await pool.request()
      .input('id', sql.Int, id)
      .input('name', sql.NVarChar, name)
      .input('surname', sql.NVarChar, surname)
      .input('employeeCode', sql.NVarChar, employeeCode)
      .input('officePhone', sql.NVarChar, officePhone || '')
      .input('cellPhone', sql.NVarChar, cellPhone || '')
      .input('tablet', sql.NVarChar, tablet || '')
      .input('employmentStatus', sql.NVarChar, employmentStatus || 'Employed')
      .query(`
        UPDATE EMPLIST.dbo.EMPLIST
        SET [Name] = @name,
            [Surname] = @surname,
            [Employee Code] = @employeeCode,
            [Office Privite Cell No] = @officePhone,
            [Cell Phone] = @cellPhone,
            [Tablet NO] = @tablet,
            [Employment status] = @employmentStatus
        WHERE ID = @id
      `);

    await pool.close();

    res.json({
      success: true,
      message: 'Employee updated successfully'
    });

  } catch (err) {
    console.error('Update employee error:', err);
    res.status(500).json({ error: 'Failed to update employee: ' + err.message });
  }
});

// Test route
app.get('/test', (req, res) => {
  res.send('Server is working');
});

// Fuel photo serving endpoint
app.get('/fuelphoto/:id/:type', async (req, res) => {
  try {
    const { id, type } = req.params;
    console.log('=== PHOTO REQUEST START ===');
    console.log('Photo request:', { id, type });

    if (!['pump', 'reg'].includes(type)) {
      return res.status(400).send('Invalid photo type');
    }

    const pool = await sql.connect(config);

    // Get the photo data from MobilTNA database
    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`SELECT ${type === 'pump' ? 'PumpPhoto' : 'RegPhoto'} as PhotoData FROM MobilTNA.dbo.MobliFuel WHERE ID = @id`);

    await pool.close();

    if (result.recordset.length === 0 || !result.recordset[0].PhotoData) {
      console.log('Photo not found in database');
      return res.status(404).send('Photo not found');
    }

    // Check if it's base64 data or file path
    const photoData = result.recordset[0].PhotoData;
    console.log('Photo data from DB:', photoData.substring(0, 50) + '...');

    // If it starts with data:image, it's base64
    if (photoData.startsWith('data:image')) {
      const base64Data = photoData.split(',')[1];
      const buffer = Buffer.from(base64Data, 'base64');
      res.setHeader('Content-Type', 'image/jpeg');
      res.send(buffer);
    } else {
      // Assume it's a file path in FUELPHOTOS directory
      const fs = require('fs');
      const path = require('path');

      // Remove the FUELPHOTOS\ prefix if it exists
      let fileName = photoData;
      if (fileName.startsWith('FUELPHOTOS\\')) {
        fileName = fileName.substring('FUELPHOTOS\\'.length);
      } else if (fileName.startsWith('FUELPHOTOS/')) {
        fileName = fileName.substring('FUELPHOTOS/'.length);
      }

      const photoPath = path.join(__dirname, 'FUELPHOTOS', fileName);
      console.log('Constructed photo path:', photoPath);
      console.log('File exists check:', fs.existsSync(photoPath));

      if (fs.existsSync(photoPath)) {
        console.log('Sending file:', photoPath);
        res.sendFile(photoPath);
      } else {
        console.log('File not found:', photoPath);
        res.status(404).send('Photo file not found: ' + fileName);
      }
    }
  } catch (err) {
    console.error('Photo serving error:', err);
    res.status(500).send('Error serving photo');
  }
});

// Export TNA endpoint
app.get('/export-tna', async (req, res) => {
  try {
    const pool = await sql.connect(config);

    const result = await pool.request().query('SELECT * FROM MobilTNA.dbo.EXTTNA ORDER BY Timestamp DESC');
    await pool.close();

    if (result.recordset.length === 0) {
      return res.status(404).send('No TNA data to export');
    }

    // Convert to CSV
    const csv = Papa.unparse(result.recordset);

    // Set headers for file download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="tna_export.csv"');

    res.send(csv);
  } catch (err) {
    console.error('TNA export error:', err);
    res.status(500).send('Export failed: ' + err.message);
  }
});

// Export fuel data endpoint
app.get('/export-fuel', async (req, res) => {
  try {
    const pool = await sql.connect(config);

    const result = await pool.request().query('SELECT ID, CellNo, RegUser, FleetNo, Location, Time, CreatedAt FROM MobilTNA.dbo.MobliFuel ORDER BY Time DESC');
    await pool.close();

    if (result.recordset.length === 0) {
      return res.status(404).send('No fuel data to export');
    }

    // Convert to CSV
    const csv = Papa.unparse(result.recordset);

    // Set headers for file download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="fuel_export.csv"');

    res.send(csv);
  } catch (err) {
    console.error('Fuel export error:', err);
    res.status(500).send('Export failed: ' + err.message);
  }
});

// Delete fuel record endpoint (Admin only)
app.delete('/api/delete-fuel-record/:id', async (req, res) => {
  try {
    // Check if user is admin
    if (!req.session.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { id } = req.params;

    if (!id || isNaN(parseInt(id))) {
      return res.status(400).json({ success: false, message: 'Valid record ID is required' });
    }

    const pool = await sql.connect(config);

    // Get the fuel record to check what images exist
    const recordResult = await pool.request()
      .input('id', sql.Int, parseInt(id))
      .query('SELECT CellNo, PumpPhoto, RegPhoto FROM MobilTNA.dbo.MobliFuel WHERE ID = @id');

    if (recordResult.recordset.length === 0) {
      await pool.close();
      return res.status(404).json({ success: false, message: 'Fuel record not found' });
    }

    const record = recordResult.recordset[0];
    const imagesToDelete = [];

    // Collect images to delete
    if (record.PumpPhoto) {
      imagesToDelete.push(record.PumpPhoto);
    }
    if (record.RegPhoto) {
      imagesToDelete.push(record.RegPhoto);
    }

    // Delete the record from database
    await pool.request()
      .input('id', sql.Int, parseInt(id))
      .query('DELETE FROM MobilTNA.dbo.MobliFuel WHERE ID = @id');

    await pool.close();

    // Delete associated image files
    let deletedImagesCount = 0;
    for (const imagePath of imagesToDelete) {
      try {
        // Remove the FUELPHOTOS\ prefix if it exists and construct full path
        let fileName = imagePath;
        if (fileName.startsWith('FUELPHOTOS\\')) {
          fileName = fileName.substring('FUELPHOTOS\\'.length);
        } else if (fileName.startsWith('FUELPHOTOS/')) {
          fileName = fileName.substring('FUELPHOTOS/'.length);
        }

        const fullPath = path.join(__dirname, 'FUELPHOTOS', fileName);

        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
          deletedImagesCount++;
          console.log(`Deleted image file: ${fullPath}`);
        } else {
          console.log(`Image file not found: ${fullPath}`);
        }
      } catch (fileErr) {
        console.error(`Error deleting image file: ${fileErr.message}`);
      }
    }

    res.json({
      success: true,
      message: `Fuel record deleted successfully. Database record and ${deletedImagesCount} image file(s) removed.`
    });

  } catch (err) {
    console.error('Delete fuel record error:', err);
    res.status(500).json({
      success: false,
      message: 'Failed to delete fuel record: ' + err.message
    });
  }
});

// API endpoint to get latest fuel records since a given ID
app.get('/api/fuel-records/latest/:lastId', async (req, res) => {
  try {
    const { lastId } = req.params;

    // Check if user is admin for security
    if (!req.session.isAdmin && req.session.isAdmin !== false) {
      // Allow non-admin users to refresh but limit to basic data
    }

    const pool = await sql.connect(config);

    // Get fuel photos from MobilTNA database with employee lookup, ordered by ID descending
    const result = await pool.request().query(`
      SELECT
        mf.ID,
        mf.CellNo,
        mf.RegUser,
        mf.EmployeeSurname,
        mf.EmployeeCode,
        mf.FleetNo,
        mf.PumpPhoto,
        mf.RegPhoto,
        mf.Location,
        mf.Time,
        mf.CreatedAt,
        COALESCE(mf.EmployeeSurname, empl.[Surname]) as DisplayEmployeeSurname,
        COALESCE(mf.EmployeeCode, empl.[Employee Code]) as DisplayEmployeeCode,
        CASE WHEN mf.ID > ${lastId || 0} THEN 1 ELSE 0 END as IsNew
      FROM MobilTNA.dbo.MobliFuel mf
      LEFT JOIN EMPLIST.dbo.EMPLIST empl ON mf.CellNo = empl.[Tablet NO]
      ORDER BY mf.ID DESC
    `);
    console.log('Retrieved', result.recordset.length, 'fuel records for auto-refresh');

    await pool.close();

    res.json({
      records: result.recordset,
      lastId: result.recordset.length > 0 ? result.recordset[0].ID : lastId,
      hasNewData: result.recordset.some(r => r.IsNew === 1)
    });
  } catch (err) {
    console.error('Latest fuel records error:', err);
    res.status(500).json({ error: 'Failed to get latest fuel records: ' + err.message });
  }
});

// API endpoint to get latest TNA records since a given ID
app.get('/api/tna-records/latest/:lastId', async (req, res) => {
  try {
    const { lastId } = req.params;

    const pool = await sql.connect(config);

    // Get TNA logins from MobilTNA database, ordered by ID descending
    const result = await pool.request()
      .input('lastId', sql.Int, parseInt(lastId) || 0)
      .query(`
        SELECT
          ID,
          CellNo,
          RegUser,
          Action,
          Latitude,
          Longitude,
          Timestamp,
          CreatedAt,
          FleetNo,
          CASE WHEN ID > @lastId THEN 1 ELSE 0 END as IsNew
        FROM MobilTNA.dbo.EXTTNA
        WHERE ID > @lastId
        ORDER BY ID DESC
      `);
    console.log('Retrieved', result.recordset.length, 'TNA records for auto-refresh');

    await pool.close();

    res.json({
      records: result.recordset,
      lastId: result.recordset.length > 0 ? result.recordset[0].ID : lastId,
      hasNewData: result.recordset.length > 0
    });
  } catch (err) {
    console.error('Latest TNA records error:', err);
    res.status(500).json({ error: 'Failed to get latest TNA records: ' + err.message });
  }
});

// Import endpoint - imports CSV file to employee database
app.post('/import', upload.single('csvfile'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const csvData = fs.readFileSync(req.file.path, 'utf8');

    // Parse CSV
    const parsed = Papa.parse(csvData, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
    });

    console.log(`Importing ${parsed.data.length} records...`);

    const pool = await sql.connect({
      ...config,
      database: 'EMPLIST'
    });

    let imported = 0;
    let skipped = 0;

    for (const row of parsed.data) {
      // Format phone numbers
      row['Office Privite Cell No'] = formatPhoneNumber(row['Office Privite Cell No']);
      row['Cell Phone'] = formatPhoneNumber(row['Cell Phone']);
      row['Tablet NO'] = formatPhoneNumber(row['Tablet NO']);

      // Parse dates
      row['Start Date'] = parseDate(row['Start Date']);
      row['End Date'] = parseDate(row['End Date']);

      // Skip rows without valid ID
      if (!row['ID'] || row['ID'] === '' || isNaN(row['ID'])) {
        skipped++;
        continue;
      }

      // Use parameterized query for security
      const colNames = Object.keys(row);
      const paramNames = colNames.map((col, i) => `@param${i}`);
      const paramValues = colNames.map(col => row[col]);

      // Check if record exists
      const checkResult = await pool.request()
        .input('id', sql.Int, parseInt(row['ID']))
        .query('SELECT ID FROM [EMPLIST] WHERE [ID] = @id');

      const exists = checkResult.recordset.length > 0;

      let sqlQuery;
      const request = pool.request();

      if (exists) {
        // Update existing record
        const updateFields = colNames.filter(col => col !== 'ID');
        const updateParamNames = updateFields.map((col, i) => `@param${colNames.indexOf(col)}`);

        sqlQuery = `
          UPDATE [EMPLIST]
          SET ${updateFields.map((col, i) => `[${col}] = ${updateParamNames[i]}`).join(', ')}
          WHERE [ID] = @id
        `;

        request.input('id', sql.Int, parseInt(row['ID']));
      } else {
        // Insert new record
        sqlQuery = `
          INSERT INTO [EMPLIST] (${colNames.map(col => `[${col}]`).join(', ')})
          VALUES (${paramNames.join(', ')})
        `;
      }

      // Add all parameters
      paramNames.forEach((param, i) => {
        const value = paramValues[i];
        if (value === null || value === undefined || value === '') {
          request.input(param, sql.NVarChar, null);
        } else if (typeof value === 'string') {
          request.input(param, sql.NVarChar, value);
        } else if (typeof value === 'number') {
          request.input(param, sql.Int, value);
        } else if (value instanceof Date) {
          request.input(param, sql.DateTime, value);
        } else {
          request.input(param, sql.NVarChar, String(value));
        }
      });

      await request.query(sqlQuery);
      imported++;
    }

    await pool.close();

    // Clean up uploaded file
    fs.unlinkSync(req.file.path);

    res.json({
      message: `Import completed successfully`,
      imported: imported,
      skipped: skipped,
      total: parsed.data.length
    });

  } catch (err) {
    console.error('Import error:', err);
    // Clean up uploaded file if it exists
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    res.status(500).json({ error: 'Import failed: ' + err.message });
  }
});



const wss = new WebSocket.Server({ port: 5887 });

// WebSocket connections tracking
const clients = new Map();
let nextClientId = 1;

// WebSocket server for real-time updates
wss.on('connection', (ws, req) => {
  const clientId = nextClientId++;
  clients.set(clientId, ws);
  console.log(`WebSocket client ${clientId} connected`);

  // Send initial status
  ws.send(JSON.stringify({
    type: 'connected',
    message: 'Real-time updates enabled'
  }));

  ws.on('close', () => {
    console.log(`WebSocket client ${clientId} disconnected`);
    clients.delete(clientId);
  });

  ws.on('error', (error) => {
    console.error(`WebSocket client ${clientId} error:`, error);
    clients.delete(clientId);
  });
});

// Function to broadcast data to all WebSocket clients
function broadcastUpdate(type, data) {
  const message = JSON.stringify({
    type: type,
    data: data,
    timestamp: new Date().toISOString()
  });

  clients.forEach((ws, clientId) => {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    } catch (error) {
      console.error(`Error sending to client ${clientId}:`, error);
      clients.delete(clientId);
    }
  });
}

console.log(`WebSocket server running on port 5887`);

// Helper functions (same as import_csv.js)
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

// Start server with HTTPS if certificates are available
try {
  const httpsOptions = {
    key: fs.readFileSync(path.join(__dirname, 'key.pem')),
    cert: fs.readFileSync(path.join(__dirname, 'cert.pem'))
  };

  https.createServer(httpsOptions, app).listen(PORT, '0.0.0.0', () => {
    console.log(`EMPLIST Web Server running on https://0.0.0.0:${PORT}`);
    console.log(`Network accessible at: https://[YOUR_IP]:${PORT}`);
    console.log('⚠️  WARNING: Using self-signed certificate - browsers will show security warning');
    console.log('Press Ctrl+C to stop the server');
  });
} catch (error) {
  console.log('HTTPS certificates not found, starting HTTP server instead...');
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EMPLIST Web Server running on http://0.0.0.0:${PORT}`);
    console.log(`Network accessible at: http://[YOUR_IP]:${PORT}`);
    console.log('To enable HTTPS, run: node generate-cert.js');
    console.log('Press Ctrl+C to stop the server');
  });
}
