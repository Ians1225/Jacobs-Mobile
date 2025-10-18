@echo off
REM Mobli Application Setup Script
REM This script will install all dependencies and configure the system
REM Run this as Administrator if possible

ECHO ====================================
ECHO    Mobli Application Setup
ECHO ====================================

REM Check if Node.js is installed
WHERE node >nul 2>nul
IF %ERRORLEVEL% NEQ 0 (
    ECHO ERROR: Node.js is not installed!
    ECHO Please download and install Node.js from: https://nodejs.org/
    ECHO Version 16 or higher recommended.
    PAUSE
    EXIT /B 1
)

REM Check Node.js version
FOR /F "tokens=*" %%i in ('node --version') do SET NODE_VERSION=%%i
ECHO Node.js Version: %NODE_VERSION%

REM Check if npm is available
WHERE npm >nul 2>nul
IF %ERRORLEVEL% NEQ 0 (
    ECHO ERROR: npm is not available!
    ECHO npm should be installed with Node.js
    PAUSE
    EXIT /B 1
)

FOR /F "tokens=*" %%i in ('npm --version') do SET NPM_VERSION=%%i
ECHO npm Version: %NPM_VERSION%

REM Check if SQL Server is available (optional - will warn if not found)
ECHO Checking SQL Server connectivity...
node -e "const sql=require('mssql');const config=require('./config');sql.connect(config).then(()=>{console.log('✓ SQL Server connection successful');process.exit(0);}).catch(e=>{console.log('⚠ SQL Server connection failed - will need manual configuration later');console.log('Error:',e.message);process.exit(0);})"

REM Install dependencies
ECHO.
ECHO Installing Node.js dependencies...
ECHO This may take a few minutes...
ECHO.

npm install

IF %ERRORLEVEL% NEQ 0 (
    ECHO ERROR: Failed to install dependencies!
    ECHO Please check your internet connection and try again.
    PAUSE
    EXIT /B 1
)

ECHO ✓ Dependencies installed successfully!

REM Create necessary directories
ECHO.
ECHO Creating application directories...

IF NOT EXIST "FUELPHOTOS" (
    MKDIR "FUELPHOTOS"
    ECHO ✓ Created FUELPHOTOS directory
)

IF NOT EXIST "temp" (
    MKDIR "temp"
    ECHO ✓ Created temp directory
)

IF NOT EXIST "backups" (
    MKDIR "backups"
    ECHO ✓ Created backups directory
)

REM Check for SSL certificates
ECHO.
ECHO Checking SSL certificate setup...

IF EXIST "SSL CERT\transuite.jacobstransport.co.za.pfx" (
    ECHO ✓ SSL certificate found in SSL CERT directory
) ELSE (
    IF EXIST "key.pem" (
        ECHO ℹ Found self-signed certificates (key.pem, cert.pem)
        ECHO ℹ These will be used instead of the PFX certificate
    ) ELSE (
        ECHO ⚠ No SSL certificates found!
        ECHO ℹ Run 'generate-cert.js' to create self-signed certificates, or
        ECHO ℹ Place your PFX certificate in the 'SSL CERT' directory
    )
)

REM Create config file if it doesn't exist
IF NOT EXIST "config.js" (
    ECHO.
    ECHO Creating default configuration file...
    ECHO Please edit config.js to match your environment settings.
    ECHO.
    ECHO const config = {
    ECHO   user: 'sa',
    ECHO   password: 'YourPassword',
    ECHO   server: 'localhost',
    ECHO   port: 1433,
    ECHO   database: 'EMPLIST',
    ECHO   options: {
    ECHO     encrypt: true,
    ECHO     trustServerCertificate: true,
    ECHO     connectionTimeout: 30000,
    ECHO     requestTimeout: 30000
    ECHO   },
    ECHO   pool: {
    ECHO     min: 0,
    ECHO     max: 10,
    ECHO     idleTimeoutMillis: 30000
    ECHO   }
    ECHO };
    ECHO.
    ECHO module.exports = config; > config.js
    ECHO ✓ Created config.js template
    ECHO ⚠ Please edit config.js with your actual database credentials!
) ELSE (
    ECHO ✓ Configuration file (config.js) already exists
)

REM Test the configuration
ECHO.
ECHO Testing configuration...
node -e "try { require('./config'); console.log('✓ config.js syntax is valid'); } catch(e) { console.log('✗ config.js has syntax errors:', e.message); process.exit(1); }"

IF %ERRORLEVEL% NEQ 0 (
    ECHO ERROR: Configuration file has syntax errors!
    PAUSE
    EXIT /B 1
)

REM Initialize database tables (this requires SQL Server connection)
ECHO.
ECHO Initializing database tables...
ECHO Note: This requires a working SQL Server connection.
ECHO If it fails, you can run it later with: node mobile_server.js
ECHO.

node -e "const { sql } = require('mssql'); const config = require('./config'); const initializeTables = async () => { try { console.log('Testing database connection and initializing tables...'); const pool = await sql.connect(config); await pool.close(); console.log('✓ Database connection successful'); console.log('✓ Tables will be initialized when you start the server'); } catch(e) { console.log('⚠ Database connection failed - please check your config.js settings'); console.log('Error:', e.message); } }; initializeTables();"

REM Create startup script
ECHO.
ECHO Creating startup convenience script...

ECHO @echo off > run_mobli.bat
ECHO REM Quick start script for Mobli Application >> run_mobli.bat
ECHO ECHO Starting Mobli Application... >> run_mobli.bat
ECHO node mobile_server.js >> run_mobli.bat

IF EXIST "web_server.js" (
    ECHO ECHO Starting Mobile and Web servers... > start_both.bat
    ECHO start "Mobile Server" cmd /c "node mobile_server.js" >> start_both.bat
    CALL :delay 2 >> start_both.bat
    ECHO start "Web Server" cmd /c "node web_server.js" >> start_both.bat
    ECHO ECHO Mobli servers started. Close this window to stop both servers. >> start_both.bat
    ECHO pause >> start_both.bat
)

REM Create environment documentation
ECHO.
ECHO Creating README for setup...

IF NOT EXIST "SETUP_README.md" (
    ECHO # Mobli Application Setup >> SETUP_README.md
    ECHO. >> SETUP_README.md
    ECHO This application has been set up using the setup.bat script. >> SETUP_README.md
    ECHO. >> SETUP_README.md
    ECHO ## Quick Start >> SETUP_README.md
    ECHO. >> SETUP_README.md
    ECHO 1. Edit `config.js` with your database credentials >> SETUP_README.md
    ECHO 2. Run `run_mobli.bat` or `start_both.bat` to start the servers >> SETUP_README.md
    ECHO 3. Access the application at: >> SETUP_README.md
    ECHO    - Mobile Interface: https://localhost:5888/mobile >> SETUP_README.md
    ECHO    - Web Interface: http://localhost:5889 >> SETUP_README.md
    ECHO. >> SETUP_README.md
    ECHO ## Database Requirements >> SETUP_README.md
    ECHO. >> SETUP_README.md
    ECHO - SQL Server with EMPLIST database >> SETUP_README.md
    ECHO - MobilTNA database will be created automatically >> SETUP_README.md
    ECHO - Required tables will be initialized on first run >> SETUP_README.md
    ECHO. >> SETUP_README.md
    ECHO ## SSL Configuration >> SETUP_README.md
    ECHO. >> SETUP_README.md
    ECHO - The app tries to use SSL CERT/transuite.jacobstransport.co.za.pfx first >> SETUP_README.md
    ECHO - Falls back to self-signed certificates (key.pem, cert.pem) >> SETUP_README.md
    ECHO - Run `generate-cert.js` to create certificates if needed >> SETUP_README.md

    ECHO ✓ Created SETUP_README.md
)

REM Final summary
ECHO.
ECHO ====================================
ECHO      SETUP COMPLETED!
ECHO ====================================
ECHO.
ECHO Your Mobli application is now set up!
ECHO.
ECHO Next steps:
ECHO 1. Edit config.js with your database credentials
ECHO 2. Run run_mobli.bat to start the server
ECHO 3. Access at: https://localhost:5888
ECHO.
ECHO For detailed instructions, see SETUP_README.md
ECHO.
ECHO ====================================
PAUSE
