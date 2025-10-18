-- Add 'sa' user to EMPLIST database and grant permissions
-- Connect to master database first to ensure proper permissions

USE master;

-- Create login if it doesn't exist
IF NOT EXISTS (SELECT * FROM sys.server_principals WHERE name = 'sa')
BEGIN
    CREATE LOGIN [sa] WITH PASSWORD = 'Pass@word10';
    PRINT 'Login sa created at server level';
END
ELSE
BEGIN
    PRINT 'Login sa already exists at server level';
END

-- Switch to EMPLIST database
USE EMPLIST;

-- Create database user for the login
CREATE USER [sa] FOR LOGIN [sa];

-- Grant db_owner role for full access
EXEC sp_addrolemember N'db_owner', N'sa';

PRINT 'Full access granted to sa user on EMPLIST database';
